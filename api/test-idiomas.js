/* Pruebas: idioma del dispositivo (es/en/fr/pt) en backend.
 * Decisión de Georges 24 dic 2026: texto según idioma del dispositivo,
 * SIN selector manual; audios en español. users.language se sincroniza
 * desde el idioma detectado que mandan web/móvil en registro, login y
 * PATCH /api/auth/language; los correos del sistema salen en ese idioma.
 *
 * Uso:  node test-idiomas.js
 * No toca producción: BD temporal + servidor real como subproceso,
 * RESEND_API_KEY vacía (ningún correo real; los correos se verifican
 * inspeccionando los constructores build*Email).
 *
 * Casos:
 *  A. normalizeLanguage: variantes regionales e inválidos.
 *  B. Constructores de correo en en/fr/pt + español por defecto.
 *  C. Registro en inglés guarda language='en'; sin idioma → 'es';
 *     idioma inválido en registro se ignora → 'es' (backcompat).
 *  D. Página /verify y bienvenida en el idioma guardado.
 *  E. Login con language actualiza; sin language o inválido conserva;
 *     contraseña incorrecta NO actualiza y el error va en el idioma
 *     del body.
 *  F. PATCH /api/auth/language: sincroniza, rechaza inválidos (400)
 *     y exige sesión (401).
 *  G. Columna users.language: default 'es' y CHECK de valores.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const API_DIR = __dirname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "idiomas-"));
const dbPath = path.join(tmp, "test.db");
process.env.DB_PATH = dbPath;
process.env.JWT_SECRET = "test-idiomas-secret";
process.env.TURSO_DATABASE_URL = "";
process.env.TURSO_AUTH_TOKEN = "";
process.env.RESEND_API_KEY = "";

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
  try { j = await r.json(); } catch { /* sin cuerpo JSON */ }
  return { status: r.status, json: j };
}

function dbAll(sql, ...args) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(dbPath);
  try { return db.prepare(sql).all(...args); } finally { db.close(); }
}
function dbOne(sql, ...args) { return dbAll(sql, ...args)[0]; }

