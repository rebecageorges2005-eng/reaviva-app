/* Pruebas: correo masivo de saludo a TODOS los usuarios activos
 * (24 dic 2026, decisión de Georges).
 *
 * Contexto: en el panel eligió «Todos los usuarios» para la plantilla
 * de Navidad y la vista previa dio 0 destinatarios (HTTP 400 «No hay
 * destinatarios para este envío»), porque desde el 23 dic el masivo
 * solo iba a quien aceptó correos de saludo (marketing_opt_in) y los
 * usuarios antiguos no tienen ese consentimiento. Georges pidió que
 * el saludo llegue a todos.
 *
 * Regla nueva (routes/admin-reports.js, resolveRecipients): entran
 * todos los usuarios activos — incluidos los antiguos sin opt-in —
 * y quedan fuera: admin, baneados, cuentas eliminadas (deleted_at),
 * dados de baja (email_unsubscribed_at, por enlace o por perfil) y
 * correos con formato inválido. Cada correo sigue llevando enlace
 * de baja firmado + List-Unsubscribe one-click.
 *
 * Uso:  node test-navidad.js
 * No toca producción: BD temporal + servidor real como subproceso,
 * RESEND_API_KEY vacía y remitente mockeado en proceso (ningún
 * correo real sale).
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const API_DIR = __dirname;
const JWT_SECRET = "test-navidad-secret";
const ADMIN_CODE = "test-admin-123";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "navidad-"));
const dbPath = path.join(tmp, "test.db");
const PORT = 3200 + Math.floor(Math.random() * 400);
const PORT2 = PORT + 500;

process.env.DB_PATH = dbPath;
process.env.JWT_SECRET = JWT_SECRET;
process.env.ADMIN_CODE = ADMIN_CODE;
process.env.TURSO_DATABASE_URL = "";
process.env.TURSO_AUTH_TOKEN = "";
process.env.RESEND_API_KEY = "";

let failures = 0;
let passes = 0;
function ok(cond, name, extra = "") {
  if (cond) { passes++; console.log(`  PASS ${name}`); }
  else { failures++; console.log(`  FAIL ${name} ${extra}`); }
}

function waitFor(port, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/api/health`);
        if (r.ok) return resolve();
      } catch { /* aún no levanta */ }
      if (Date.now() - start > timeoutMs) return reject(new Error("servidor no levantó en " + port));
      setTimeout(tick, 300);
    };
    tick();
  });
}

