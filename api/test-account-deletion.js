/* Pruebas de eliminación de cuenta (4 dic 2026, App Store guideline 5.1.1(v)).
 *
 * Uso:  node test-account-deletion.js
 * No toca la base de producción: DB temporal + servidor real como
 * subproceso (mismo patrón de test-dm-retention.js).
 *
 * Diseño (decisión de Georges 30 nov 2026: GUARDAR TODO para el reporte
 * policial — NADA se borra físicamente):
 *  - SOFT-DELETE: deleted_at + deleted_email; email pasa a
 *    deleted_<id>@deleted.reaviva (libera el UNIQUE); name =
 *    "Usuario eliminado"; subscribed = 0; token_version + 1 (el JWT
 *    viejo deja de valer).
 *  - Todas las filas relacionadas (progreso, diario, mensajes, fotos,
 *    RV, compras) quedan intactas; el admin las sigue viendo.
 *  - La suscripción de la tienda (Google/Apple) NO se cancela sola: la
 *    respuesta advierte con texto claro cuando hay suscripción activa.
 *
 * Cubre:
 *  1) Eliminar sin contraseña → 400; con contraseña incorrecta → 401
 *     y la cuenta sigue intacta (login funciona, datos sin tocar).
 *  2) El admin NO puede eliminar su propia cuenta → 403.
 *  3) Eliminar con la contraseña correcta → 200, con
 *     tieneSuscripcionActiva=true y advertenciaSuscripcion cuando hay
 *     suscripción de pago activa (PayPal ACTIVE sembrada).
 *  4) Tras eliminar: login con el correo original → 401; el token viejo
 *     → 401 en /me; la fila sigue en users con deleted_at,
 *     deleted_email y email deleted_<id>@deleted.reaviva; el progreso,
 *     el diario y los DMs siguen en la base.
 *  5) El admin SIGUE viendo al usuario eliminado en /api/admin/users,
 *     en /api/admin/users/:id (con eliminadoEl y emailOriginal) y sus
 *     mensajes en el reporte de conversación.
 *  6) El correo original queda libre: registrarse de nuevo con él → 201.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const API_DIR = __dirname;
const JWT_SECRET = "test-deletion-secret";
const ADMIN_CODE = "test-admin-123";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "acct-del-"));
const dbPath = path.join(tmp, "test.db");
const PORT = 18796;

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

function waitFor(port, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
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

function startApi({ port }) {
  const env = {
    ...process.env,
    PORT: String(port),
    DB_PATH: dbPath,
    JWT_SECRET,
    ADMIN_CODE,
    TURSO_DATABASE_URL: "",
    TURSO_AUTH_TOKEN: "",
    RESEND_API_KEY: "",
  };
  delete env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  const child = spawn("node", ["server.js"], { cwd: API_DIR, env, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", () => {});
  child.stderr.on("data", (d) => process.stderr.write(`[api:${port}] ${d}`));
  return child;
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
  const bcrypt = require("bcryptjs");
  const db = new DatabaseSync(dbPath);
  const hash = bcrypt.hashSync("Test123!", 10);
  const insUser = db.prepare(
    `INSERT INTO users (name, email, password_hash, program_start, subscribed,
       email_verified, created_at, gender, country, platform, plan_type, banned)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`
  );
  insUser.run("Ana México", "ana@test.com", hash, "2026-11-20", 1, "2026-11-20 10:00:00", "F", "México", "android", "monthly", 0);
  insUser.run("Bruno Colombia", "bruno@test.com", hash, "2026-11-25", 1, "2026-11-25 09:00:00", "M", "Colombia", "ios", "monthly", 0);
  const uid = (email) => db.prepare("SELECT id FROM users WHERE email = ?").get(email).id;
  const u1 = uid("ana@test.com");
  const u2 = uid("bruno@test.com");
  // Suscripción PayPal ACTIVE para Ana (para la advertencia de la tienda).
  db.prepare(
    `INSERT INTO paypal_subscriptions (email, subscription_id, status, plan, next_billing_date)
     VALUES (?, ?, 'ACTIVE', 'monthly', '2027-01-04')`
  ).run("ana@test.com", "I-TESTANA123");
  // Datos de Ana que deben SOBREVIVIR a la eliminación (retención).
  const dmId = db.prepare(
    `INSERT INTO private_messages (from_user_id, to_user_id, text, created_at, expires_at)
     VALUES (?, ?, 'DM de Ana que debe quedar para el reporte', '2026-12-04 10:00:00', '2099-01-01 00:00:00')`
  ).run(u1, u2).lastInsertRowid;
  const progId = db.prepare(
    `INSERT INTO progress (user_id, day, done_at) VALUES (?, 1, '2026-11-21 10:00:00')`
  ).run(u1).lastInsertRowid;
  const journalId = db.prepare(
    `INSERT INTO journal (user_id, date, mood, text) VALUES (?, '2026-11-21', 'bien', 'Diario de Ana')`
  ).run(u1).lastInsertRowid;
  db.close();
  return { u1, u2, dmId, progId, journalId };
}

async function main() {
  const child = startApi({ port: PORT });
  try {
    await waitFor(PORT);
    const ids = seed();
    const { u1, u2, dmId, progId, journalId } = ids;
    const { DatabaseSync } = require("node:sqlite");
    const userRow = (id) => {
      const db = new DatabaseSync(dbPath);
      const row = db.prepare("SELECT id, email, deleted_email, name, subscribed, deleted_at, token_version, bio FROM users WHERE id = ?").get(id);
      db.close();
      return row;
    };
    const rowExists = (table, id) => {
      const db = new DatabaseSync(dbPath);
      const row = db.prepare(`SELECT id FROM ${table} WHERE id = ?`).get(id);
      db.close();
      return !!row;
    };

    const adminLogin = await api(PORT, "POST", "/api/auth/admin-login", null, { code: ADMIN_CODE });
    ok(adminLogin.status === 200 && adminLogin.json && adminLogin.json.token, "admin-login con el código", `status=${adminLogin.status}`);
    const adminToken = adminLogin.json.token;
    const loginAna = await api(PORT, "POST", "/api/auth/login", null, { email: "ana@test.com", password: "Test123!" });
    ok(loginAna.status === 200 && loginAna.json && loginAna.json.token, "login Ana", `status=${loginAna.status}`);
    const anaToken = loginAna.json.token;
    const loginBruno = await api(PORT, "POST", "/api/auth/login", null, { email: "bruno@test.com", password: "Test123!" });
    ok(loginBruno.status === 200 && loginBruno.json && loginBruno.json.token, "login Bruno", `status=${loginBruno.status}`);
    const brunoToken = loginBruno.json.token;

    // ---- 1) Sin contraseña → 400; contraseña incorrecta → 401, cuenta intacta.
    const sinClave = await api(PORT, "POST", "/api/auth/delete-account", anaToken, {});
    ok(sinClave.status === 400, "eliminar sin contraseña → 400", `status=${sinClave.status}`);
    const claveMala = await api(PORT, "POST", "/api/auth/delete-account", anaToken, { password: "ClaveEquivocada1!" });
    ok(claveMala.status === 401, "eliminar con contraseña incorrecta → 401", `status=${claveMala.status}`);
    const filaIntacta = userRow(u1);
    ok(filaIntacta && !filaIntacta.deleted_at && filaIntacta.email === "ana@test.com" && filaIntacta.subscribed === 1,
      "tras el intento fallido la cuenta sigue intacta", JSON.stringify(filaIntacta));
    const loginSigue = await api(PORT, "POST", "/api/auth/login", null, { email: "ana@test.com", password: "Test123!" });
    ok(loginSigue.status === 200, "tras el intento fallido el login sigue funcionando", `status=${loginSigue.status}`);

    // ---- 2) El admin no puede eliminarse a sí mismo.
    const adminDel = await api(PORT, "POST", "/api/auth/delete-account", adminToken, { password: "cualquiera" });
    ok(adminDel.status === 403, "el admin no puede eliminar su cuenta → 403", `status=${adminDel.status}`);

    // ---- 3) Eliminar con la contraseña correcta.
    const del = await api(PORT, "POST", "/api/auth/delete-account", anaToken, { password: "Test123!" });
    ok(del.status === 200 && del.json.deleted === true, "eliminar con contraseña correcta → 200", JSON.stringify(del.json));
    ok(del.json.tieneSuscripcionActiva === true && typeof del.json.advertenciaSuscripcion === "string"
      && del.json.advertenciaSuscripcion.includes("NO se canceló"),
      "la respuesta advierte que la suscripción de la tienda NO se cancela sola", JSON.stringify(del.json.advertenciaSuscripcion));

    // ---- 4) La cuenta queda cerrada pero los datos siguen.
    const loginDespues = await api(PORT, "POST", "/api/auth/login", null, { email: "ana@test.com", password: "Test123!" });
    ok(loginDespues.status === 401, "login con el correo original tras eliminar → 401", `status=${loginDespues.status}`);
    const meViejo = await api(PORT, "GET", "/api/auth/me", anaToken);
    ok(meViejo.status === 401, "el token viejo ya no vale en /me → 401", `status=${meViejo.status}`);
    const filaBorrada = userRow(u1);
    ok(filaBorrada && !!filaBorrada.deleted_at,
      "la fila sigue en users con deleted_at", JSON.stringify(filaBorrada));
    ok(filaBorrada.email === `deleted_${u1}@deleted.reaviva`,
      "el email pasó a deleted_<id>@deleted.reaviva", JSON.stringify(filaBorrada && filaBorrada.email));
    ok(filaBorrada.deleted_email === "ana@test.com",
      "deleted_email guarda el correo original", JSON.stringify(filaBorrada && filaBorrada.deleted_email));
    ok(filaBorrada.name === "Usuario eliminado" && filaBorrada.subscribed === 0 && (filaBorrada.token_version || 0) >= 1,
      "nombre anonimizado, plan desactivado, token_version incrementada", JSON.stringify(filaBorrada));
    ok(rowExists("private_messages", dmId), "el DM de Ana SIGUE en la base", "");
    const progSigue = (() => {
      const db = new DatabaseSync(dbPath);
      const row = db.prepare("SELECT user_id FROM progress WHERE user_id = ? AND day = 1").get(u1);
      db.close();
      return !!row;
    })();
    ok(progSigue, "el progreso de Ana SIGUE en la base", "");
    const journalSigue = (() => {
      const db = new DatabaseSync(dbPath);
      const row = db.prepare("SELECT user_id FROM journal WHERE user_id = ? AND date = '2026-11-21'").get(u1);
      db.close();
      return !!row;
    })();
    ok(journalSigue, "el diario de Ana SIGUE en la base", "");

    // ---- 5) El admin sigue viendo al usuario eliminado y sus mensajes.
    const usersAdmin = await api(PORT, "GET", "/api/admin/users", adminToken);
    const anaAdmin = (usersAdmin.json.users || []).find((u) => u.id === u1);
    ok(usersAdmin.status === 200 && anaAdmin && anaAdmin.cuentaEliminada === true
      && anaAdmin.emailOriginal === "ana@test.com",
      "admin users muestra a Ana como eliminada con su correo original", JSON.stringify(anaAdmin));
    const detailAdmin = await api(PORT, "GET", `/api/admin/users/${u1}`, adminToken);
    ok(detailAdmin.status === 200 && detailAdmin.json.cuentaEliminada === true
      && detailAdmin.json.eliminadoEl && detailAdmin.json.emailOriginal === "ana@test.com",
      "admin users/:id muestra eliminadoEl y emailOriginal", JSON.stringify({ eliminadoEl: detailAdmin.json.eliminadoEl, emailOriginal: detailAdmin.json.emailOriginal }));
    const repAna = await api(PORT, "GET", `/api/admin/reports/conversation/${u1}?date=2026-12-04`, adminToken);
    const repDMs = ((repAna.json.conversaciones || [])[0] || {}).mensajes || [];
    ok(repAna.status === 200 && repDMs.some((m) => m.id === dmId),
      "el reporte de conversación del admin SÍ incluye el DM de Ana", JSON.stringify(repDMs.map((m) => m.id)));
    const dmsAdmin = await api(PORT, "GET", `/api/admin/users/${u1}/dms`, adminToken);
    ok(dmsAdmin.status === 200 && (dmsAdmin.json.conversaciones || []).some((cv) => (cv.mensajes || []).some((m) => m.id === dmId)),
      "admin DMs SÍ incluye el DM de Ana", "");

    // ---- 6) El correo original queda libre para registrarse de nuevo.
    const reSignup = await api(PORT, "POST", "/api/auth/signup", null,
      { email: "ana@test.com", password: "Test123!", name: "Ana Nueva", gender: "F", birthdate: "1990-01-01", country: "México" });
    ok(reSignup.status === 201 && reSignup.json && reSignup.json.email === "ana@test.com",
      "registrarse de nuevo con el correo original → 201", `status=${reSignup.status} ${JSON.stringify(reSignup.json && reSignup.json.error)}`);
    const filaNueva = (() => {
      const db = new DatabaseSync(dbPath);
      const row = db.prepare("SELECT id, email, name, deleted_at FROM users WHERE email = ?").get("ana@test.com");
      db.close();
      return row;
    })();
    ok(filaNueva && filaNueva.id !== u1 && !filaNueva.deleted_at,
      "la nueva cuenta es una fila distinta, sin deleted_at", JSON.stringify(filaNueva));

    // Bruno (no eliminado) sigue entrando y su token sigue válido.
    const meBruno = await api(PORT, "GET", "/api/auth/me", brunoToken);
    ok(meBruno.status === 200, "el token de Bruno (no eliminado) sigue válido", `status=${meBruno.status}`);
  } finally {
    child.kill("SIGTERM");
  }
  console.log(`\n${passes} pasaron, ${failures} fallaron`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