async function main() {
  // Migraciones sobre la BD temporal (crea users.language).
  await require("./db").ready;

  /* ---- A. normalizeLanguage ---- */
  const { normalizeLanguage, SUPPORTED_LANGUAGES } = require("./language");
  ok(JSON.stringify(SUPPORTED_LANGUAGES) === JSON.stringify(["es", "en", "fr", "pt"]),
    "idiomas soportados = es/en/fr/pt");
  ok(normalizeLanguage("en-US") === "en" && normalizeLanguage("fr_FR") === "fr" &&
     normalizeLanguage(" PT-br ") === "pt" && normalizeLanguage("es") === "es",
    "variantes regionales se normalizan al código base");
  ok(normalizeLanguage("de") === null && normalizeLanguage("") === null &&
     normalizeLanguage(null) === null && normalizeLanguage(42) === null,
    "valores inválidos → null");

  /* ---- B. Constructores de correo ---- */
  const email = require("./email");
  const verEn = email.buildVerificationEmail({ name: "Ana", token: "tok123", language: "en" });
  ok(verEn.subject.includes("Confirm your") && verEn.html.includes("Confirm my account") &&
     verEn.html.includes('lang="en"'), "verificación en inglés", verEn.subject);
  const verFr = email.buildVerificationEmail({ name: "Ana", token: "tok123", language: "fr" });
  ok(verFr.html.includes("Confirmer mon compte") && verFr.html.includes("Bonjour Ana"),
    "verificación en francés");
  const verPt = email.buildVerificationEmail({ name: "Ana", token: "tok123", language: "pt" });
  ok(verPt.html.includes("Confirmar a minha conta"), "verificación en portugués");
  const verEs = email.buildVerificationEmail({ name: "Ana", token: "tok123" });
  ok(verEs.subject === "Confirma tu cuenta en Reaviva tu Fe 💛" &&
     verEs.html.includes("Confirmar mi cuenta"), "verificación sin idioma = español de siempre");
  const verBad = email.buildVerificationEmail({ name: "Ana", token: "tok123", language: "de" });
  ok(verBad.html.includes("Confirmar mi cuenta"), "verificación con idioma inválido cae a español");

  const welEn = email.buildWelcomeEmail({ name: "Ana", language: "en" });
  ok(welEn.subject.includes("is active") && welEn.html.includes("7 free days"), "bienvenida en inglés");
  const resetFr = email.buildPasswordResetCodeEmail({ name: "Ana", code: "123456", language: "fr" });
  ok(resetFr.subject.includes("code temporaire") && resetFr.html.includes("123456") &&
     resetFr.html.includes("expire dans 10 secondes"), "código de recuperación en francés");
  const dailyEn = email.buildDailyProgressEmail({
    name: "Ana", programDay: 5, phase: 1, part: "x", taskTitle: "Tarea",
    completedCount: 4, streak: 2, pending: false, language: "en",
  });
  ok(dailyEn.subject.includes("Your day 5") && dailyEn.html.includes("Continue my day 5"),
    "correo diario en inglés");
  const renewalFr = email.buildRenewalReminderEmail({
    name: "Ana", expiresAt: "2027-01-15 00:00:00", language: "fr",
  });
  ok(renewalFr.subject.includes("se renouvelle bientôt"), "renovación anual en francés");
  const planEn = email.buildPlanChangedEmail({ name: "Ana", plan: "annual", bonus: 200, language: "en" });
  ok(planEn.subject.includes("Annual plan is active") && planEn.html.includes("200 RV"),
    "cambio de plan en inglés");
  const payPt = email.buildPaymentFailedEmail({ name: "Ana", graceUntil: null, language: "pt" });
  ok(payPt.subject.includes("não pôde ser processado"), "pago fallido en portugués");
  const loginEn = email.buildLoginAlertEmail({
    name: "Ana", ip: "1.2.3.4", country: "USA", city: "Miami", device: "Chrome on Android", language: "en",
  });
  ok(loginEn.subject.includes("New sign-in") && loginEn.html.includes("Was this you?"),
    "alerta de login en inglés");
  const celebEn = email.buildCelebrationEmail({
    asunto: "🎂 Hoy celebramos tu vida, Ana", titulo: "🎂 Hoy celebramos tu vida, Ana",
    parrafos: ["Texto de la plantilla."], language: "en",
  });
  ok(celebEn.html.includes("Open Reaviva tu Fe") && celebEn.html.includes("Texto de la plantilla."),
    "celebración: plantilla base en inglés, cuerpo de plantilla en español (documentado)");

  const { MESSAGES, MESSAGES_I18N, winbackHtml } = require("./winback");
  ok(["es", "en", "fr", "pt"].every((l) => MESSAGES_I18N[l].length === MESSAGES.length),
    "winback: banco completo en los 4 idiomas");
  const wbEn = winbackHtml({ name: "Ana", msg: MESSAGES_I18N.en[0], unsubUrl: "https://x/u", language: "en" });
  ok(wbEn.includes("Today's word for you is") && wbEn.includes("Consistency") &&
     wbEn.includes("I don't want to receive more emails"), "winback en inglés");

  const { buildNotification } = require("./daily-notifications");
  const notifEn = buildNotification(
    { name: "Ana", gender: "F", program_start: "2026-12-20", language: "en" },
    [1, 2, 3], "2026-12-24", null);
  ok(notifEn.title.includes("still pending") && notifEn.body.includes("Hello Ana,"),
    "aviso diario en app en inglés", notifEn.title);
  const notifEs = buildNotification(
    { name: "Ana", gender: "F", program_start: "2026-12-20" }, [1, 2, 3], "2026-12-24", null);
  ok(notifEs.title.includes("Tienes pendiente"), "aviso diario sin idioma = español");

  /* ---- G. Columna: default + CHECK ---- */
  const cols = dbAll("PRAGMA table_info(users)").map((c) => c.name);
  ok(cols.includes("language"), "columna users.language existe tras migración");
  const bcrypt = require("bcryptjs");
  {
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(dbPath);
    db.prepare(`INSERT INTO users (email, name, password_hash, email_verified)
                VALUES (?, ?, ?, 1)`)
      .run("semilla@test.com", "Semilla", bcrypt.hashSync("Test123!", 10));
    let checkRejected = false;
    try {
      db.prepare(`INSERT INTO users (email, name, password_hash, language)
                  VALUES (?, ?, ?, 'de')`)
        .run("malo@test.com", "Malo", bcrypt.hashSync("Test123!", 10));
    } catch { checkRejected = true; }
    db.close();
    ok(checkRejected, "CHECK rechaza language fuera de es/en/fr/pt");
  }
  ok(dbOne("SELECT language FROM users WHERE email = ?", "semilla@test.com").language === "es",
    "usuario sin idioma queda en 'es' por defecto");

  /* ---- Servidor real ---- */
  const PORT = 3197;
  const child = spawn("node", ["server.js"], {
    cwd: API_DIR,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", () => {});
  child.stderr.on("data", (d) => process.stderr.write(`[api:${PORT}] ${d}`));
  try {
    await waitHealth(PORT);
    const base = { password: "Test123!", birthdate: "1990-05-10", gender: "F", country: "Estados Unidos", platform: "android" };

    /* ---- C. Registro ---- */
    const signupEn = await api(PORT, "POST", "/api/auth/signup", null,
      { ...base, name: "Ana English", email: "ana.en@test.com", language: "en-US" });
    ok(signupEn.status === 201 && signupEn.json.language === "en",
      "registro en inglés → 201 con language='en'", JSON.stringify(signupEn.json));
    ok(signupEn.json.message.includes("confirmation link"), "mensaje de registro en inglés");
    ok(dbOne("SELECT language FROM users WHERE email = ?", "ana.en@test.com").language === "en",
      "registro guarda users.language='en'");

    const signupOld = await api(PORT, "POST", "/api/auth/signup", null,
      { ...base, name: "Cliente Viejo", email: "viejo@test.com" });
    ok(signupOld.status === 201 && signupOld.json.language === "es" &&
       dbOne("SELECT language FROM users WHERE email = ?", "viejo@test.com").language === "es",
      "registro sin language (cliente viejo) → 'es'");

    const signupBad = await api(PORT, "POST", "/api/auth/signup", null,
      { ...base, name: "Idioma Raro", email: "raro@test.com", language: "de" });
    ok(signupBad.status === 201 && signupBad.json.language === "es",
      "registro con language inválido se ignora → 'es' (no rompe)");

    const signupWeakFr = await api(PORT, "POST", "/api/auth/signup", null,
      { ...base, name: "Faible", email: "faible@test.com", password: "debil", language: "fr" });
    ok(signupWeakFr.status === 400 && signupWeakFr.json.error.includes("mot de passe"),
      "error de registro en francés", JSON.stringify(signupWeakFr.json));

    /* ---- D. Verify en el idioma guardado ---- */
    const tokenRow = dbOne("SELECT verification_token FROM users WHERE email = ?", "ana.en@test.com");
    const verifyRes = await fetch(`http://127.0.0.1:${PORT}/api/auth/verify?token=${tokenRow.verification_token}`);
    const verifyHtml = await verifyRes.text();
    ok(verifyRes.status === 200 && verifyHtml.includes('lang="en"') &&
       verifyHtml.includes("Account confirmed"), "página /verify en inglés");

    /* ---- E. Login sincroniza el idioma del dispositivo ---- */
    const loginFr = await api(PORT, "POST", "/api/auth/login", null,
      { email: "ana.en@test.com", password: "Test123!", language: "fr-FR", platform: "android" });
    ok(loginFr.status === 200 && loginFr.json.user.language === "fr",
      "login con language fr → user.language='fr'", JSON.stringify(loginFr.json?.user?.language));
    ok(dbOne("SELECT language FROM users WHERE email = ?", "ana.en@test.com").language === "fr",
      "login actualiza users.language a 'fr'");
    const jwt = loginFr.json.token;

    const loginNoLang = await api(PORT, "POST", "/api/auth/login", null,
      { email: "ana.en@test.com", password: "Test123!" });
    ok(loginNoLang.status === 200 && loginNoLang.json.user.language === "fr",
      "login sin language conserva 'fr' (cliente viejo)");

    const loginBadLang = await api(PORT, "POST", "/api/auth/login", null,
      { email: "ana.en@test.com", password: "Test123!", language: "de" });
    ok(loginBadLang.status === 200 && loginBadLang.json.user.language === "fr",
      "login con language inválido conserva 'fr'");

    const loginWrongPt = await api(PORT, "POST", "/api/auth/login", null,
      { email: "ana.en@test.com", password: "Mala123!", language: "pt" });
    ok(loginWrongPt.status === 401 && loginWrongPt.json.error.includes("incorretos"),
      "error de credenciales en portugués (idioma del body)");
    ok(dbOne("SELECT language FROM users WHERE email = ?", "ana.en@test.com").language === "fr",
      "login fallido NO cambia users.language");

    const me = await api(PORT, "GET", "/api/auth/me", jwt);
    ok(me.status === 200 && me.json.user.language === "fr", "GET /me incluye language='fr'");

    /* ---- F. PATCH de sincronización ---- */
    const patchPt = await api(PORT, "PATCH", "/api/auth/language", jwt, { language: "pt-BR" });
    ok(patchPt.status === 200 && patchPt.json.language === "pt" &&
       patchPt.json.user.language === "pt",
      "PATCH language pt-BR → 'pt' con payload de usuario", JSON.stringify(patchPt.json));
    ok(dbOne("SELECT language FROM users WHERE email = ?", "ana.en@test.com").language === "pt",
      "PATCH persiste users.language='pt'");

    const patchBad = await api(PORT, "PATCH", "/api/auth/language", jwt, { language: "de" });
    ok(patchBad.status === 400, "PATCH con language inválido → 400");
    ok(dbOne("SELECT language FROM users WHERE email = ?", "ana.en@test.com").language === "pt",
      "PATCH inválido no cambia el idioma guardado");

    const patchMissing = await api(PORT, "PATCH", "/api/auth/language", jwt, {});
    ok(patchMissing.status === 400, "PATCH sin language → 400");

    const patchNoAuth = await api(PORT, "PATCH", "/api/auth/language", null, { language: "en" });
    ok(patchNoAuth.status === 401, "PATCH sin sesión → 401");

    /* ---- Recuperación / reenvío en el idioma pedido ---- */
    const forgotEn = await api(PORT, "POST", "/api/auth/forgot-password", null,
      { email: "ana.en@test.com", language: "en" });
    ok(forgotEn.status === 200 && forgotEn.json.message.includes("10-second code"),
      "forgot-password responde en inglés");
    const resendFr = await api(PORT, "POST", "/api/auth/resend-verification", null,
      { email: "viejo@test.com", language: "fr" });
    ok(resendFr.status === 200 && resendFr.json.message.includes("nouveau lien"),
      "resend-verification responde en francés");
  } finally {
    child.kill("SIGTERM");
  }
  console.log(`\n${passes} pasaron, ${failures} fallaron`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
