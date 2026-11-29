/* Pruebas de Google Play Billing (api/routes/play-billing.js).
 *
 * Uso:  node test-play-billing.js
 * No toca la base de producción: usa DBs temporales y un servidor FALSO
 * de Google (OAuth + Android Publisher) en localhost. El servidor real
 * se levanta como subproceso con DB_PATH temporal.
 *
 * Casos: catálogo, 401/400/403/503, RV válido/cancelado/inexistente,
 * idempotencia (mismo token dos veces = un solo abono), suscripción
 * mensual/anual + bono de bienvenida, renovación (nuevo vencimiento +
 * bono por periodo), vencimiento (retira el plan), propiedad (un token
 * de otro usuario da 403) y formato de plan_expires_at.
 */
"use strict";

const http = require("http");
const crypto = require("crypto");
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
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- 1. Cuenta de servicio falsa (clave RSA real) ---------- */
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const FAKE_SA = JSON.stringify({
  client_email: "test@reaviva-test.iam.gserviceaccount.com",
  private_key: privateKey,
});

/* ---------- 2. Servidor falso de Google ---------- */
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const calls = {};
function stubServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const url = new URL(req.url, "http://x");
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        const send = (code, obj) => {
          res.writeHead(code, { "Content-Type": "application/json" });
          res.end(JSON.stringify(obj));
        };
        // OAuth: verificar la firma del JWT de la cuenta de servicio.
        if (req.method === "POST" && url.pathname === "/oauth2/token") {
          const params = new URLSearchParams(body);
          const assertion = params.get("assertion") || "";
          const parts = assertion.split(".");
          let valid = false;
          try {
            const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString());
            valid =
              parts.length === 3 &&
              payload.iss === "test@reaviva-test.iam.gserviceaccount.com" &&
              String(payload.scope || "").includes("androidpublisher") &&
              crypto.verify("RSA-SHA256", Buffer.from(parts[0] + "." + parts[1]), publicKey,
                Buffer.from(parts[2], "base64url"));
          } catch { valid = false; }
          if (!valid) return send(400, { error: "invalid_grant" });
          return send(200, { access_token: "fake-token", expires_in: 3600, token_type: "Bearer" });
        }
        // Android Publisher: exige el token falso.
        if (req.headers.authorization !== "Bearer fake-token")
          return send(401, { error: { message: "unauthenticated" } });

        const subM = url.pathname.match(
          /^\/androidpublisher\/v3\/applications\/([^/]+)\/purchases\/subscriptionsv2\/tokens\/([^/]+)$/);
        if (req.method === "GET" && subM) {
          const token = decodeURIComponent(subM[2]);
          calls[token] = (calls[token] || 0) + 1;
          if (token === "sub-monthly-ok") {
            return send(200, {
              subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
              acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
              lineItems: [{ productId: "reaviva_monthly", expiryTime: iso(now + 30 * 864e5) }],
            });
          }
          if (token === "sub-renew") {
            // 1ª llamada: vence en 30 días; siguientes: renovado a 60 días.
            const exp = calls[token] === 1 ? now + 30 * 864e5 : now + 60 * 864e5;
            return send(200, {
              subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
              acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
              lineItems: [{ productId: "reaviva_monthly", expiryTime: iso(exp) }],
            });
          }
          if (token === "sub-annual-ok") {
            return send(200, {
              subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
              acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
              lineItems: [{ productId: "reaviva_annual", expiryTime: iso(now + 365 * 864e5) }],
            });
          }
          if (token === "sub-then-expires") {
            if (calls[token] === 1) {
              return send(200, {
                subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
                acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
                lineItems: [{ productId: "reaviva_monthly", expiryTime: iso(now + 30 * 864e5) }],
              });
            }
            return send(200, {
              subscriptionState: "SUBSCRIPTION_STATE_EXPIRED",
              acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
              lineItems: [{ productId: "reaviva_monthly", expiryTime: iso(now - 864e5) }],
            });
          }
          if (token === "sub-expired") {
            return send(200, {
              subscriptionState: "SUBSCRIPTION_STATE_EXPIRED",
              acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
              lineItems: [{ productId: "reaviva_monthly", expiryTime: iso(now - 864e5) }],
            });
          }
          if (token === "sub-wrong-product") {
            return send(200, {
              subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
              acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
              lineItems: [{ productId: "reaviva_annual", expiryTime: iso(now + 365 * 864e5) }],
            });
          }
          return send(404, { error: { message: "not found" } });
        }

        const prodM = url.pathname.match(
          /^\/androidpublisher\/v3\/applications\/([^/]+)\/purchases\/products\/([^/]+)\/tokens\/([^/]+)$/);
        if (req.method === "GET" && prodM) {
          const token = decodeURIComponent(prodM[3]);
          if (token === "rv-ok-1")
            return send(200, { purchaseTimeMillis: String(now), purchaseState: 0, consumptionState: 0 });
          if (token === "rv-canceled")
            return send(200, { purchaseTimeMillis: String(now), purchaseState: 1, consumptionState: 0 });
          return send(404, { error: { message: "not found" } });
        }
        return send(404, { error: { message: "ruta no simulada: " + url.pathname } });
      });
    });
    srv.listen(0, "127.0.0.1", () => resolve(srv));
  });
}

