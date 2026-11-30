/* Pruebas de GET /api/admin/play-stats (conteo de pagos de Google Play).
 *
 * Uso:  node test-play-stats.js
 * No toca la base de producción: usa DB temporal y levanta el servidor
 * real como subproceso con DB_PATH temporal.
 *
 * Casos: 401 sin token; totalPagos cuenta solo status 'granted'
 * (una suscripción activa + un pack RV = 2; una suscripción expirada,
 * como la compra de prueba de zoe cancelada por Google, NO cuenta);
 * porProducto agrupa; ultimoPago es el más reciente.
 */
"use strict";

const http = require("http");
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

function startApi({ port, dbPath }) {
  const env = {
    ...process.env,
    PORT: String(port),
    DB_PATH: dbPath,
    JWT_SECRET: "test-secret-play-stats",
    ADMIN_CODE: "test-admin-123",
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

function seed(dbPath) {
  const { DatabaseSync } = require("node:sqlite");
  const bcrypt = require("bcryptjs");
  const db = new DatabaseSync(dbPath);
  db.prepare(
    `INSERT INTO users (name, email, password_hash, program_start, subscribed,
      email_verified, created_at, gender, country)
     VALUES (?, ?, ?, datetime('now'), 0, 1, datetime('now'), 'F', 'Bolivia')`
  ).run("Test Play", "testplay@test.com", bcrypt.hashSync("Test123!", 10));
  const uid = db.prepare("SELECT id FROM users WHERE email = ?").get("testplay@test.com").id;
  const ins = db.prepare(
    `INSERT INTO play_purchases
       (user_id, product_id, purchase_token, kind, status, amount_usd, rv_credits, expiry_ms, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  // Suscripción mensual activa.
  ins.run(uid, "reaviva_monthly", "tok-sub-1", "subscription", "granted", "4.99", 0, Date.now() + 86400000 * 30, "2026-11-29 10:00:00", "2026-11-29 10:00:00");
  // Pack RV (más reciente).
  ins.run(uid, "rv_120", "tok-rv-1", "rv", "granted", "12", 120, null, "2026-11-30 08:00:00", "2026-11-30 08:00:00");
  // Compra de prueba cancelada por Google (como la de zoe): NO cuenta.
  ins.run(uid, "reaviva_monthly", "tok-test-zoe", "subscription", "expired", "4.49", 0, Date.now() - 1000, "2026-11-29 21:17:00", "2026-11-29 21:56:00");
  db.close();
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "play-stats-"));
  const dbPath = path.join(tmp, "test.db");
  const port = 18791;
  const child = startApi({ port, dbPath });
  try {
    await waitFor(port);
    seed(dbPath);

    // 1) Sin token → 401.
    const noAuth = await api(port, "GET", "/api/admin/play-stats");
    ok(noAuth.status === 401, "play-stats sin token da 401", `status=${noAuth.status}`);

    // 2) Login admin.
    const login = await api(port, "POST", "/api/auth/admin-login", null, { code: "test-admin-123" });
    ok(login.status === 200 && login.json && login.json.token, "admin-login con el código", `status=${login.status}`);
    const token = login.json.token;

    // 3) Conteo: solo 'granted' (2), la expirada no cuenta.
    const stats = await api(port, "GET", "/api/admin/play-stats", token);
    ok(stats.status === 200, "play-stats con admin da 200", `status=${stats.status}`);
    ok(stats.json && stats.json.totalPagos === 2, "totalPagos = 2 (granted)", JSON.stringify(stats.json));
    const byId = {};
    for (const p of (stats.json.porProducto || [])) byId[p.product_id] = p.n;
    ok(byId.reaviva_monthly === 1 && byId.rv_120 === 1, "porProducto agrupa mensual + rv", JSON.stringify(byId));
    ok(stats.json.ultimoPago && stats.json.ultimoPago.product_id === "rv_120",
      "ultimoPago es el pack RV (más reciente)", JSON.stringify(stats.json.ultimoPago));
  } finally {
    child.kill("SIGTERM");
  }
  console.log(`\n${passes} pasaron, ${failures} fallaron`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
