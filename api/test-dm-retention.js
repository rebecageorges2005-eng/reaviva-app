/* Pruebas de retención de DMs y comunidad (30 nov 2026).
 *
 * Decisiones de Georges 30 nov 2026:
 *  - RETENCIÓN: los DMs vencidos (48h) YA NO se borran físicamente; el
 *    usuario sigue viendo solo los no vencidos; el admin ve todo.
 *  - SOFT-DELETE: borrar un DM propio ya no hace DELETE físico: pone
 *    deleted_at; el mensaje desaparece para ambos usuarios pero queda
 *    para el reporte del admin con su fecha de borrado. Lo mismo para
 *    los mensajes de comunidad caducados (antes se borraban con DELETE).
 *
 * Uso:  node test-dm-retention.js
 * No toca la base de producción: DB temporal + servidor real como
 * subproceso (mismo patrón de test-admin-reports.js).
 *
 * Cubre:
 *  1) Un DM vencido SIGUE en la tabla tras leer la lista y el hilo
 *     (rutas que antes lo borraban con cleanupExpired).
 *  2) El hilo del usuario, la lista de conversaciones y el contador de
 *     no leídos NO muestran el DM vencido.
 *  3) El endpoint admin de DMs y el reporte de conversación SÍ muestran
 *     el DM vencido (con expirado=true).
 *  4) Borrar un DM propio (POST /api/dm/delete) deja la fila con
 *     deleted_at; el hilo del usuario ya no lo muestra; el admin y el
 *     reporte SÍ lo muestran con su fecha de borrado ("Eliminado el").
 *     Un segundo borrado NO cambia la fecha de borrado.
 *  5) Un mensaje de comunidad caducado SIGUE en la tabla, fuera de la
 *     vista del usuario (GET /api/community) y dentro del reporte y de
 *     la vista del admin. Lo mismo para un mensaje con deleted_at.
 *  6) Reaccionar a un DM vencido o borrado → 404 (no visible).
 *
 * NOTA: los mensajes borrados ANTES de este cambio ya no existen y no
 * se pueden recuperar: el DELETE físico anterior no dejaba rastro.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const API_DIR = __dirname;
const JWT_SECRET = "test-retention-secret";
const ADMIN_CODE = "test-admin-123";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dm-retention-"));
const dbPath = path.join(tmp, "test.db");
const PORT = 18794;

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

  // DM vivo (Ana → Bruno, 30 nov 10:00, vence 2 dic).
  const dmVivo = db.prepare(
    `INSERT INTO private_messages (from_user_id, to_user_id, text, created_at, expires_at)
     VALUES (?, ?, 'Hola Bruno, ¿cómo vas?', '2026-11-30 10:00:00', '2026-12-02 10:00:00')`
  ).run(u1, u2).lastInsertRowid;
  // DM vencido (Bruno → Ana, creado 29 nov, venció 29 nov 10:00).
  const dmVencido = db.prepare(
    `INSERT INTO private_messages (from_user_id, to_user_id, text, created_at, expires_at)
     VALUES (?, ?, 'Mensaje viejo expirado', '2026-11-29 09:00:00', '2026-11-29 10:00:00')`
  ).run(u2, u1).lastInsertRowid;
  // DM a borrar (Ana → Bruno, 30 nov 11:00, vence 2 dic).
  const dmBorrar = db.prepare(
    `INSERT INTO private_messages (from_user_id, to_user_id, text, created_at, expires_at)
     VALUES (?, ?, 'Este mensaje lo borraré', '2026-11-30 11:00:00', '2026-12-02 11:00:00')`
  ).run(u1, u2).lastInsertRowid;

  // Comunidad viva (Ana, 30 nov 09:30, vence 5 dic).
  const comVivo = db.prepare(
    `INSERT INTO community_comments (user_id, text, created_at, expires_at) VALUES (?, 'Hola a todos', '2026-11-30 09:30:00', '2026-12-05 09:30:00')`
  ).run(u1).lastInsertRowid;
  // Comunidad caducada (Bruno, creada 29 nov, venció 29 nov 10:00).
  const comVencido = db.prepare(
    `INSERT INTO community_comments (user_id, text, created_at, expires_at) VALUES (?, 'Mensaje viejo de comunidad', '2026-11-29 09:00:00', '2026-11-29 10:00:00')`
  ).run(u2).lastInsertRowid;
  // Comunidad borrada (Ana, 30 nov, deleted_at sembrado: no existe
  // endpoint de usuario para borrar en comunidad, se prueba el filtro).
  const comBorrado = db.prepare(
    `INSERT INTO community_comments (user_id, text, created_at, expires_at, deleted_at) VALUES (?, 'Mensaje borrado de comunidad', '2026-11-30 09:45:00', '2026-12-05 09:45:00', '2026-11-30 12:00:00')`
  ).run(u1).lastInsertRowid;
  // trivia_attempts se crea de forma perezosa en routes/trivia.js (no en el
  // arranque): crearla aquí con el mismo esquema (la usa collectUserActivity
  // en el reporte de conversación en PDF).
  db.exec(`CREATE TABLE IF NOT EXISTS trivia_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    day_key TEXT NOT NULL,
    score INTEGER NOT NULL,
    correct INTEGER NOT NULL,
    total INTEGER NOT NULL,
    rv_earned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.close();
  return { u1, u2, dmVivo, dmVencido, dmBorrar, comVivo, comVencido, comBorrado };
}

async function main() {
  const child = startApi({ port: PORT });
  try {
    await waitFor(PORT);
    const ids = seed();
    const { u1, u2, dmVivo, dmVencido, dmBorrar, comVivo, comVencido, comBorrado } = ids;
    const { DatabaseSync } = require("node:sqlite");
    const dmRow = (id) => {
      const db = new DatabaseSync(dbPath);
      const row = db.prepare("SELECT id, text, deleted_at, expires_at FROM private_messages WHERE id = ?").get(id);
      db.close();
      return row;
    };
    const comRow = (id) => {
      const db = new DatabaseSync(dbPath);
      const row = db.prepare("SELECT id, text, deleted_at, expires_at FROM community_comments WHERE id = ?").get(id);
      db.close();
      return row;
    };

    const adminLogin = await api(PORT, "POST", "/api/auth/admin-login", null, { code: ADMIN_CODE });
    ok(adminLogin.status === 200 && adminLogin.json && adminLogin.json.token, "admin-login con el código", `status=${adminLogin.status}`);
    const token = adminLogin.json.token;
    const loginAna = await api(PORT, "POST", "/api/auth/login", null, { email: "ana@test.com", password: "Test123!" });
    ok(loginAna.status === 200 && loginAna.json && loginAna.json.token, "login Ana", `status=${loginAna.status}`);
    const anaToken = loginAna.json.token;
    const loginBruno = await api(PORT, "POST", "/api/auth/login", null, { email: "bruno@test.com", password: "Test123!" });
    ok(loginBruno.status === 200 && loginBruno.json && loginBruno.json.token, "login Bruno", `status=${loginBruno.status}`);
    const brunoToken = loginBruno.json.token;

    // ---- 1) El DM vencido sigue existiendo tras leer lista, hilo y no leídos.
    const unreadAntes = await api(PORT, "GET", "/api/dm/unread-count", brunoToken);
    ok(unreadAntes.status === 200 && unreadAntes.json.count === 2,
      "unread-count Bruno = 2 (vivo + a borrar; vencido no cuenta)", JSON.stringify(unreadAntes.json));
    const convs = await api(PORT, "GET", "/api/dm/conversations", anaToken);
    ok(convs.status === 200 && (convs.json.conversaciones || []).length === 1,
      "conversaciones Ana = 1 (Bruno)", JSON.stringify((convs.json.conversaciones || []).length));
    ok((convs.json.conversaciones || [])[0] && convs.json.conversaciones[0].ultimo === "Este mensaje lo borraré",
      "último mensaje visible = el de las 11:00 (vencido fuera)", JSON.stringify((convs.json.conversaciones || [])[0]));
    const hilo = await api(PORT, "GET", `/api/dm/${u2}`, anaToken);
    ok(hilo.status === 200 && (hilo.json.mensajes || []).length === 2,
      "hilo Ana–Bruno trae 2 (vivo + a borrar; vencido fuera)", `n=${(hilo.json.mensajes || []).length}`);
    ok(!(hilo.json.mensajes || []).some((m) => m.id === dmVencido),
      "hilo NO incluye el DM vencido", "");
    ok(!!dmRow(dmVencido), "DM vencido SIGUE en la tabla tras las lecturas", JSON.stringify(dmRow(dmVencido)));

    // ---- 2) Borrar un DM propio → soft-delete.
    const del = await api(PORT, "POST", "/api/dm/delete", anaToken, { ids: [dmBorrar] });
    ok(del.status === 200 && del.json.eliminados === 1, "borrar DM propio → 200, eliminados 1", JSON.stringify(del.json));
    const borrado = dmRow(dmBorrar);
    ok(!!borrado && !!borrado.deleted_at, "DM borrado SIGUE en la tabla con deleted_at", JSON.stringify(borrado));
    const fechaBorrado = borrado && borrado.deleted_at;
    const hilo2 = await api(PORT, "GET", `/api/dm/${u2}`, anaToken);
    ok((hilo2.json.mensajes || []).length === 1 && hilo2.json.mensajes[0].id === dmVivo,
      "hilo tras borrar trae solo el vivo", `n=${(hilo2.json.mensajes || []).length}`);
    const convs2 = await api(PORT, "GET", "/api/dm/conversations", anaToken);
    ok((convs2.json.conversaciones || [])[0] && convs2.json.conversaciones[0].ultimo === "Hola Bruno, ¿cómo vas?",
      "último tras borrar = el vivo", JSON.stringify((convs2.json.conversaciones || [])[0]));
    const unreadDespues = await api(PORT, "GET", "/api/dm/unread-count", brunoToken);
    ok(unreadDespues.status === 200 && unreadDespues.json.count === 1,
      "unread-count Bruno = 1 tras el borrado", JSON.stringify(unreadDespues.json));
    // Un segundo borrado NO cambia la fecha de borrado.
    const del2 = await api(PORT, "POST", "/api/dm/delete", anaToken, { ids: [dmBorrar] });
    ok(del2.status === 200, "segundo borrado → 200", `status=${del2.status}`);
    ok(dmRow(dmBorrar).deleted_at === fechaBorrado,
      "segundo borrado NO cambia deleted_at", JSON.stringify(dmRow(dmBorrar)));

    // ---- 3) El admin SÍ ve el vencido y el borrado, con su fecha.
    const dmsAdmin = await api(PORT, "GET", `/api/admin/users/${u1}/dms`, token);
    const convAdmin = (dmsAdmin.json.conversaciones || [])[0];
    ok(dmsAdmin.status === 200 && convAdmin && convAdmin.total === 3,
      "admin dms: 3 mensajes (vivo + vencido + borrado)", `total=${convAdmin && convAdmin.total}`);
    const vencidoAdmin = (convAdmin.mensajes || []).find((m) => m.id === dmVencido);
    ok(!!vencidoAdmin && vencidoAdmin.expirado === true,
      "admin ve el vencido con expirado=true", JSON.stringify(vencidoAdmin));
    const borradoAdmin = (convAdmin.mensajes || []).find((m) => m.id === dmBorrar);
    ok(!!borradoAdmin && borradoAdmin.eliminadoEl && String(borradoAdmin.eliminadoEl).includes("30/11/2026"),
      "admin ve el borrado con Eliminado el 30/11/2026", JSON.stringify(borradoAdmin));

    // ---- 4) El reporte de conversación SÍ incluye vencido y borrado.
    const rep30 = await api(PORT, "GET", `/api/admin/reports/conversation/${u1}?date=2026-11-30`, token);
    const repDMs = ((rep30.json.conversaciones || [])[0] || {}).mensajes || [];
    ok(rep30.status === 200 && repDMs.some((m) => m.id === dmBorrar && m.eliminadoEl && String(m.eliminadoEl).includes("30/11/2026")),
      "reporte 30 nov incluye el borrado con su fecha", JSON.stringify(repDMs.map((m) => ({ id: m.id, eliminadoEl: m.eliminadoEl }))));
    const rep29 = await api(PORT, "GET", `/api/admin/reports/conversation/${u1}?date=2026-11-29`, token);
    const repDMs29 = ((rep29.json.conversaciones || [])[0] || {}).mensajes || [];
    ok(rep29.status === 200 && repDMs29.some((m) => m.id === dmVencido),
      "reporte 29 nov incluye el DM vencido", JSON.stringify(repDMs29.map((m) => m.id)));
    // El PDF de conversación también incluye el borrado (marca en el detalle).
    const pdfR = await fetch(`http://127.0.0.1:${PORT}/api/admin/reports/conversation/${u1}.pdf?date=2026-11-30`,
      { headers: { Authorization: `Bearer ${token}` } });
    const pdfBuf = Buffer.from(await pdfR.arrayBuffer());
    ok(pdfR.status === 200 && pdfBuf.slice(0, 5).toString() === "%PDF-" && pdfBuf.length > 1000,
      "conversation.pdf 30 nov es un PDF válido", `status=${pdfR.status} bytes=${pdfBuf.length}`);

    // ---- 5) Comunidad caducada y borrada: fuera de la vista del usuario, dentro del reporte.
    const comUser = await api(PORT, "GET", "/api/community", anaToken);
    const comIds = (comUser.json.comentarios || []).map((c) => c.id);
    ok(comUser.status === 200 && comIds.includes(comVivo),
      "comunidad del usuario incluye el vivo", `status=${comUser.status} n=${comIds.length}`);
    ok(!comIds.includes(comVencido), "comunidad del usuario NO incluye el caducado", JSON.stringify(comIds));
    ok(!comIds.includes(comBorrado), "comunidad del usuario NO incluye el borrado", JSON.stringify(comIds));
    ok(!!comRow(comVencido), "mensaje de comunidad caducado SIGUE en la tabla", JSON.stringify(comRow(comVencido)));
    ok(!!comRow(comBorrado) && !!comRow(comBorrado).deleted_at,
      "mensaje de comunidad borrado SIGUE en la tabla con deleted_at", JSON.stringify(comRow(comBorrado)));
    const comAdmin = await api(PORT, "GET", "/api/admin/community", token);
    const comList = comAdmin.json.comentarios || [];
    ok(comAdmin.status === 200 && comList.some((c) => c.id === comVencido),
      "admin community incluye el caducado", `n=${comList.length}`);
    const borradoCom = comList.find((c) => c.id === comBorrado);
    ok(!!borradoCom && borradoCom.eliminadoEl && String(borradoCom.eliminadoEl).includes("30/11/2026"),
      "admin community muestra el borrado con su fecha", JSON.stringify(borradoCom));
    const repCom30 = await api(PORT, "GET", `/api/admin/reports/conversation/${u1}?date=2026-11-30`, token);
    const repCom = repCom30.json.comunidad || [];
    ok(repCom.some((c) => c.texto === "Foto publicada" || c.texto === "Hola a todos") &&
      repCom.some((c) => c.eliminadoEl && String(c.eliminadoEl).includes("30/11/2026")),
      "reporte 30 nov incluye el mensaje de comunidad borrado con su fecha", JSON.stringify(repCom));
    const repCom29 = await api(PORT, "GET", `/api/admin/reports/conversation/${u2}?date=2026-11-29`, token);
    ok((repCom29.json.comunidad || []).some((c) => c.texto === "Mensaje viejo de comunidad"),
      "reporte 29 nov (Bruno) incluye el mensaje de comunidad caducado", JSON.stringify(repCom29.json.comunidad));

    // ---- 6) Reaccionar a un DM vencido o borrado → 404.
    const reacVencido = await api(PORT, "POST", "/api/reactions", anaToken,
      { message_id: dmVencido, message_type: "dm", reaction: "like" });
    ok(reacVencido.status === 404, "reacción a DM vencido → 404", `status=${reacVencido.status}`);
    const reacBorrado = await api(PORT, "POST", "/api/reactions", brunoToken,
      { message_id: dmBorrar, message_type: "dm", reaction: "like" });
    ok(reacBorrado.status === 404, "reacción a DM borrado → 404", `status=${reacBorrado.status}`);
    const reacVivo = await api(PORT, "POST", "/api/reactions", brunoToken,
      { message_id: dmVivo, message_type: "dm", reaction: "like" });
    ok(reacVivo.status === 200 && reacVivo.json.likes === 1,
      "reacción a DM vivo → 200 con 1 like", JSON.stringify(reacVivo.json));
  } finally {
    child.kill("SIGTERM");
  }
  console.log(`\n${passes} pasaron, ${failures} fallaron`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
