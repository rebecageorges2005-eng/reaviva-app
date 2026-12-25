/* Pruebas: insignia de iniciales en Comunidad para quien no tiene plan
 * (24 dic 2026, decisión de Georges: primero M/F por género, corregido
 * a las dos primeras letras del nombre — Carlos → CA, María → MA).
 *
 * Regla: sin plan → "Guest" + iniciales (dos letras) y SIN foto;
 * con plan/admin → nombre y foto/avatar de siempre, iniciales null.
 * Nunca se expone el nombre real.
 *
 * Uso: node test-iniciales.js
 * BD temporal + servidor real; no toca producción.
 */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const API_DIR = __dirname;
const JWT_SECRET = "test-iniciales-secret";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iniciales-"));
const dbPath = path.join(tmp, "test.db");
const PORT = 3400 + Math.floor(Math.random() * 400);
process.env.DB_PATH = dbPath;
process.env.JWT_SECRET = JWT_SECRET;
process.env.ADMIN_CODE = "test-admin-123";
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;
process.env.RESEND_API_KEY = "";

let failures = 0, passes = 0;
function ok(cond, name, extra = "") {
  if (cond) { passes++; console.log(`  PASS ${name}`); }
  else { failures++; console.log(`  FAIL ${name} ${extra}`); }
}
function waitFor(port, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try { const r = await fetch(`http://127.0.0.1:${port}/api/health`); if (r.ok) return resolve(); } catch {}
      if (Date.now() - start > timeoutMs) return reject(new Error("servidor no levantó"));
      setTimeout(tick, 300);
    };
    tick();
  });
}
async function api(method, pathName, token) {
  const r = await fetch(`http://127.0.0.1:${PORT}${pathName}`, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, json: j };
}

const FOTO = "data:image/png;base64,iVBORw0KGgo=";

function seed() {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(dbPath);
  const ins = db.prepare(
    `INSERT INTO users (name, email, password_hash, email_verified, subscribed, is_admin, photo, country_code, chat_alias)
     VALUES (?, ?, 'hash-de-prueba', 1, ?, ?, ?, ?, ?)`
  );
  const add = (name, email, sub, admin, alias) =>
    Number(ins.run(name, email, sub, admin, FOTO, "MX", alias).lastInsertRowid);
  const ids = {
    carlos: add("Carlos Pérez", "carlos@test.com", 0, 0, null),
    maria: add("María José", "maria@test.com", 0, 0, null),
    angela: add("Ángela Ruiz", "angela@test.com", 0, 0, null),
    pedro: add("Pedro Pagado", "pedro@test.com", 1, 0, null),
    admin: add("Admin Real", "admin@test.com", 0, 1, "Guest007"),
  };
  const msg = db.prepare(
    "INSERT INTO community_comments (user_id, text, msg_type, expires_at) VALUES (?, ?, 'text', datetime('now','+28 hours'))"
  );
  const msgIds = {};
  for (const [k, id] of Object.entries(ids)) msgIds[k] = Number(msg.run(id, "hola de " + k).lastInsertRowid);
  const now = Math.floor(Date.now() / 1000);
  const on = db.prepare("INSERT INTO online_users (user_id, last_seen) VALUES (?, ?)");
  for (const id of Object.values(ids)) on.run(id, now);
  db.prepare("INSERT INTO hidden_messages (user_id, message_id) VALUES (?, ?)").run(ids.pedro, msgIds.carlos);
  db.close();
  return ids;
}

async function main() {
  // Unidad: dos primeras letras del primer nombre, sin acentos.
  const { inicialesDosLetras } = require("./routes/community");
  ok(inicialesDosLetras("Carlos") === "CA", "Carlos → CA");
  ok(inicialesDosLetras("María José") === "MA", "María José → MA");
  ok(inicialesDosLetras("Ángela Ruiz") === "AN", "Ángela → AN (sin acento)");
  ok(inicialesDosLetras("  luis ") === "LU", "minúsculas/espacios → LU");
  ok(inicialesDosLetras("") === "??", "sin nombre → ??");

  const child = spawn("node", ["server.js"], {
    cwd: API_DIR, env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", () => {});
  child.stderr.on("data", (d) => process.stderr.write(`[api] ${d}`));
  try {
    await waitFor(PORT);
    const ids = seed();
    const jwt = require("jsonwebtoken");
    const tokenCarlos = jwt.sign({ uid: ids.carlos }, JWT_SECRET);
    const tokenPedro = jwt.sign({ uid: ids.pedro }, JWT_SECRET);

    const feed = await api("GET", "/api/community", tokenCarlos);
    ok(feed.status === 200, "GET /api/community 200", `status=${feed.status}`);
    const porUid = {};
    for (const c of feed.json.comentarios || []) porUid[c.uid] = c;

    const c = porUid[ids.carlos];
    ok(c && c.nombre === "Guest" && c.iniciales === "CA" && c.con_plan === false && c.foto === null,
      "sin plan (Carlos): Guest + CA, con_plan=false, sin foto", JSON.stringify(c));
    const m = porUid[ids.maria];
    ok(m && m.iniciales === "MA" && m.con_plan === false, "sin plan (María): MA", JSON.stringify(m));
    const a = porUid[ids.angela];
    ok(a && a.iniciales === "AN", "sin plan (Ángela): AN", JSON.stringify(a));
    const p = porUid[ids.pedro];
    ok(p && p.con_plan === true && p.iniciales === null && p.foto === FOTO && p.nombre === "PP · MX",
      "con plan: nombre y foto de siempre, sin insignia", JSON.stringify(p));
    const ad = porUid[ids.admin];
    ok(ad && ad.nombre === "Guest007" && ad.con_plan === true && ad.iniciales === null,
      "admin: apodo de siempre, sin insignia", JSON.stringify(ad));
    const textoFeed = JSON.stringify(feed.json);
    ok(!textoFeed.includes("Carlos") && !textoFeed.includes("María") && !textoFeed.includes("@test.com"),
      "nunca se expone nombre real ni correo");

    const online = await api("GET", "/api/community/online", tokenCarlos);
    const on = online.json.usuarios || [];
    ok(on.some((u) => u.iniciales === "CA" && u.con_plan === false && u.foto === null),
      "en línea sin plan: CA sin foto", JSON.stringify(on));
    ok(on.some((u) => u.nombre === "PP · MX" && u.con_plan === true && u.foto === FOTO),
      "en línea con plan: foto de siempre", JSON.stringify(on));

    const hidden = await api("GET", "/api/community/hidden", tokenPedro);
    const h = (hidden.json.ocultos || [])[0];
    ok(hidden.status === 200 && h && h.iniciales === "CA" && h.con_plan === false && h.foto === null,
      "ocultos: autor sin plan con CA y sin foto", JSON.stringify(hidden.json));

    const noAuth = await api("GET", "/api/community", null);
    ok(noAuth.status === 401, "sin token → 401 (seguridad intacta)", `status=${noAuth.status}`);
  } finally {
    child.kill("SIGTERM");
  }
  console.log(`\n${passes} pasaron, ${failures} fallaron`);
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