/* ---------- 3. Ayudas de servidor real + HTTP ---------- */
function waitHealth(port, timeoutMs = 20000) {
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

function startApi({ port, dbPath, withServiceAccount, stubPort }) {
  const env = {
    ...process.env,
    PORT: String(port),
    DB_PATH: dbPath,
    JWT_SECRET: "test-secret-play-billing",
    TURSO_DATABASE_URL: "",
    TURSO_AUTH_TOKEN: "",
    RESEND_API_KEY: "",
    GOOGLE_PLAY_PACKAGE_NAME: "com.reaviva.app",
    GOOGLE_PLAY_API_BASE: `http://127.0.0.1:${stubPort}`,
    GOOGLE_OAUTH_TOKEN_URL: `http://127.0.0.1:${stubPort}/oauth2/token`,
  };
  if (withServiceAccount) env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = FAKE_SA;
  else delete env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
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

/* Crea usuarios directamente en la DB temporal (sin pasar por signup/correo). */
async function seedUsers(dbPath, users) {
  const { DatabaseSync } = require("node:sqlite");
  const bcrypt = require("bcryptjs");
  const db = new DatabaseSync(dbPath);
  for (const u of users) {
    db.prepare(
      `INSERT INTO users (name, email, password_hash, program_start, subscribed,
        email_verified, created_at, gender, country)
       VALUES (?, ?, ?, datetime('now'), 0, 1, datetime('now'), 'F', 'Bolivia')`
    ).run(u.name, u.email, bcrypt.hashSync(u.password, 10));
  }
  db.close();
}

function dbQuery(dbPath, sql, ...args) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const stmt = db.prepare(sql);
    return sql.trim().toUpperCase().startsWith("SELECT") ? stmt.all(...args) : stmt.run(...args);
  } finally {
    db.close();
  }
}

