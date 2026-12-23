/* Pruebas: reactivación de trivia a las 24h en prueba gratuita +
 * insignias de mensajes (DM/comunidad). Órdenes de Georges, 23 dic 2026.
 *
 * Uso:  node test-trivia-notificaciones.js
 * No toca producción: BD temporal + servidor real como subproceso.
 *
 * Casos:
 *  A. En prueba (día 1, saldo 0): corazones agotados hace 23h → siguen
 *     en 0, trialRenewal=true y renewsAt ≈ dentro de 1h; recharge → 402
 *     sin needPack. Agotados hace 25h → vuelven gratis a 30.
 *  B. Fuera de prueba (registro hace 30 días, saldo 0): agotados hace
 *     25h y hace 49h → siguen en 0 (la de 48h exige saldo >= 30).
 *  C. Con plan (subscribed=1) dentro de los 7 días: no hay reactivación
 *     de prueba a las 24h.
 *  D. Insignias: primera lectura comunidad=0 (historial no cuenta);
 *     DM + mensaje de comunidad nuevos → dm=1, community=1; leer el DM
 *     baja dm a 0; POST community/read baja community a 0.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const API_DIR = __dirname;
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

function startApi({ port, dbPath }) {
  const env = {
    ...process.env,
    PORT: String(port),
    DB_PATH: dbPath,
    JWT_SECRET: "test-secret-trivia-notif",
    TURSO_DATABASE_URL: "",
    TURSO_AUTH_TOKEN: "",
    RESEND_API_KEY: "",
  };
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

function dbExec(dbPath, sql, ...args) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(dbPath);
  try {
    const stmt = db.prepare(sql);
    return sql.trim().toUpperCase().startsWith("SELECT") ? stmt.all(...args) : stmt.run(...args);
  } finally { db.close(); }
}

function stampHoursAgo(h) {
  return new Date(Date.now() - h * 3600000).toISOString().slice(0, 19).replace("T", " ");
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trivia-notif-"));
  const dbPath = path.join(tmp, "test.db");
  { const { DatabaseSync } = require("node:sqlite"); new DatabaseSync(dbPath).close(); }
  await new Promise((resolve, reject) => {
    const child = spawn("node", ["-e",
      "process.env.DB_PATH=process.argv[1]; require('./db.js').ready.then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})",
      dbPath], { cwd: API_DIR, stdio: "inherit" });
    child.on("exit", (c) => (c === 0 ? resolve() : reject(new Error("migración falló"))));
  });

  const bcrypt = require("bcryptjs");
  const seed = (name, email, createdAt, subscribed) =>
    dbExec(dbPath,
      `INSERT INTO users (name, email, password_hash, program_start, subscribed,
        email_verified, created_at, gender, country, credits)
       VALUES (?, ?, ?, datetime('now'), ?, 1, ?, 'F', 'Bolivia', 0)`,
      name, email, bcrypt.hashSync("Prueba123!", 10), subscribed, createdAt);
  seed("En Prueba", "prueba@test.com", stampHoursAgo(24 * 3), 0);
  seed("Viejo", "viejo@test.com", stampHoursAgo(24 * 30), 0);
  seed("Con Plan", "plan@test.com", stampHoursAgo(24 * 3), 1);
  seed("Remitente", "remitente@test.com", stampHoursAgo(2), 0);
  const idOf = (email) => dbExec(dbPath, "SELECT id FROM users WHERE email = ?", email)[0].id;

  const PORT = 3193;
  const server = startApi({ port: PORT, dbPath });
  try {
    await waitHealth(PORT);
    const login = async (email) => {
      const r = await api(PORT, "POST", "/api/auth/login", null, { email, password: "Prueba123!" });
      if (r.status !== 200 || !r.json.token) throw new Error("login falló " + email + ": " + JSON.stringify(r.json));
      return r.json.token;
    };
    const tokPrueba = await login("prueba@test.com");
    const tokViejo = await login("viejo@test.com");
    const tokPlan = await login("plan@test.com");
    const idPrueba = idOf("prueba@test.com");
    const idViejo = idOf("viejo@test.com");
    const idPlan = idOf("plan@test.com");
    const idRemitente = idOf("remitente@test.com");

    const deplete = (userId, hoursAgo) =>
      dbExec(dbPath,
        "UPDATE trivia_hearts SET hearts = 0, depleted_at = ? WHERE user_id = ?",
        stampHoursAgo(hoursAgo), userId);

    console.log("A. En prueba: 23h no reactiva, 25h reactiva gratis sin saldo");
    let t = await api(PORT, "GET", "/api/trivia/today", tokPrueba);
    ok(t.json.rvLeftToday === 30 && t.json.inTrial === true, "prueba: empieza con 30 e inTrial", JSON.stringify(t.json).slice(0, 160));
    deplete(idPrueba, 23);
    t = await api(PORT, "GET", "/api/trivia/today", tokPrueba);
    ok(t.json.rvLeftToday === 0, "prueba 23h: sigue en 0 (no antes de las 24h)");
    ok(t.json.trialRenewal === true, "prueba 23h: trialRenewal=true");
    const renewMs = new Date(t.json.renewsAt).getTime() - Date.now();
    ok(renewMs > 0 && renewMs <= 3600000 + 60000, "prueba 23h: renewsAt dentro de ~1h", "ms=" + renewMs);
    const rec = await api(PORT, "POST", "/api/trivia/recharge", tokPrueba, {});
    ok(rec.status === 402 && rec.json.needPack === false && rec.json.trialRenewal === true,
      "prueba 23h: recharge 402 sin pedir compra", JSON.stringify(rec.json));
    deplete(idPrueba, 25);
    t = await api(PORT, "GET", "/api/trivia/today", tokPrueba);
    ok(t.json.rvLeftToday === 30, "prueba 25h: corazones de vuelta gratis (30) con saldo 0", JSON.stringify(t.json).slice(0, 160));
    ok(t.json.rvBalance === 0, "prueba 25h: no se descontó RV");

    console.log("B. Fuera de prueba: ni 25h ni 49h sin saldo");
    t = await api(PORT, "GET", "/api/trivia/today", tokViejo);
    ok(t.json.inTrial === false, "viejo: inTrial=false");
    deplete(idViejo, 25);
    t = await api(PORT, "GET", "/api/trivia/today", tokViejo);
    ok(t.json.rvLeftToday === 0 && t.json.trialRenewal === false, "viejo 25h: sigue en 0, sin reactivación de prueba");
    deplete(idViejo, 49);
    t = await api(PORT, "GET", "/api/trivia/today", tokViejo);
    ok(t.json.rvLeftToday === 0, "viejo 49h saldo 0: la de 48h sigue exigiendo saldo >= 30");

    console.log("C. Con plan: sin reactivación de prueba");
    t = await api(PORT, "GET", "/api/trivia/today", tokPlan);
    ok(t.json.inTrial === false, "con plan: inTrial=false");
    deplete(idPlan, 25);
    t = await api(PORT, "GET", "/api/trivia/today", tokPlan);
    ok(t.json.rvLeftToday === 0 && t.json.trialRenewal === false, "con plan 25h: sigue en 0 (reglas normales)");

    console.log("D. Insignias DM + comunidad");
    let b = await api(PORT, "GET", "/api/notifications/badges", tokPrueba);
    ok(b.status === 200 && b.json.dm === 0 && b.json.community === 0,
      "badges inicial: 0/0 (historial no cuenta)", JSON.stringify(b.json));
    dbExec(dbPath,
      `INSERT INTO private_messages (from_user_id, to_user_id, text, expires_at)
       VALUES (?, ?, 'Hola 💛', datetime('now', '+48 hours'))`, idRemitente, idPrueba);
    dbExec(dbPath,
      `INSERT INTO community_comments (user_id, text, expires_at)
       VALUES (?, 'Hola comunidad', datetime('now', '+28 hours'))`, idRemitente);
    b = await api(PORT, "GET", "/api/notifications/badges", tokPrueba);
    ok(b.json.dm === 1 && b.json.community === 1 && b.json.total === 2,
      "badges tras DM+comunidad: 1/1 total 2", JSON.stringify(b.json));
    const dm = await api(PORT, "GET", "/api/dm/" + idRemitente, tokPrueba);
    ok(dm.status === 200, "leer DM 200");
    b = await api(PORT, "GET", "/api/notifications/badges", tokPrueba);
    ok(b.json.dm === 0 && b.json.community === 1, "tras leer DM: dm=0, community=1", JSON.stringify(b.json));
    const rd = await api(PORT, "POST", "/api/notifications/community/read", tokPrueba, {});
    ok(rd.status === 200, "community/read 200");
    b = await api(PORT, "GET", "/api/notifications/badges", tokPrueba);
    ok(b.json.community === 0 && b.json.total === 0, "tras community/read: todo 0", JSON.stringify(b.json));
    const pt = await api(PORT, "POST", "/api/notifications/push-token", tokPrueba,
      { token: "ExponentPushToken[prueba]", platform: "android" });
    ok(pt.status === 200, "push-token se registra (preparado para Firebase)");
    const ptBad = await api(PORT, "POST", "/api/notifications/push-token", tokPrueba,
      { token: "", platform: "android" });
    ok(ptBad.status === 400, "push-token vacío → 400");
  } finally {
    server.kill();
  }
  console.log(`\n${passes} PASS, ${failures} FAIL`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