async function api(port, method, pathName, token, body) {
  const r = await fetch(`http://127.0.0.1:${port}${pathName}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  let j = null;
  try { j = await r.json(); } catch { /* sin cuerpo */ }
  return { status: r.status, json: j };
}

function seed() {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(dbPath);
  const ins = db.prepare(
    `INSERT INTO users (name, email, password_hash, email_verified, country,
       marketing_opt_in, email_unsubscribed_at, deleted_at, banned, is_admin)
     VALUES (?, ?, 'hash-de-prueba', 1, ?, ?, ?, ?, ?, ?)`
  );
  const ids = {};
  const add = (key, name, email, country, optIn, unsub, deleted, banned, isAdmin) => {
    ids[key] = Number(ins.run(name, email, country, optIn, unsub, deleted, banned, isAdmin).lastInsertRowid);
  };
  // Antiguo sin consentimiento: el caso que daba 0 destinatarios.
  add("antiguo", "Antiguo Sin OptIn", "antiguo@test.com", "México", 0, null, null, 0, 0);
  // Con consentimiento: sigue entrando.
  add("optin", "Con OptIn", "optin@test.com", "Colombia", 1, null, null, 0, 0);
  // Dado de baja (aunque tuviera opt-in): fuera, se respeta la baja.
  add("baja", "Dado De Baja", "baja@test.com", "México", 1, "2026-12-20 10:00:00", null, 0, 0);
  // Baneado: fuera.
  add("baneado", "Baneado", "baneado@test.com", "México", 0, null, null, 1, 0);
  // Cuenta eliminada (soft-delete): fuera.
  add("eliminado", "Eliminado", "eliminado@test.com", "México", 0, null, "2026-12-01 10:00:00", 0, 0);
  // Otro admin: fuera.
  add("admin2", "Admin Dos", "admin2@test.com", "México", 1, null, null, 0, 1);
  // Correo con formato inválido: fuera.
  add("invalido", "Correo Inválido", "sin-arroba", "México", 0, null, null, 0, 0);
  db.close();
  return ids;
}

async function main() {
  const child = spawn("node", ["server.js"], {
    cwd: API_DIR,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", () => {});
  child.stderr.on("data", (d) => process.stderr.write(`[api:${PORT}] ${d}`));
  let inProcessApp = null;
  try {
    await waitFor(PORT);
    const ids = seed();

    const login = await api(PORT, "POST", "/api/auth/admin-login", null, { code: ADMIN_CODE });
    ok(login.status === 200 && login.json && login.json.token, "admin-login con el código", `status=${login.status}`);
    const token = login.json.token;

    const navidad = { mode: "all", subject: "¡Feliz Navidad! 💛", body: "Que estas fiestas le traigan calma, cercanía y esperanza.\n\n¡Feliz Navidad!" };

    // ---- Vista previa «Todos los usuarios»: ya no da 0.
    const pvAll = await api(PORT, "POST", "/api/admin/bulk-email/preview", token, navidad);
    ok(pvAll.status === 200 && pvAll.json.recipientCount === 2,
      "preview todos → 2 destinatarios (antiguo sin opt-in + con opt-in)",
      `status=${pvAll.status} n=${pvAll.json && pvAll.json.recipientCount}`);
    const previewEmails = (pvAll.json.recipientsPreview || []).map((u) => u.email).sort();
    ok(JSON.stringify(previewEmails) === JSON.stringify(["antiguo@test.com", "optin@test.com"]),
      "preview incluye al antiguo sin consentimiento y excluye baja/baneado/eliminado/admin/inválido",
      JSON.stringify(previewEmails));
    ok(pvAll.json.excluidosBaneados >= 1, "preview reporta baneados excluidos", `n=${pvAll.json.excluidosBaneados}`);

    // ---- Por país: México solo el antiguo (baja/baneado/eliminado fuera).
    const pvMx = await api(PORT, "POST", "/api/admin/bulk-email/preview", token,
      { mode: "country", country: "México", subject: "¡Feliz Navidad! 💛", body: "Hola." });
    ok(pvMx.status === 200 && pvMx.json.recipientCount === 1 &&
       pvMx.json.recipientsPreview[0].email === "antiguo@test.com",
      "preview país México → 1 (solo el antiguo activo)", `n=${pvMx.json && pvMx.json.recipientCount}`);

    // ---- Elegidos: ni eligiendo a mano entran baja/baneado/eliminado.
    const pvSel = await api(PORT, "POST", "/api/admin/bulk-email/preview", token,
      { mode: "selected", userIds: Object.values(ids), subject: "¡Feliz Navidad! 💛", body: "Hola." });
    ok(pvSel.status === 200 && pvSel.json.recipientCount === 2,
      "preview elegidos (todos los ids) → 2, exclusiones intactas", `n=${pvSel.json && pvSel.json.recipientCount}`);

    // ---- Guardas intactas: sin token 401, sin confirmación no se envía.
    const noAuth = await api(PORT, "POST", "/api/admin/bulk-email/preview", null, navidad);
    ok(noAuth.status === 401, "preview sin token → 401", `status=${noAuth.status}`);
    const sendNoConf = await api(PORT, "POST", "/api/admin/bulk-email/send", token, navidad);
    ok(sendNoConf.status === 400, "send sin confirmed → 400 (nada se envía)", `status=${sendNoConf.status}`);

    // ---- Envío con remitente mockeado: destinatarios exactos + baja.
    const express = require("express");
    const jwt = require("jsonwebtoken");
    const { router: reportsRouter, setEmailSender, bulkEmailHtml } = require("./routes/admin-reports");
    const sent = [];
    setEmailSender(async (msg) => { sent.push(msg); return { sent: true, id: "mock-navidad" }; });
    const app = express();
    app.use(express.json());
    app.use("/api/admin", reportsRouter);
    inProcessApp = await new Promise((resolve) => {
      const s = app.listen(PORT2, () => resolve(s));
    });
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(dbPath);
    const adminId = db.prepare("SELECT id FROM users WHERE is_admin = 1 ORDER BY id LIMIT 1").get().id;
    db.close();
    const adminJwt = jwt.sign({ uid: adminId }, JWT_SECRET);
    const sendOk = await api(PORT2, "POST", "/api/admin/bulk-email/send", adminJwt,
      { ...navidad, confirmed: true });
    ok(sendOk.status === 200 && sendOk.json.total === 2 && sendOk.json.sent === 2 && sendOk.json.failed === 0,
      "send confirmado → total 2, enviados 2 (ya no 400 sin destinatarios)", JSON.stringify(sendOk.json));
    const sentTo = sent.map((m) => m.to).sort();
    ok(JSON.stringify(sentTo) === JSON.stringify(["antiguo@test.com", "optin@test.com"]),
      "el envío va solo a los activos (sin baja/baneado/eliminado)", JSON.stringify(sentTo));
    ok(sent.every((m) => m.html.includes("Darme de baja") && /unsubscribe/i.test(m.html)),
      "cada correo lleva enlace de baja", "");
    ok(sent.every((m) => m.headers && m.headers["List-Unsubscribe"] &&
         m.headers["List-Unsubscribe-Post"] === "List-Unsubscribe=One-Click"),
      "cada correo lleva List-Unsubscribe one-click", "");
    ok(sent.every((m) => m.html.includes("tienes una cuenta en Reaviva tu Fe") &&
         !m.html.includes("aceptaste los correos de saludo")),
      "el pie ya no dice que aceptaron los correos (dice que tienen cuenta)", "");

    // ---- Pie de baja en los 4 idiomas, texto nuevo.
    const pies = {
      es: "tienes una cuenta en Reaviva tu Fe",
      en: "you have a Reaviva tu Fe account",
      fr: "tu as un compte Reaviva tu Fe",
      pt: "tem uma conta no Reaviva tu Fe",
    };
    for (const [lang, frase] of Object.entries(pies)) {
      const html = bulkEmailHtml("Hola.", "https://www.reavivaapp.com/api/auth/unsubscribe?u=1&t=x", lang);
      ok(html.includes(frase), `pie de baja ${lang} con texto nuevo`, "");
    }
  } finally {
    if (inProcessApp) inProcessApp.close();
    child.kill("SIGTERM");
  }
  console.log(`\n${passes} pasaron, ${failures} fallaron`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