async function main() {
  const stub = await stubServer();
  const stubPort = stub.address().port;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "play-billing-"));
  const dbPath = path.join(tmp, "test.db");
  const dbPath2 = path.join(tmp, "test2.db");

  // Crear el archivo de la DB temporal (vacío); las migraciones las
  // ejecuta el subproceso de abajo con DB_PATH temporal.
  {
    const { DatabaseSync } = require("node:sqlite");
    new DatabaseSync(dbPath).close();
  }
  // Ejecutar migraciones contra la DB temporal antes de sembrar.
  await new Promise((resolve, reject) => {
    const child = spawn("node", ["-e",
      "process.env.DB_PATH=process.argv[1]; require('./db.js').ready.then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})",
      dbPath], { cwd: API_DIR, stdio: "inherit" });
    child.on("exit", (c) => (c === 0 ? resolve() : reject(new Error("migración falló"))));
  });
  await seedUsers(dbPath, [
    { name: "Ana Prueba", email: "ana@test.com", password: "Prueba123!" },
    { name: "Luis Prueba", email: "luis@test.com", password: "Prueba123!" },
  ]);

  const PORT = 3191;
  const apiServer = startApi({ port: PORT, dbPath, withServiceAccount: true, stubPort });
  try {
    await waitHealth(PORT);

    const loginAna = await api(PORT, "POST", "/api/auth/login", null, { email: "ana@test.com", password: "Prueba123!" });
    ok(loginAna.status === 200 && loginAna.json.token, "login Ana", JSON.stringify(loginAna.json).slice(0, 120));
    const tokenAna = loginAna.json.token;
    const loginLuis = await api(PORT, "POST", "/api/auth/login", null, { email: "luis@test.com", password: "Prueba123!" });
    ok(loginLuis.status === 200 && loginLuis.json.token, "login Luis");
    const tokenLuis = loginLuis.json.token;

    console.log("— Catálogo y auth —");
    const prods = await api(PORT, "GET", "/api/billing/play/products");
    ok(prods.status === 200 && prods.json.configured === true, "GET products configured=true");
    ok(prods.json.products?.length === 5, "GET products trae 5 productos", JSON.stringify(prods.json.products?.map((p) => p.id)));
    ok(prods.json.products?.find((p) => p.id === "reaviva_monthly")?.price === "4.99", "mensual $4.99 en catálogo");
    ok(prods.json.products?.find((p) => p.id === "reaviva_annual")?.price === "39.99", "anual $39.99 en catálogo");

    const noAuth = await api(PORT, "POST", "/api/billing/play/verify", null, { productId: "rv_120", purchaseToken: "rv-ok-1" });
    ok(noAuth.status === 401, "verify sin token → 401");
    const badProd = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "no_existe", purchaseToken: "x" });
    ok(badProd.status === 400, "verify producto inválido → 400");
    const noToken = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "rv_120" });
    ok(noToken.status === 400, "verify sin purchaseToken → 400");

    console.log("— Paquetes RV —");
    const rv1 = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "rv_120", purchaseToken: "rv-ok-1" });
    ok(rv1.status === 200 && rv1.json.granted === "rv" && rv1.json.rvAgregados === 120 && rv1.json.rv === 120,
      "RV 120 acreditado", JSON.stringify(rv1.json));
    const rv2 = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "rv_120", purchaseToken: "rv-ok-1" });
    ok(rv2.status === 200 && rv2.json.yaAcreditado === true && rv2.json.rv === 120,
      "RV mismo token 2ª vez → yaAcreditado, saldo sigue 120", JSON.stringify(rv2.json));
    const rvRows = dbQuery(dbPath, "SELECT COUNT(*) AS n FROM play_purchases WHERE purchase_token = ?", "rv-ok-1");
    ok(rvRows[0].n === 1, "play_purchases tiene 1 sola fila para rv-ok-1");
    const rvHist = dbQuery(dbPath, "SELECT COUNT(*) AS n FROM credit_purchases WHERE paypal_order_id = ?", "PLAY-RV-rv-ok-1");
    ok(rvHist[0].n === 1, "credit_purchases tiene 1 fila PLAY-RV-rv-ok-1 (visible en historial)");

    const rvCancel = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "rv_120", purchaseToken: "rv-canceled" });
    ok(rvCancel.status === 400, "RV cancelado → 400");
    const rvNf = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "rv_300", purchaseToken: "rv-notfound" });
    ok(rvNf.status === 400, "RV token inexistente → 400");
    const balAna = await api(PORT, "GET", "/api/rv/balance", tokenAna);
    ok(balAna.json.rv === 120, "saldo Ana sigue 120 tras errores", JSON.stringify(balAna.json));

    console.log("— Propiedad (otro usuario no puede reclamar) —");
    const steal = await api(PORT, "POST", "/api/billing/play/verify", tokenLuis, { productId: "rv_120", purchaseToken: "rv-ok-1" });
    ok(steal.status === 403, "Luis reclama el token de Ana → 403");

    console.log("— Suscripción mensual —");
    const sub1 = await api(PORT, "POST", "/api/billing/play/verify", tokenLuis, { productId: "reaviva_monthly", purchaseToken: "sub-monthly-ok" });
    ok(sub1.status === 200 && sub1.json.granted === "plan" && sub1.json.planType === "monthly" && sub1.json.rvBonus === 50,
      "mensual otorgado + bono 50", JSON.stringify(sub1.json));
    const meLuis = await api(PORT, "GET", "/api/auth/me", tokenLuis);
    ok(meLuis.json.user.subscribed === true && meLuis.json.user.planType === "monthly",
      "me: Luis suscrito mensual", JSON.stringify(meLuis.json.user.planType));
    const rowLuis = dbQuery(dbPath, "SELECT plan_type, plan_expires_at, play_subscription_token FROM users WHERE email = ?", "luis@test.com")[0];
    ok(rowLuis.plan_type === "monthly" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(rowLuis.plan_expires_at || ""),
      "plan_expires_at en formato 'YYYY-MM-DD HH:MM:SS'", rowLuis.plan_expires_at);
    ok(rowLuis.play_subscription_token === "sub-monthly-ok", "play_subscription_token guardado");
    const sub2 = await api(PORT, "POST", "/api/billing/play/verify", tokenLuis, { productId: "reaviva_monthly", purchaseToken: "sub-monthly-ok" });
    ok(sub2.status === 200 && sub2.json.yaAcreditado === true, "mensual 2ª vez → yaAcreditado");
    const balLuis = await api(PORT, "GET", "/api/rv/balance", tokenLuis);
    ok(balLuis.json.rv === 50, "bono mensual NO duplicado (saldo 50)", JSON.stringify(balLuis.json));
    const stealSub = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "reaviva_monthly", purchaseToken: "sub-monthly-ok" });
    ok(stealSub.status === 403, "Ana reclama la suscripción de Luis → 403");

    console.log("— Renovación —");
    const ren1 = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "reaviva_monthly", purchaseToken: "sub-renew" });
    ok(ren1.status === 200 && ren1.json.granted === "plan", "renovación 1ª verificación otorga plan");
    const exp1 = dbQuery(dbPath, "SELECT plan_expires_at FROM users WHERE email = ?", "ana@test.com")[0].plan_expires_at;
    const ren2 = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "reaviva_monthly", purchaseToken: "sub-renew" });
    const exp2 = dbQuery(dbPath, "SELECT plan_expires_at FROM users WHERE email = ?", "ana@test.com")[0].plan_expires_at;
    ok(ren2.status === 200 && exp2 > exp1, "renovación extiende plan_expires_at", `${exp1} → ${exp2}`);
    const balAna2 = await api(PORT, "GET", "/api/rv/balance", tokenAna);
    ok(balAna2.json.rv === 220, "bono por periodo: Ana 120 RV + 50 + 50 = 220", JSON.stringify(balAna2.json));
    const ren3 = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "reaviva_monthly", purchaseToken: "sub-renew" });
    ok(ren3.status === 200 && ren3.json.yaAcreditado === true, "3ª verificación mismo periodo → yaAcreditado");
    const balAna3 = await api(PORT, "GET", "/api/rv/balance", tokenAna);
    ok(balAna3.json.rv === 220, "sin bono duplicado en el mismo periodo", JSON.stringify(balAna3.json));

    console.log("— Suscripción anual y errores —");
    const ann = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "reaviva_annual", purchaseToken: "sub-annual-ok" });
    ok(ann.status === 200 && ann.json.planType === "annual", "anual otorgado", JSON.stringify(ann.json));
    const meAna = await api(PORT, "GET", "/api/auth/me", tokenAna);
    ok(meAna.json.user.planType === "annual", "me: Ana ahora anual (el plan más alto manda)");
    const wrong = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "reaviva_monthly", purchaseToken: "sub-wrong-product" });
    ok(wrong.status === 400, "token de otro producto → 400");
    const notFound = await api(PORT, "POST", "/api/billing/play/verify", tokenAna, { productId: "reaviva_monthly", purchaseToken: "sub-notfound" });
    ok(notFound.status === 400, "token inexistente → 400");

    console.log("— Vencimiento retira el plan —");
    const expSub1 = await api(PORT, "POST", "/api/billing/play/verify", tokenLuis, { productId: "reaviva_monthly", purchaseToken: "sub-then-expires" });
    ok(expSub1.status === 200 && expSub1.json.granted === "plan", "sub-then-expires 1ª vez otorga plan");
    const expSub2 = await api(PORT, "POST", "/api/billing/play/verify", tokenLuis, { productId: "reaviva_monthly", purchaseToken: "sub-then-expires" });
    ok(expSub2.status === 400, "sub-then-expires 2ª vez (vencida) → 400");
    const meLuis2 = await api(PORT, "GET", "/api/auth/me", tokenLuis);
    ok(meLuis2.json.user.subscribed === false && meLuis2.json.user.planType === "free",
      "plan retirado tras vencer (sin PayPal activo)", JSON.stringify(meLuis2.json.user.planType));
    const balLuis2 = await api(PORT, "GET", "/api/rv/balance", tokenLuis);
    ok(balLuis2.json.rv === 100, "el RV se conserva tras vencer (50 + 50)", JSON.stringify(balLuis2.json));
  } finally {
    apiServer.kill("SIGTERM");
  }

  console.log("— Sin cuenta de servicio → 503 —");
  const PORT2 = 3192;
  const apiServer2 = startApi({ port: PORT2, dbPath: dbPath2, withServiceAccount: false, stubPort });
  try {
    await waitHealth(PORT2);
    const prods2 = await api(PORT2, "GET", "/api/billing/play/products");
    ok(prods2.status === 200 && prods2.json.configured === false, "GET products configured=false sin SA");
    const v503 = await api(PORT2, "POST", "/api/billing/play/verify", "cualquier-token", { productId: "rv_120", purchaseToken: "rv-ok-1" });
    ok(v503.status === 401, "sin SA y sin sesión → 401 antes que 503 (requireAuth manda)");
    // Con sesión válida en el servidor 2 (misma DB? no: dbPath2 vacía — crear usuario).
    const { DatabaseSync } = require("node:sqlite");
    const bcrypt = require("bcryptjs");
    const db2 = new DatabaseSync(dbPath2);
    db2.prepare("INSERT INTO users (name, email, password_hash, email_verified, created_at) VALUES (?,?,?,1,datetime('now'))")
      .run("Test", "t@test.com", bcrypt.hashSync("Prueba123!", 10));
    db2.close();
    const login2 = await api(PORT2, "POST", "/api/auth/login", null, { email: "t@test.com", password: "Prueba123!" });
    const v503b = await api(PORT2, "POST", "/api/billing/play/verify", login2.json.token, { productId: "rv_120", purchaseToken: "rv-ok-1" });
    ok(v503b.status === 503, "sin SA y con sesión → 503", JSON.stringify(v503b.json));
  } finally {
    apiServer2.kill("SIGTERM");
  }

  stub.close();
  console.log(`\n${passes} pasaron, ${failures} fallaron.`);
  if (failures > 0) process.exit(1);
  fs.rmSync(tmp, { recursive: true, force: true });
}

main().catch((e) => {
  console.error("ERROR en pruebas:", e);
  process.exit(1);
});
