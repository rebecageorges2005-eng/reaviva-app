/* Pruebas: reCAPTCHA v2 en el registro web (24 dic 2026).
 * Causa del fallo reportado por un usuario real: la CSP de
 * api/security.js no permitía el script ni el iframe de Google, así que
 * la casilla «No soy un robot» nunca aparecía, pero el servidor sí
 * exigía el token desde el despliegue de seguridad del 23 dic.
 *
 * Uso:  node test-recaptcha.js
 * No toca producción: BD temporal + servidor real como subproceso,
 * claves reCAPTCHA falsas y RESEND_API_KEY vacía (ningún correo real).
 *
 * Casos:
 *  A. La CSP permite script/iframe de reCAPTCHA (google, gstatic y el
 *     dominio alternativo recaptcha.net) sin abrir script-src a todo.
 *  B. /api/config entrega la site key y el HTML trae caja + estado.
 *  C. app.js trae carga con respaldo recaptcha.net, estado de fallo con
 *     reintento y salida para navegador interno (Instagram/Facebook).
 *  D. Registro web SIN token → 400 (la puerta a bots sigue cerrada).
 *  E. Registro web con token falso → 400.
 *  F. Registro móvil (android) sin token → 201 (exención de siempre).
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const API_DIR = __dirname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "recaptcha-"));
process.env.DB_PATH = path.join(tmp, "test.db");
process.env.JWT_SECRET = "test-secret-recaptcha";
process.env.TURSO_DATABASE_URL = "";
process.env.TURSO_AUTH_TOKEN = "";
process.env.RESEND_API_KEY = "";
process.env.RECAPTCHA_SITE_KEY = "site-key-de-prueba";
process.env.RECAPTCHA_SECRET_KEY = "secret-de-prueba";

let failures = 0;
let passes = 0;
function ok(cond, name, extra = "") {
  if (cond) { passes++; console.log(`  PASS ${name}`); }
  else { failures++; console.log(`  FAIL ${name} ${extra}`); }
}

function waitHealth(port, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/api/health`);
        if (r.ok) return resolve();
      } catch { /* aún no levanta */ }
      if (Date.now() - start > timeoutMs) return reject(new Error("servidor no levantó"));
      setTimeout(tick, 300);
    };
    tick();
  });
}

async function main() {
  await require("./db").ready;
  const PORT = 3100 + Math.floor(Math.random() * 400);
  const child = spawn("node", ["server.js"], {
    cwd: API_DIR,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", () => {});
  child.stderr.on("data", (d) => process.stderr.write(`[api:${PORT}] ${d}`));
  try {
    await waitHealth(PORT);
    const base = `http://127.0.0.1:${PORT}`;

    /* ---- A. CSP ---- */
    const home = await fetch(base + "/");
    const csp = home.headers.get("content-security-policy") || "";
    const html = await home.text();
    ok(csp.includes("default-src 'self'"), "CSP conserva default-src 'self'", csp);
    ok(/script-src[^;]*https:\/\/www\.google\.com\/recaptcha\//.test(csp),
      "CSP script-src permite google.com/recaptcha", csp);
    ok(/script-src[^;]*https:\/\/www\.gstatic\.com\/recaptcha\//.test(csp),
      "CSP script-src permite gstatic.com/recaptcha", csp);
    ok(/script-src[^;]*https:\/\/www\.recaptcha\.net\/recaptcha\//.test(csp),
      "CSP script-src permite recaptcha.net (respaldo)", csp);
    ok(/frame-src[^;]*https:\/\/www\.google\.com\/recaptcha\//.test(csp),
      "CSP frame-src permite el iframe de la casilla", csp);
    ok(!/script-src[^;]*(\*|'unsafe-eval')/.test(csp),
      "CSP no abre script-src a todo ni unsafe-eval", csp);

    /* ---- B. Config + HTML ---- */
    const cfg = await (await fetch(base + "/api/config")).json();
    ok(cfg.recaptchaSiteKey === "site-key-de-prueba", "/api/config entrega la site key");
    ok(html.includes('id="recaptcha-box"') && html.includes('id="recaptcha-status"'),
      "HTML trae caja del widget y zona de estado/reintento");
    ok(/app\.js\?v=\d+/.test(html), "HTML carga app.js versionado");

    /* ---- C. Frontend robusto (verificación estática) ---- */
    const appJs = fs.readFileSync(path.join(API_DIR, "..", "web", "app.js"), "utf8");
    ok(appJs.includes('loadRecaptchaScript("www.recaptcha.net")'),
      "app.js reintenta con el dominio alternativo recaptcha.net");
    ok(appJs.includes("ensureRecaptchaToken") && appJs.includes('setRecaptchaStatus("failed")'),
      "app.js no envía en silencio: estado de fallo visible antes de registrar");
    ok(appJs.includes("isInAppBrowser") && appJs.includes("Abrir en el navegador"),
      "app.js da salida para navegador interno de Instagram/Facebook");
    ok(appJs.includes('"error-callback"') && appJs.includes('"expired-callback"'),
      "app.js maneja error y vencimiento del widget");

    /* ---- D/E/F. Registro ---- */
    const signup = async (body) => {
      const r = await fetch(base + "/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      let j = null; try { j = await r.json(); } catch { /* sin JSON */ }
      return { status: r.status, json: j };
    };
    const datos = {
      name: "Prueba Robot", password: "Test123!", birthdate: "1990-05-10",
      gender: "F", country: "Estados Unidos", acceptedTerms: true, language: "es",
    };
    const sinToken = await signup({ ...datos, email: "sin-token@example.com", platform: "web" });
    ok(sinToken.status === 400 && /robot/.test(sinToken.json?.error || ""),
      "registro web sin token → 400 (puerta a bots cerrada)", JSON.stringify(sinToken));
    const tokenFalso = await signup({
      ...datos, email: "token-falso@example.com", platform: "web", recaptchaToken: "token-inventado",
    });
    ok(tokenFalso.status === 400 && /robot/.test(tokenFalso.json?.error || ""),
      "registro web con token falso → 400", JSON.stringify(tokenFalso));
    const movil = await signup({ ...datos, email: "movil@example.com", platform: "android" });
    ok(movil.status === 201, "registro móvil sin token → 201 (exención de siempre)",
      JSON.stringify(movil));
  } finally {
    child.kill("SIGTERM");
  }
  console.log(`\n${passes} PASS, ${failures} FAIL`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
