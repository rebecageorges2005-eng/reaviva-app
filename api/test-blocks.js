/* Pruebas de bloqueo de usuario (4 dic 2026, App Store guideline 1.2).
 *
 * Uso:  node test-blocks.js
 * No toca la base de producción: DB temporal + servidor real como
 * subproceso (mismo patrón de test-dm-retention.js).
 *
 * Cubre:
 *  1) POST /api/blocks: bloquear a uno mismo → 400; al admin → 400;
 *     a un usuario inexistente → 404; bloquear es idempotente.
 *  2) GET /api/blocks lista a los bloqueados.
 *  3) Bloquear → GET /api/community ya NO muestra los mensajes del
 *     bloqueado (solo para quien bloqueó: el bloqueado sigue viendo
 *     los del otro; filtro unidireccional en lectura).
 *  4) Bloquear → GET /api/dm/conversations ya NO muestra la
 *     conversación con el bloqueado, y GET /api/dm/:uid → 403.
 *  5) Bloquear → POST /api/dm, /voice, /photo y /file al bloqueado → 403
 *     en ambos sentidos; el límite diario NO se consume al bloquear.
 *  6) Bloquear → POST /api/dm/:uid/video-call → 403.
 *  7) Bloquear → el contador de no leídos ya NO cuenta los mensajes del
 *     bloqueado.
 *  8) DELETE /api/blocks → desbloquear: todo vuelve a aparecer y los
 *     envíos vuelven a funcionar (201).
 *  9) El admin SIGUE viendo los mensajes del bloqueado en Comunidad y
 *     en sus DMs (retención: el bloqueo solo filtra lecturas de usuario).
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const API_DIR = __dirname;
const JWT_SECRET = "test-blocks-secret";
const ADMIN_CODE = "test-admin-123";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "blocks-"));
const dbPath = path.join(tmp, "test.db");
const PORT = 18795;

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
  insUser.run("Ana México", "ana@test.com", hash, "2026-11-20", 1, "2026-11-20 10:00:00", "F", "México", "android", "annual", 0);
  insUser.run("Bruno Colombia", "bruno@test.com", hash, "2026-11-25", 1, "2026-11-25 09:00:00", "M", "Colombia", "ios", "monthly", 0);
  insUser.run("Carlos Venezuela", "carlos@test.com", hash, "2026-11-25", 1, "2026-11-25 09:00:00", "M", "Venezuela", "android", "monthly", 0);
  const uid = (email) => db.prepare("SELECT id FROM users WHERE email = ?").get(email).id;
  const u1 = uid("ana@test.com");
  const u2 = uid("bruno@test.com");
  const u3 = uid("carlos@test.com");

  // DM vivo Bruno → Ana (sin leer, para probar el contador).
  const dmBrunoAna = db.prepare(
    `INSERT INTO private_messages (from_user_id, to_user_id, text, created_at, expires_at)
     VALUES (?, ?, 'Hola Ana, soy Bruno', '2026-12-04 10:00:00', '2099-01-01 00:00:00')`
  ).run(u2, u1).lastInsertRowid;
  // DM vivo Ana → Carlos.
  const dmAnaCarlos = db.prepare(
    `INSERT INTO private_messages (from_user_id, to_user_id, text, created_at, expires_at)
     VALUES (?, ?, 'Hola Carlos', '2026-12-04 10:00:00', '2099-01-01 00:00:00')`
  ).run(u1, u3).lastInsertRowid;

  // Comunidad viva de Bruno y de Carlos.
  const comBruno = db.prepare(
    `INSERT INTO community_comments (user_id, text, created_at, expires_at) VALUES (?, 'Mensaje de Bruno en comunidad', '2026-12-04 09:30:00', '2099-01-01 00:00:00')`
  ).run(u2).lastInsertRowid;
  const comCarlos = db.prepare(
    `INSERT INTO community_comments (user_id, text, created_at, expires_at) VALUES (?, 'Mensaje de Carlos en comunidad', '2026-12-04 09:30:00', '2099-01-01 00:00:00')`
  ).run(u3).lastInsertRowid;
  db.close();
  return { u1, u2, u3, dmBrunoAna, dmAnaCarlos, comBruno, comCarlos };
}

async function main() {
  const child = startApi({ port: PORT });
  try {
    await waitFor(PORT);
    const ids = seed();
    const { u1, u2, u3, comBruno, comCarlos } = ids;
    const { DatabaseSync } = require("node:sqlite");
    const blockRow = (a, b) => {
      const db = new DatabaseSync(dbPath);
      const row = db.prepare("SELECT * FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?").get(a, b);
      db.close();
      return row;
    };

    const adminLogin = await api(PORT, "POST", "/api/auth/admin-login", null, { code: ADMIN_CODE });
    ok(adminLogin.status === 200 && adminLogin.json && adminLogin.json.token, "admin-login con el código", `status=${adminLogin.status}`);
    const adminToken = adminLogin.json.token;
    const adminId = adminLogin.json.user.id;
    const loginAna = await api(PORT, "POST", "/api/auth/login", null, { email: "ana@test.com", password: "Test123!" });
    ok(loginAna.status === 200 && loginAna.json && loginAna.json.token, "login Ana", `status=${loginAna.status}`);
    const anaToken = loginAna.json.token;
    const loginBruno = await api(PORT, "POST", "/api/auth/login", null, { email: "bruno@test.com", password: "Test123!" });
    ok(loginBruno.status === 200 && loginBruno.json && loginBruno.json.token, "login Bruno", `status=${loginBruno.status}`);
    const brunoToken = loginBruno.json.token;
    const loginCarlos = await api(PORT, "POST", "/api/auth/login", null, { email: "carlos@test.com", password: "Test123!" });
    ok(loginCarlos.status === 200 && loginCarlos.json && loginCarlos.json.token, "login Carlos", `status=${loginCarlos.status}`);
    const carlosToken = loginCarlos.json.token;

    // Estado inicial: Ana ve los mensajes de Bruno en comunidad y DM.
    const comAntes = await api(PORT, "GET", "/api/community", anaToken);
    const comIdsAntes = (comAntes.json.comentarios || []).map((c) => c.id);
    ok(comAntes.status === 200 && comIdsAntes.includes(comBruno) && comIdsAntes.includes(comCarlos),
      "antes de bloquear: Ana ve a Bruno y Carlos en comunidad", JSON.stringify(comIdsAntes));
    const unreadAntes = await api(PORT, "GET", "/api/dm/unread-count", anaToken);
    ok(unreadAntes.status === 200 && unreadAntes.json.count === 1,
      "antes de bloquear: unread-count Ana = 1 (DM de Bruno)", JSON.stringify(unreadAntes.json));
    const callAntes = await api(PORT, "POST", `/api/dm/${u2}/video-call`, anaToken, {});
    ok(callAntes.status === 200 && callAntes.json.roomUrl,
      "antes de bloquear: videollamada Ana → Bruno funciona (Ana es anual)", JSON.stringify(callAntes.json));

    // ---- 1) Reglas del POST: a uno mismo, al admin, inexistente.
    const selfBlock = await api(PORT, "POST", "/api/blocks", anaToken, { blocked_user_id: u1 });
    ok(selfBlock.status === 400, "bloquearse a uno mismo → 400", `status=${selfBlock.status}`);
    const adminBlock = await api(PORT, "POST", "/api/blocks", anaToken, { blocked_user_id: adminId });
    ok(adminBlock.status === 400, "bloquear al admin → 400", `status=${adminBlock.status}`);
    const ghostBlock = await api(PORT, "POST", "/api/blocks", anaToken, { blocked_user_id: 99999 });
    ok(ghostBlock.status === 404, "bloquear usuario inexistente → 404", `status=${ghostBlock.status}`);
    ok(!blockRow(u1, u1) && !blockRow(u1, adminId), "ningún bloqueo inválido quedó en la tabla", "");

    // ---- 2) Ana bloquea a Bruno (idempotente).
    const block = await api(PORT, "POST", "/api/blocks", anaToken, { blocked_user_id: u2 });
    ok(block.status === 200 && block.json.bloqueado === true, "Ana bloquea a Bruno → 200", JSON.stringify(block.json));
    const block2 = await api(PORT, "POST", "/api/blocks", anaToken, { blocked_user_id: u2 });
    ok(block2.status === 200, "segundo bloqueo → 200 (idempotente)", `status=${block2.status}`);
    const blocksList = await api(PORT, "GET", "/api/blocks", anaToken);
    ok(blocksList.status === 200 && (blocksList.json.bloqueados || []).length === 1
      && blocksList.json.bloqueados[0].uid === u2,
      "GET /api/blocks lista solo a Bruno", JSON.stringify(blocksList.json));

    // ---- 3) Comunidad: Ana ya no ve a Bruno; Bruno sí sigue viendo a Ana.
    const comDespues = await api(PORT, "GET", "/api/community", anaToken);
    const comIdsDespues = (comDespues.json.comentarios || []).map((c) => c.id);
    ok(!comIdsDespues.includes(comBruno), "tras bloquear: Ana NO ve el mensaje de Bruno", JSON.stringify(comIdsDespues));
    ok(comIdsDespues.includes(comCarlos), "tras bloquear: Ana SÍ ve el mensaje de Carlos", JSON.stringify(comIdsDespues));
    const comBrunoVe = await api(PORT, "GET", "/api/community", brunoToken);
    ok((comBrunoVe.json.comentarios || []).length === 2,
      "el bloqueado (Bruno) sigue viendo la comunidad completa (filtro unidireccional)", `n=${(comBrunoVe.json.comentarios || []).length}`);

    // ---- 4) DM: lista e hilo filtran la conversación con Bruno.
    const convs = await api(PORT, "GET", "/api/dm/conversations", anaToken);
    const convUids = (convs.json.conversaciones || []).map((c) => c.uid);
    ok(convs.status === 200 && !convUids.includes(u2) && convUids.includes(u3),
      "conversaciones Ana: sin Bruno, con Carlos", JSON.stringify(convUids));
    const hiloBloqueado = await api(PORT, "GET", `/api/dm/${u2}`, anaToken);
    ok(hiloBloqueado.status === 403, "hilo Ana–Bruno → 403", `status=${hiloBloqueado.status}`);
    const hiloCarlos = await api(PORT, "GET", `/api/dm/${u3}`, anaToken);
    ok(hiloCarlos.status === 200, "hilo Ana–Carlos sigue abierto → 200", `status=${hiloCarlos.status}`);

    // ---- 5) Envíos en ambos sentidos → 403 (texto, voz, foto, archivo).
    const dmAB = await api(PORT, "POST", "/api/dm", anaToken, { to_user_id: u2, text: "Hola Bruno" });
    ok(dmAB.status === 403 && String(dmAB.json.message || "").includes("Bloqueaste"),
      "Ana → Bruno (texto) → 403 'Bloqueaste'", JSON.stringify(dmAB.json));
    const dmBA = await api(PORT, "POST", "/api/dm", brunoToken, { to_user_id: u1, text: "Hola Ana" });
    ok(dmBA.status === 403 && String(dmBA.json.message || "").includes("te bloqueó"),
      "Bruno → Ana (texto) → 403 'te bloqueó'", JSON.stringify(dmBA.json));
    const voiceAB = await api(PORT, "POST", "/api/dm/voice", anaToken, { to_user_id: u2, audio: "data:audio/webm;base64,AAAA" });
    ok(voiceAB.status === 403, "Ana → Bruno (voz) → 403", `status=${voiceAB.status}`);
    const photoAB = await api(PORT, "POST", "/api/dm/photo", anaToken, { to_user_id: u2, photo: "data:image/jpeg;base64,/9j/4A==" });
    ok(photoAB.status === 403, "Ana → Bruno (foto) → 403", `status=${photoAB.status}`);
    const fileAB = await api(PORT, "POST", "/api/dm/file", anaToken, { to_user_id: u2, file: "data:application/pdf;base64,JVBERi0=", file_name: "prueba.pdf" });
    ok(fileAB.status === 403, "Ana → Bruno (archivo) → 403", `status=${fileAB.status}`);
    const dmAC = await api(PORT, "POST", "/api/dm", anaToken, { to_user_id: u3, text: "Hola Carlos de nuevo" });
    ok(dmAC.status === 201, "Ana → Carlos (texto) sigue funcionando → 201", `status=${dmAC.status}`);

    // ---- 6) Videollamada con el bloqueado → 403 por BLOQUEADO (no por plan).
    const callAB = await api(PORT, "POST", `/api/dm/${u2}/video-call`, anaToken, {});
    ok(callAB.status === 403 && callAB.json.error === "BLOQUEADO",
      "videollamada Ana → Bruno → 403 BLOQUEADO", JSON.stringify(callAB.json));

    // ---- 7) Contador de no leídos ya no cuenta al bloqueado.
    const unreadDespues = await api(PORT, "GET", "/api/dm/unread-count", anaToken);
    ok(unreadDespues.status === 200 && unreadDespues.json.count === 0,
      "unread-count Ana = 0 tras bloquear (el DM de Bruno no cuenta)", JSON.stringify(unreadDespues.json));

    // ---- 9) El admin SIGUE viendo todo (comunidad + DMs del bloqueado).
    const comAdmin = await api(PORT, "GET", "/api/admin/community", adminToken);
    ok(comAdmin.status === 200 && (comAdmin.json.comentarios || []).some((c) => c.id === comBruno),
      "admin community SÍ incluye el mensaje de Bruno", `n=${(comAdmin.json.comentarios || []).length}`);
    const dmsAdmin = await api(PORT, "GET", `/api/admin/users/${u1}/dms`, adminToken);
    ok(dmsAdmin.status === 200 && (dmsAdmin.json.conversaciones || []).some((cv) => (cv.mensajes || []).some((m) => m.texto === "Hola Ana, soy Bruno")),
      "admin DMs SÍ incluye el DM de Bruno a Ana", JSON.stringify((dmsAdmin.json.conversaciones || []).map((cv) => cv.total)));
    const { DatabaseSync: DS } = require("node:sqlite");
    const dbCheck = new DS(dbPath);
    const dmRow = dbCheck.prepare("SELECT COUNT(*) AS n FROM private_messages WHERE from_user_id = ? AND to_user_id = ?").get(u2, u1);
    dbCheck.close();
    ok(dmRow && dmRow.n === 1, "la fila del DM bloqueado SIGUE en la base (nada se borró)", JSON.stringify(dmRow));

    // ---- 8) Desbloquear: todo vuelve.
    const unblock = await api(PORT, "DELETE", `/api/blocks/${u2}`, anaToken);
    ok(unblock.status === 200 && unblock.json.bloqueado === false, "desbloquear → 200", JSON.stringify(unblock.json));
    ok(!blockRow(u1, u2), "la fila user_blocks desapareció tras desbloquear", "");
    const comVuelve = await api(PORT, "GET", "/api/community", anaToken);
    ok((comVuelve.json.comentarios || []).some((c) => c.id === comBruno),
      "tras desbloquear: Ana vuelve a ver a Bruno en comunidad", "");
    const convsVuelven = await api(PORT, "GET", "/api/dm/conversations", anaToken);
    ok((convsVuelven.json.conversaciones || []).some((c) => c.uid === u2),
      "tras desbloquear: la conversación con Bruno vuelve a la lista", "");
    const unreadVuelve = await api(PORT, "GET", "/api/dm/unread-count", anaToken);
    ok(unreadVuelve.status === 200 && unreadVuelve.json.count === 1,
      "tras desbloquear: unread-count Ana = 1 (el DM de Bruno)", JSON.stringify(unreadVuelve.json));
    const hiloVuelve = await api(PORT, "GET", `/api/dm/${u2}`, anaToken);
    ok(hiloVuelve.status === 200, "tras desbloquear: el hilo vuelve → 200", `status=${hiloVuelve.status}`);
    const dmVuelve = await api(PORT, "POST", "/api/dm", anaToken, { to_user_id: u2, text: "Hola de nuevo Bruno" });
    ok(dmVuelve.status === 201, "tras desbloquear: enviar DM vuelve a funcionar → 201", `status=${dmVuelve.status}`);
    const unblock2 = await api(PORT, "DELETE", `/api/blocks/${u2}`, anaToken);
    ok(unblock2.status === 200, "segundo desbloqueo → 200 (idempotente)", `status=${unblock2.status}`);
  } finally {
    child.kill("SIGTERM");
  }
  console.log(`\n${passes} pasaron, ${failures} fallaron`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
