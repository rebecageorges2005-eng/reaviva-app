/* Pruebas de reportes de admin + correo masivo (30 nov 2026).
 *
 * Uso:  node test-admin-reports.js
 * No toca la base de producción: usa DB temporal y levanta el servidor
 * real como subproceso con DB_PATH temporal (patrón de test-play-stats.js).
 *
 * Cubre:
 *   1) 401/403 sin token y con token no-admin en las rutas nuevas.
 *   2) Plataformas: conteos Android/iOS/web/sin datos + "Sin datos".
 *   3) Actividad JSON (mes y semana) con totales reales por tabla.
 *   4) PDFs: activity.pdf, user.pdf, conversation.pdf (bytes > 0,
 *      content-type PDF) + builder directo con compress:false para
 *      verificar pie "ING Georges Myson Jean Baptiste" y logo pequeño.
 *   5) Reporte individual y de conversación por fecha (2026-11-30 y 29).
 *   6) Plantillas: 23 (8 generales + 4 MX + 4 CO + 3 VE + 4 AR),
 *      edición solo admin, upcoming y cálculo de fechas (fijas y móviles).
 *   7) Correo masivo: preview (todos / país sin tildes / elegidos /
 *      con plantilla), NO envío sin confirmed, envío con confirmed
 *      (sin RESEND_API_KEY no sale nada: sent=0, failed=N, log escrito),
 *      log de envíos, y envío con el mailer MOCKEADO en una segunda app
 *      en el mismo proceso (sent=2, destinatarios exactos).
 *   8) Plataforma en signup/login + last_login_at en login.
 *   9) Tamaño de la base: GET /api/admin/db-size (bytes > 0, mb y %
 *      coherentes, límite 5 GB; 401 sin token, 403 no-admin).
 *
 * NINGÚN correo real sale en estas pruebas: el servidor corre sin
 * RESEND_API_KEY (el mailer devuelve {sent:false} sin llamar a la red)
 * y la app en proceso usa un stub.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const API_DIR = __dirname;
const JWT_SECRET = "test-secret-admin-reports";
const ADMIN_CODE = "test-admin-123";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "admin-reports-"));
const dbPath = path.join(tmp, "test.db");
const PORT = 18792;
const PORT2 = 18793;

/* Env del proceso de test ANTES de requerir módulos de la API
 * (db.js lee DB_PATH al requerir; el servidor hijo recibe su propio env). */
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

async function apiRaw(port, method, pathName, token) {
  const r = await fetch(`http://127.0.0.1:${port}${pathName}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const buf = Buffer.from(await r.arrayBuffer());
  return { status: r.status, contentType: r.headers.get("content-type") || "", buf };
}

/* Extrae el texto de un PDF sin comprimir: pdfkit escribe el texto
 * como cadenas hex en arrays TJ. */
function pdfText(buf) {
  const s = buf.toString("latin1");
  let out = "";
  const re = /<([0-9a-fA-F]+)>/g;
  let m;
  while ((m = re.exec(s))) {
    try { out += Buffer.from(m[1], "hex").toString("latin1"); } catch (e) { /* ignora */ }
  }
  return out;
}

/* PNG de prueba determinista (32x32, patrón que no comprime a casi nada):
 * data URL válida para sembrar DMs y mensajes de comunidad con foto. */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function testPngDataUrl(w, h) {
  const zlib = require("zlib");
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * (1 + w * 3) + 1 + x * 3;
    raw[o] = (x * 7 + y * 3) % 256; raw[o + 1] = (x * 3 + y * 11) % 256; raw[o + 2] = 200;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  return "data:image/png;base64," + png.toString("base64");
}
const TEST_PHOTO = testPngDataUrl(32, 32);
const TEST_PHOTO_BIG = "data:image/png;base64," + "A".repeat(5000); // 5022 caracteres, fecha de hoy (crecimiento)

function seed() {
  const { DatabaseSync } = require("node:sqlite");
  const bcrypt = require("bcryptjs");
  const db = new DatabaseSync(dbPath);
  const hash = bcrypt.hashSync("Test123!", 10);
  const insUser = db.prepare(
    `INSERT INTO users (name, email, password_hash, program_start, subscribed,
       email_verified, created_at, gender, country, platform, last_login_at, plan_type, banned)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
  );
  insUser.run("Ana México", "ana@test.com", hash, "2026-11-20", 1, "2026-11-20 10:00:00", "F", "México", "android", "2026-11-30 15:00:00", "monthly", 0);
  insUser.run("Bruno Colombia", "bruno@test.com", hash, "2026-11-25", 0, "2026-11-25 09:00:00", "M", "Colombia", "ios", "2026-11-29 18:30:00", null, 0);
  insUser.run("Carla Sin Datos", "carla@test.com", hash, "2026-11-30", 0, "2026-11-30 08:00:00", "F", "México", null, null, null, 0);
  insUser.run("Diego Baneado", "diego@test.com", hash, "2026-11-28", 0, "2026-11-28 08:00:00", "M", "México", "web", "2026-11-28 09:00:00", null, 1);
  const uid = (email) => db.prepare("SELECT id FROM users WHERE email = ?").get(email).id;
  const u1 = uid("ana@test.com");
  const u2 = uid("bruno@test.com");

  db.prepare(
    `INSERT INTO paypal_subscriptions (email, subscription_id, plan, status, next_billing_date, updated_at)
     VALUES (?, 'I-TEST1', 'monthly', 'ACTIVE', '2026-12-29', '2026-11-29 10:30:00')`
  ).run("ana@test.com");
  db.prepare("INSERT INTO progress (user_id, day, done_at) VALUES (?, 1, '2026-11-29 10:00:00')").run(u1);
  db.prepare(
    `INSERT INTO credit_purchases (user_id, pack_credits, amount_usd, paypal_order_id, status, created_at)
     VALUES (?, 120, '12', 'TEST-ORDER-1', 'completed', '2026-11-29 11:00:00')`
  ).run(u1);
  db.prepare("INSERT INTO credit_spending (user_id, credits_used, reason, created_at) VALUES (?, -50, 'Bono plan mensual', '2026-11-29 11:05:00')").run(u1);
  db.prepare("INSERT INTO credit_spending (user_id, credits_used, reason, created_at) VALUES (?, 10, 'Mención en video', '2026-11-30 09:00:00')").run(u1);
  db.prepare("INSERT INTO community_comments (user_id, text, created_at) VALUES (?, 'Hola a todos, ¡qué bueno estar aquí!', '2026-11-30 09:30:00')").run(u1);
  db.prepare("INSERT INTO community_comments (user_id, text, created_at) VALUES (?, 'Gracias por el apoyo', '2026-11-30 09:45:00')").run(u2);
  db.prepare(
    `INSERT INTO community_comments (user_id, text, msg_type, photo_data, created_at) VALUES (?, '', 'photo', ?, '2026-11-30 10:30:00')`
  ).run(u1, TEST_PHOTO);
  db.prepare(
    `INSERT INTO private_messages (from_user_id, to_user_id, text, created_at, expires_at)
     VALUES (?, ?, 'Hola Bruno, ¿cómo vas?', '2026-11-30 10:00:00', '2026-12-02 10:00:00')`
  ).run(u1, u2);
  db.prepare(
    `INSERT INTO private_messages (from_user_id, to_user_id, text, created_at, expires_at)
     VALUES (?, ?, 'Hola Ana, muy bien', '2026-11-30 10:05:00', '2026-12-02 10:05:00')`
  ).run(u2, u1);
  db.prepare(
    `INSERT INTO private_messages (from_user_id, to_user_id, text, msg_type, file_data, created_at, expires_at)
     VALUES (?, ?, '', 'photo', ?, '2026-11-30 10:15:00', '2026-12-02 10:15:00')`
  ).run(u1, u2, TEST_PHOTO);
  // Foto de álbum con fecha de HOY (para el crecimiento del detalle).
  const albumId = db.prepare("INSERT INTO albums (user_id, title) VALUES (?, 'Álbum prueba')").run(u1).lastInsertRowid;
  db.prepare("INSERT INTO album_photos (album_id, photo, caption, created_at) VALUES (?, ?, '', datetime('now'))").run(albumId, TEST_PHOTO_BIG);
  // trivia_attempts se crea de forma perezosa en routes/trivia.js (no en el
  // arranque): crearla aquí con el mismo esquema para poder sembrar.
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
  db.prepare(
    `INSERT INTO trivia_attempts (user_id, day_key, score, correct, total, rv_earned, created_at)
     VALUES (?, '2026-11-30', 80, 8, 10, 5, '2026-11-30 11:00:00')`
  ).run(u1);
  db.prepare(
    `INSERT INTO video_mentions (user_id, name, gender, rv_cost, status, created_at)
     VALUES (?, 'Pablo', 'M', 10, 'pendiente', '2026-11-30 12:00:00')`
  ).run(u1);
  db.prepare(
    `INSERT INTO play_purchases (user_id, product_id, purchase_token, kind, status, amount_usd, rv_credits, expiry_ms, created_at, updated_at)
     VALUES (?, 'reaviva_monthly', 'tok-play-1', 'subscription', 'granted', '4.99', 0, ?, '2026-11-29 10:30:00', '2026-11-29 10:30:00')`
  ).run(u1, Date.now() + 86400000 * 30);
  db.close();
  return { u1, u2 };
}

async function main() {
  const child = startApi({ port: PORT });
  let inProcessApp = null;
  try {
    await waitFor(PORT);
    const { u1, u2 } = seed();

    // ---- 0) Sin token → 401 en todas las familias nuevas.
    for (const p of [
      "/api/admin/reports/platforms",
      "/api/admin/reports/activity",
      "/api/admin/reports/activity.pdf",
      "/api/admin/reports/user/1",
      "/api/admin/reports/conversation/1",
      "/api/admin/users/1/dms",
      "/api/admin/community",
      "/api/admin/community/recent",
      "/api/admin/message-templates",
      "/api/admin/message-templates/upcoming",
      "/api/admin/bulk-email/log",
      "/api/admin/db-size",
      "/api/admin/db-size/detail",
    ]) {
      const r = await api(PORT, "GET", p);
      ok(r.status === 401, `sin token → 401 (${p})`, `status=${r.status}`);
    }
    const noAuthPreview = await api(PORT, "POST", "/api/admin/bulk-email/preview", null, { mode: "all", subject: "x", body: "y" });
    ok(noAuthPreview.status === 401, "bulk preview sin token → 401", `status=${noAuthPreview.status}`);

    // ---- 1) Login admin.
    const login = await api(PORT, "POST", "/api/auth/admin-login", null, { code: ADMIN_CODE });
    ok(login.status === 200 && login.json && login.json.token, "admin-login con el código", `status=${login.status}`);
    const token = login.json.token;

    // ---- 2) Login de usuario normal (para los 403) + token no-admin.
    const userLogin = await api(PORT, "POST", "/api/auth/login", null, { email: "ana@test.com", password: "Test123!" });
    ok(userLogin.status === 200 && userLogin.json && userLogin.json.token, "login usuario ana@test.com", `status=${userLogin.status}`);
    const userToken = userLogin.json.token;
    const forbidden = await api(PORT, "GET", "/api/admin/reports/platforms", userToken);
    ok(forbidden.status === 403, "usuario no-admin → 403 en reportes", `status=${forbidden.status}`);
    const forbiddenTpl = await api(PORT, "GET", "/api/admin/message-templates", userToken);
    ok(forbiddenTpl.status === 403, "usuario no-admin → 403 en plantillas", `status=${forbiddenTpl.status}`);

    // ---- 3) Plataformas.
    const plat = await api(PORT, "GET", "/api/admin/reports/platforms", token);
    ok(plat.status === 200, "platforms da 200", `status=${plat.status}`);
    const c = plat.json.counts || {};
    ok(c.android === 1 && c.ios === 1 && c.web === 1 && c.unknown === 1,
      "conteos android=1 ios=1 web=1 unknown=1", JSON.stringify(c));
    ok(plat.json.total === 4, "platforms total = 4 (sin contar admin)", `total=${plat.json.total}`);
    const carla = (plat.json.usuarios || []).find((x) => x.email === "carla@test.com");
    ok(carla && carla.plataformaTexto === "Sin datos", "usuario sin plataforma → 'Sin datos'", JSON.stringify(carla));
    const ana = (plat.json.usuarios || []).find((x) => x.email === "ana@test.com");
    ok(ana && String(ana.ultimaConexionTexto || "").includes("30/11/2026"),
      "última conexión de Ana muestra 30/11/2026", JSON.stringify(ana && ana.ultimaConexionTexto));

    // ---- 3b) Tamaño de la base de datos (Turso gratis = 5 GB).
    const dbSize = await api(PORT, "GET", "/api/admin/db-size", token);
    ok(dbSize.status === 200, "db-size da 200", `status=${dbSize.status}`);
    const ds = dbSize.json || {};
    ok(typeof ds.bytes === "number" && ds.bytes > 0, "db-size bytes > 0", `bytes=${ds.bytes}`);
    ok(Math.abs(ds.mb - ds.bytes / 1024 / 1024) < 0.01, "db-size mb coherente con bytes", `mb=${ds.mb}`);
    ok(ds.limitBytes === 5 * 1024 * 1024 * 1024, "db-size límite = 5 GB", `limitBytes=${ds.limitBytes}`);
    ok(typeof ds.percent === "number" && ds.percent > 0 && ds.percent < 100,
      "db-size porcentaje entre 0 y 100", `percent=${ds.percent}`);
    const dbSizeForbidden = await api(PORT, "GET", "/api/admin/db-size", userToken);
    ok(dbSizeForbidden.status === 403, "db-size no-admin → 403", `status=${dbSizeForbidden.status}`);

    // ---- 3c) Detalle de consumo de la base (fotos, audios, textos, crecimiento).
    const det = await api(PORT, "GET", "/api/admin/db-size/detail", token);
    ok(det.status === 200, "db-size/detail da 200", `status=${det.status}`);
    const cats = (det.json && det.json.categorias) || [];
    const byKey = (k) => cats.find((c) => c.clave === k) || {};
    const fotoLen = TEST_PHOTO.length;
    ok(byKey("fotos").bytes === fotoLen * 2 + TEST_PHOTO_BIG.length, "detalle fotos = 2 fotos + álbum", `bytes=${byKey("fotos").bytes} esperado=${fotoLen * 2 + TEST_PHOTO_BIG.length}`);
    ok(byKey("fotos").count === 3, "detalle fotos count = 3", `count=${byKey("fotos").count}`);
    ok(byKey("audios").bytes === 0 && byKey("archivos").bytes === 0, "detalle audios y archivos = 0", `audios=${byKey("audios").bytes} archivos=${byKey("archivos").bytes}`);
    const textoEsperado = "Hola Bruno, ¿cómo vas?".length + "Hola Ana, muy bien".length + "Hola a todos, ¡qué bueno estar aquí!".length + "Gracias por el apoyo".length;
    ok(byKey("textos").bytes === textoEsperado, "detalle textos = suma de los 4 mensajes", `bytes=${byKey("textos").bytes} esperado=${textoEsperado}`);
    ok(byKey("textos").count === 6, "detalle textos count = 6 (3 DM + 3 comunidad)", `count=${byKey("textos").count}`);
    ok(byKey("fotos").crec7d >= TEST_PHOTO_BIG.length, "detalle fotos crece 7d >= foto de hoy", `crec7d=${byKey("fotos").crec7d}`);
    ok(byKey("fotos").crec30d >= TEST_PHOTO_BIG.length, "detalle fotos crece 30d >= foto de hoy", `crec30d=${byKey("fotos").crec30d}`);
    ok(det.json.mayorCrecimiento && det.json.mayorCrecimiento.clave === "fotos", "mayor crecimiento = fotos", JSON.stringify(det.json.mayorCrecimiento));
    const sumaCats = cats.reduce((a, c) => a + (c.bytes || 0), 0);
    ok(sumaCats === (det.json.bytes || 0), "detalle: suma de categorías = total", `suma=${sumaCats} total=${det.json.bytes}`);
    ok(byKey("resto").bytes > 0, "detalle resto > 0", `resto=${byKey("resto").bytes}`);
    const detForbidden = await api(PORT, "GET", "/api/admin/db-size/detail", userToken);
    ok(detForbidden.status === 403, "db-size/detail no-admin → 403", `status=${detForbidden.status}`);

    // ---- 4) Actividad JSON (mes).
    const act = await api(PORT, "GET", "/api/admin/reports/activity?period=month", token);
    ok(act.status === 200, "activity mes da 200", `status=${act.status}`);
    const t = act.json.totales || {};
    ok(t.usuarios === 4, "activity usuarios = 4", JSON.stringify(t));
    ok(t.conPlan === 1, "activity conPlan = 1", JSON.stringify(t));
    ok(t.dias === 1, "activity días = 1", JSON.stringify(t));
    ok(t.pagos === 2, "activity pagos = 2 (pack RV + Play)", JSON.stringify(t));
    ok(t.rv === 3, "activity RV = 3 (1 compra + 2 gastos)", JSON.stringify(t));
    ok(t.mensajes === 6, "activity mensajes = 6 (3 comunidad + 3 DM, 2 con foto)", JSON.stringify(t));
    ok(t.trivia === 1, "activity trivia = 1", JSON.stringify(t));
    ok(t.menciones === 1, "activity menciones = 1", JSON.stringify(t));
    const actWeek = await api(PORT, "GET", "/api/admin/reports/activity?period=week", token);
    ok(actWeek.status === 200 && actWeek.json.totales.dias === 1, "activity semana da 200 y días=1", `status=${actWeek.status}`);

    // ---- 5) PDFs por HTTP.
    const pdfAct = await apiRaw(PORT, "GET", "/api/admin/reports/activity.pdf?period=month", token);
    ok(pdfAct.status === 200 && pdfAct.contentType.includes("application/pdf") && pdfAct.buf.length > 1000 &&
      pdfAct.buf.slice(0, 5).toString() === "%PDF-", "activity.pdf es un PDF válido", `status=${pdfAct.status} bytes=${pdfAct.buf.length} ct=${pdfAct.contentType}`);
    const pdfUser = await apiRaw(PORT, "GET", `/api/admin/reports/user/${u1}.pdf?date=2026-11-30`, token);
    ok(pdfUser.status === 200 && pdfUser.contentType.includes("application/pdf") && pdfUser.buf.length > 1000,
      "user.pdf es un PDF válido", `status=${pdfUser.status} bytes=${pdfUser.buf.length}`);
    const pdfConv = await apiRaw(PORT, "GET", `/api/admin/reports/conversation/${u1}.pdf?date=2026-11-30`, token);
    ok(pdfConv.status === 200 && pdfConv.contentType.includes("application/pdf") && pdfConv.buf.length > 1000,
      "conversation.pdf es un PDF válido", `status=${pdfConv.status} bytes=${pdfConv.buf.length}`);

    // ---- 6) Builder directo: pie en TODAS las páginas + logo pequeño.
    const { buildActivityPdf, FOOTER_TEXT } = require("./report-pdf");
    const direct = await buildActivityPdf({
      title: "Reporte de prueba", subtitle: "Período de prueba", generatedAt: "2026-11-30 19:00:00",
      compress: false,
      summary: [{ etiqueta: "Usuarios", valor: 1 }],
      users: [{
        nombre: "Ana México", email: "ana@test.com", plan: "CON PLAN", planDetalle: "monthly",
        ultimaConexionTexto: "30/11/2026 11:00", pais: "México", plataformaTexto: "Android",
        resumen: { registro: "2026-11-20 10:00:00", dias: 1, pagos: 1, rv: 1, mensajes: 1, trivia: 1, menciones: 0 },
        eventos: [{ fecha: "2026-11-30 10:00:00", tipo: "DM enviado", detalle: "Hola con emoji 💛" }],
      }],
    });
    const text = pdfText(direct);
    ok(direct.length > 0 && direct.length < 60000, "PDF directo pesa < 60KB (logo pequeño)", `bytes=${direct.length}`);
    ok(text.includes(FOOTER_TEXT), "pie 'ING Georges Myson Jean Baptiste' presente en el PDF", "");
    ok(text.includes("Reaviva tu Fe"), "encabezado 'Reaviva tu Fe' presente en el PDF", "");
    ok(text.includes("Página 1"), "número de página presente", "");

    // ---- 7) Reporte individual por fecha.
    const rep30 = await api(PORT, "GET", `/api/admin/reports/user/${u1}?date=2026-11-30`, token);
    ok(rep30.status === 200, "user report 30 nov da 200", `status=${rep30.status}`);
    const r30 = rep30.json.usuario.resumen || {};
    ok(r30.dias === 0 && r30.pagos === 0 && r30.rv === 1 && r30.mensajes === 5 && r30.trivia === 1 && r30.menciones === 1,
      "user 30 nov: días 0, pagos 0, RV 1, mensajes 5 (2 con foto), trivia 1, menciones 1", JSON.stringify(r30));
    ok((rep30.json.usuario.eventos || []).length === 8, "user 30 nov trae 8 eventos", `n=${(rep30.json.usuario.eventos || []).length}`);
    const rep29 = await api(PORT, "GET", `/api/admin/reports/user/${u1}?date=2026-11-29`, token);
    const r29 = rep29.json.usuario.resumen || {};
    ok(r29.dias === 1 && r29.pagos === 2 && r29.rv === 2 && r29.mensajes === 0,
      "user 29 nov: días 1, pagos 2, RV 2, mensajes 0", JSON.stringify(r29));
    const repBad = await api(PORT, "GET", `/api/admin/reports/user/${u1}?date=30-11-2026`, token);
    ok(repBad.status === 400, "fecha inválida → 400", `status=${repBad.status}`);
    const rep404 = await api(PORT, "GET", "/api/admin/reports/user/99999?date=2026-11-30", token);
    ok(rep404.status === 404, "usuario inexistente → 404", `status=${rep404.status}`);

    // ---- 8) Conversación por fecha.
    const conv = await api(PORT, "GET", `/api/admin/reports/conversation/${u1}?date=2026-11-30`, token);
    ok(conv.status === 200, "conversation 30 nov da 200", `status=${conv.status}`);
    ok((conv.json.comunidad || []).length === 2, "conversación: 2 mensajes de comunidad (1 con foto)", JSON.stringify(conv.json.comunidad));
    ok((conv.json.conversaciones || []).length === 1 && conv.json.conversaciones[0].total === 3,
      "conversación: 1 DM con Bruno, 3 mensajes (1 con foto)", JSON.stringify(conv.json.conversaciones));
    ok(conv.json.totalMensajes === 5, "conversación totalMensajes = 5", `total=${conv.json.totalMensajes}`);

    // ---- 8b) Fotos en DMs y comunidad (reporte, PDF y endpoint admin de DMs).
    const convFoto = await api(PORT, "GET", `/api/admin/reports/conversation/${u1}?date=2026-11-30`, token);
    ok(convFoto.status === 200, "conversation con fotos da 200", `status=${convFoto.status}`);
    const dmFoto = (convFoto.json.conversaciones || [])[0];
    const msgFoto = (dmFoto.mensajes || []).find((m) => m.tipo === "photo");
    ok(!!msgFoto && msgFoto.foto === TEST_PHOTO,
      "DM con foto trae tipo='photo' y su data URL", JSON.stringify(msgFoto && { tipo: msgFoto.tipo, fotoLen: (msgFoto.foto || "").length }));
    const msgTexto = (dmFoto.mensajes || []).find((m) => m.tipo === "text");
    ok(!!msgTexto && msgTexto.foto === null, "DM de texto trae tipo='text' y foto=null", "");
    const commFoto = (convFoto.json.comunidad || []).find((c) => c.tipo === "photo");
    ok(!!commFoto && commFoto.foto === TEST_PHOTO && commFoto.texto === "Foto publicada",
      "mensaje de comunidad con foto trae su data URL", JSON.stringify(commFoto && { tipo: commFoto.tipo, fotoLen: (commFoto.foto || "").length }));
    // Endpoint admin de DMs (requireAdmin): devuelve tipo + foto.
    const dmsAdmin = await api(PORT, "GET", `/api/admin/users/${u1}/dms`, token);
    ok(dmsAdmin.status === 200 && (dmsAdmin.json.conversaciones || []).length === 1,
      "admin dms da 200 con 1 conversación", `status=${dmsAdmin.status}`);
    const dmsFoto = ((dmsAdmin.json.conversaciones || [])[0].mensajes || []).find((m) => m.tipo === "photo");
    ok(!!dmsFoto && dmsFoto.foto === TEST_PHOTO && dmsFoto.de === "usuario",
      "admin dms: el DM con foto trae tipo + foto", JSON.stringify(dmsFoto && { tipo: dmsFoto.tipo, fotoLen: (dmsFoto.foto || "").length }));
    const dmsNoAuth = await api(PORT, "GET", `/api/admin/users/${u1}/dms`);
    ok(dmsNoAuth.status === 401, "admin dms sin token → 401", `status=${dmsNoAuth.status}`);
    const dmsUser = await api(PORT, "GET", `/api/admin/users/${u1}/dms`, userToken);
    ok(dmsUser.status === 403, "admin dms con usuario no-admin → 403", `status=${dmsUser.status}`);
    // Admin community + recent devuelven la foto.
    const commAdmin = await api(PORT, "GET", "/api/admin/community", token);
    const cFoto = (commAdmin.json.comentarios || []).find((c) => c.tipo === "photo");
    ok(commAdmin.status === 200 && !!cFoto && cFoto.foto === TEST_PHOTO,
      "admin community: el comentario con foto trae tipo + foto", `status=${commAdmin.status}`);
    const recent = await api(PORT, "GET", "/api/admin/community/recent?limit=50", token);
    const rFoto = (recent.json.mensajes || []).find((m) => m.tipo === "photo");
    ok(recent.status === 200 && !!rFoto && rFoto.foto === TEST_PHOTO,
      "admin community/recent: el mensaje con foto trae tipo + foto", `status=${recent.status}`);
    // PDF de conversación con foto pesa más que el mismo sin foto (builder directo).
    const baseUser = {
      nombre: "Ana México", email: "ana@test.com", plan: "CON PLAN", planDetalle: "monthly",
      ultimaConexionTexto: "30/11/2026 11:00", pais: "México", plataformaTexto: "Android",
      resumen: { registro: "2026-11-20 10:00:00", dias: 0, pagos: 0, rv: 0, mensajes: 2, trivia: 0, menciones: 0 },
    };
    const evSinFoto = [
      { fecha: "2026-11-30 10:00:00", tipo: "DM enviado", detalle: "a Bruno: Hola" },
      { fecha: "2026-11-30 10:30:00", tipo: "Mensaje comunidad", detalle: "Foto publicada" },
    ];
    const evConFoto = [
      { fecha: "2026-11-30 10:00:00", tipo: "DM enviado", detalle: "a Bruno: Hola" },
      { fecha: "2026-11-30 10:30:00", tipo: "Mensaje comunidad", detalle: "Foto publicada", foto: TEST_PHOTO },
    ];
    const pdfSin = await buildActivityPdf({ title: "T", subtitle: "S", generatedAt: "2026-11-30 19:00:00", compress: true, summary: [], users: [{ ...baseUser, eventos: evSinFoto }] });
    const pdfCon = await buildActivityPdf({ title: "T", subtitle: "S", generatedAt: "2026-11-30 19:00:00", compress: true, summary: [], users: [{ ...baseUser, eventos: evConFoto }] });
    ok(pdfCon.length > pdfSin.length + 100,
      "PDF de conversación con foto pesa más que el mismo sin foto", `sin=${pdfSin.length} con=${pdfCon.length}`);
    // PDF con foto corrupta no se rompe.
    const pdfRoto = await buildActivityPdf({ title: "T", subtitle: "S", generatedAt: "2026-11-30 19:00:00", compress: true, summary: [], users: [{ ...baseUser, eventos: [{ fecha: "2026-11-30 10:30:00", tipo: "Mensaje comunidad", detalle: "Foto publicada", foto: "data:image/png;base64,AAAA" }] }] });
    ok(pdfRoto.length > 1000 && pdfRoto.slice(0, 5).toString() === "%PDF-",
      "PDF con foto corrupta sigue siendo válido", `bytes=${pdfRoto.length}`);
    // PDF por HTTP con fotos: válido y más grande que el de u2 (sin fotos).
    const pdfConvFoto = await apiRaw(PORT, "GET", `/api/admin/reports/conversation/${u1}.pdf?date=2026-11-30`, token);
    const pdfConvU2 = await apiRaw(PORT, "GET", `/api/admin/reports/conversation/${u2}.pdf?date=2026-11-30`, token);
    ok(pdfConvFoto.status === 200 && pdfConvFoto.buf.length > pdfConvU2.buf.length,
      "conversation.pdf de u1 (con fotos) pesa más que el de u2 (sin fotos)", `u1=${pdfConvFoto.buf.length} u2=${pdfConvU2.buf.length}`);

    // ---- 9) Plantillas: 23.
    const tpl = await api(PORT, "GET", "/api/admin/message-templates", token);
    ok(tpl.status === 200, "templates da 200", `status=${tpl.status}`);
    const list = tpl.json.templates || [];
    ok(list.length === 23, "hay 23 plantillas", `n=${list.length}`);
    const countBy = (pred) => list.filter(pred).length;
    ok(countBy((x) => !x.country) === 8, "8 plantillas generales", `n=${countBy((x) => !x.country)}`);
    ok(countBy((x) => x.country === "México") === 4, "4 plantillas México", "");
    ok(countBy((x) => x.country === "Colombia") === 4, "4 plantillas Colombia", "");
    ok(countBy((x) => x.country === "Venezuela") === 3, "3 plantillas Venezuela", "");
    ok(countBy((x) => x.country === "Argentina") === 4, "4 plantillas Argentina", "");
    const keys = new Set(list.map((x) => x.occasion_key));
    ok(keys.size === 23, "occasion_key únicos (23)", `n=${keys.size}`);

    // ---- 10) Edición de plantilla (solo admin).
    const anoNuevo = list.find((x) => x.occasion_key === "ano-nuevo");
    ok(!!anoNuevo, "existe la plantilla ano-nuevo", "");
    const edit = await api(PORT, "PUT", `/api/admin/message-templates/${anoNuevo.id}`, token,
      { subject: "Asunto de prueba", body: "Cuerpo de prueba para el test, con acentos y emojis 💛." });
    ok(edit.status === 200 && edit.json.template.subject === "Asunto de prueba",
      "PUT edita asunto y cuerpo", `status=${edit.status} ${JSON.stringify(edit.json.template && edit.json.template.subject)}`);
    const tpl2 = await api(PORT, "GET", "/api/admin/message-templates", token);
    const anoNuevo2 = (tpl2.json.templates || []).find((x) => x.occasion_key === "ano-nuevo");
    ok(anoNuevo2 && anoNuevo2.subject === "Asunto de prueba", "la edición persiste en la lista", "");
    const editBad = await api(PORT, "PUT", `/api/admin/message-templates/${anoNuevo.id}`, token, { subject: "x" });
    ok(editBad.status === 400, "asunto demasiado corto → 400", `status=${editBad.status}`);
    const edit404 = await api(PORT, "PUT", "/api/admin/message-templates/99999", token, { subject: "Asunto válido", body: "Cuerpo válido de prueba." });
    ok(edit404.status === 404, "plantilla inexistente → 404", `status=${edit404.status}`);
    const editUser = await api(PORT, "PUT", `/api/admin/message-templates/${anoNuevo.id}`, userToken, { subject: "Hack", body: "Cuerpo hack de prueba." });
    ok(editUser.status === 403, "usuario no-admin NO puede editar plantillas → 403", `status=${editUser.status}`);

    // ---- 11) Upcoming (endpoint) + cálculo de fechas (unitario).
    const up = await api(PORT, "GET", "/api/admin/message-templates/upcoming?days=3", token);
    ok(up.status === 200 && Array.isArray(up.json.upcoming) && up.json.upcoming.every((x) => x.daysUntil >= 0 && x.daysUntil <= 3),
      "upcoming da 200 con días 0..3", `status=${up.status} n=${(up.json.upcoming || []).length}`);
    const { nextOccurrence } = require("./admin-reminders");
    ok(nextOccurrence({ month: 1, day: 1 }, "2026-12-20") === "2027-01-01", "Año Nuevo tras 2026-12-20 → 2027-01-01", "");
    ok(nextOccurrence({ month: 12, day: 25 }, "2026-12-25") === "2026-12-25", "Navidad el mismo día → hoy", "");
    ok(nextOccurrence({ day_rule: "second-sunday-may" }, "2026-11-30") === "2027-05-09", "Madre (2do dom may) → 2027-05-09", "");
    ok(nextOccurrence({ day_rule: "third-sunday-june" }, "2027-06-01") === "2027-06-20", "Padre (3er dom jun) → 2027-06-20", "");
    ok(nextOccurrence({ day_rule: "third-saturday-september" }, "2027-09-01") === "2027-09-18", "Amor CO (3er sáb sep) → 2027-09-18", "");
    ok(nextOccurrence({ day_rule: "third-sunday-october" }, "2027-10-01") === "2027-10-17", "Madre AR (3er dom oct) → 2027-10-17", "");

    // ---- 12) Recordatorio al admin (sin ocasiones próximas hoy: no se envía nada).
    const { sendAdminReminders } = require("./admin-reminders");
    const rem = await sendAdminReminders();
    ok(Array.isArray(rem.sent) && rem.sent.length === 0, "sendAdminReminders hoy no envía nada (sin ocasiones en 3 días)", JSON.stringify(rem));

    // ---- 13) Correo masivo: preview.
    const free = { mode: "all", subject: "Prueba masiva", body: "Hola, este es un mensaje de prueba." };
    const pvAll = await api(PORT, "POST", "/api/admin/bulk-email/preview", token, free);
    ok(pvAll.status === 200 && pvAll.json.recipientCount === 3,
      "preview todos → 3 destinatarios (baneado excluido)", `status=${pvAll.status} n=${pvAll.json.recipientCount}`);
    const pvMx = await api(PORT, "POST", "/api/admin/bulk-email/preview", token,
      { mode: "country", country: "México", subject: "Prueba", body: "Hola México." });
    ok(pvMx.status === 200 && pvMx.json.recipientCount === 2, "preview país México → 2", `n=${pvMx.json.recipientCount}`);
    const pvMx2 = await api(PORT, "POST", "/api/admin/bulk-email/preview", token,
      { mode: "country", country: "mexico", subject: "Prueba", body: "Hola." });
    ok(pvMx2.status === 200 && pvMx2.json.recipientCount === 2,
      "preview país 'mexico' sin tildes → 2 (insensible a acentos)", `n=${pvMx2.json.recipientCount}`);
    const pvSel = await api(PORT, "POST", "/api/admin/bulk-email/preview", token,
      { mode: "selected", userIds: [u1, u2], subject: "Prueba", body: "Hola." });
    ok(pvSel.status === 200 && pvSel.json.recipientCount === 2, "preview elegidos [u1,u2] → 2", `n=${pvSel.json.recipientCount}`);
    const pvTpl = await api(PORT, "POST", "/api/admin/bulk-email/preview", token,
      { mode: "all", templateId: anoNuevo.id });
    ok(pvTpl.status === 200 && pvTpl.json.subject === "Asunto de prueba" && pvTpl.json.template && pvTpl.json.template.occasion === "Año Nuevo",
      "preview con plantilla usa su asunto/cuerpo", `status=${pvTpl.status} ${JSON.stringify(pvTpl.json.subject)}`);
    const pvEmpty = await api(PORT, "POST", "/api/admin/bulk-email/preview", token,
      { mode: "all" });
    ok(pvEmpty.status === 400, "preview sin asunto ni cuerpo → 400", `status=${pvEmpty.status}`);
    const pvUser = await api(PORT, "POST", "/api/admin/bulk-email/preview", userToken, free);
    ok(pvUser.status === 403, "preview no-admin → 403", `status=${pvUser.status}`);

    // ---- 14) Correo masivo: SIN confirmación no se envía.
    const sendNoConf = await api(PORT, "POST", "/api/admin/bulk-email/send", token, free);
    ok(sendNoConf.status === 400, "send sin confirmed → 400 (nada se envía)", `status=${sendNoConf.status}`);
    const sendNoConf2 = await api(PORT, "POST", "/api/admin/bulk-email/send", token, { ...free, confirmed: false });
    ok(sendNoConf2.status === 400, "send con confirmed:false → 400", `status=${sendNoConf2.status}`);

    // ---- 15) Correo masivo: con confirmed (sin RESEND_API_KEY: no sale nada, pero se registra).
    const sendOk = await api(PORT, "POST", "/api/admin/bulk-email/send", token, { ...free, confirmed: true });
    ok(sendOk.status === 200 && sendOk.json.total === 3 && sendOk.json.sent === 0 && sendOk.json.failed === 3 && sendOk.json.logId,
      "send confirmed → 200, total 3, sent 0 (sin API key), failed 3, logId", JSON.stringify(sendOk.json));
    const log = await api(PORT, "GET", "/api/admin/bulk-email/log", token);
    ok(log.status === 200 && (log.json.envios || []).length === 1 &&
      log.json.envios[0].destinatarios === 3 && log.json.envios[0].enviados === 0,
      "log registra el envío (3 dest, 0 enviados)", JSON.stringify(log.json.envios));
    const sendEmpty = await api(PORT, "POST", "/api/admin/bulk-email/send", token,
      { mode: "country", country: "Francia", subject: "x", body: "y", confirmed: true });
    ok(sendEmpty.status === 400, "send sin destinatarios → 400", `status=${sendEmpty.status}`);

    // ---- 16) Plataforma en signup + last_login_at en login.
    const signup = await api(PORT, "POST", "/api/auth/signup", null,
      { name: "Test Plataforma", email: "plat@test.com", password: "Test123!", birthdate: "1990-05-10", gender: "M", country: "México", platform: "android" });
    ok(signup.status === 201, "signup con platform android → 201", `status=${signup.status}`);
    const signupBad = await api(PORT, "POST", "/api/auth/signup", null,
      { name: "Test Nokia", email: "nokia@test.com", password: "Test123!", birthdate: "1990-05-10", gender: "M", country: "México", platform: "nokia" });
    ok(signupBad.status === 201, "signup con platform inválida → 201", `status=${signupBad.status}`);
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(dbPath);
    const platRow = db.prepare("SELECT platform FROM users WHERE email = ?").get("plat@test.com");
    ok(platRow && platRow.platform === "android", "signup guarda platform='android'", JSON.stringify(platRow));
    const nokiaRow = db.prepare("SELECT platform FROM users WHERE email = ?").get("nokia@test.com");
    ok(nokiaRow && nokiaRow.platform === null, "platform inválida se guarda como NULL", JSON.stringify(nokiaRow));
    db.close();
    // Login de Ana con platform 'ios': actualiza plataforma y last_login_at.
    const loginIos = await api(PORT, "POST", "/api/auth/login", null, { email: "ana@test.com", password: "Test123!", platform: "ios" });
    ok(loginIos.status === 200, "login con platform ios → 200", `status=${loginIos.status}`);
    const db2 = new DatabaseSync(dbPath);
    const anaAfter = db2.prepare("SELECT platform, last_login_at FROM users WHERE email = ?").get("ana@test.com");
    ok(anaAfter && anaAfter.platform === "ios", "login actualiza platform a 'ios'", JSON.stringify(anaAfter));
    ok(anaAfter && anaAfter.last_login_at && anaAfter.last_login_at > "2026-11-30 15:00:00",
      "login actualiza last_login_at", JSON.stringify(anaAfter));
    db2.close();
    // Login sin platform: no toca la plataforma, sí la última conexión.
    const loginBruno = await api(PORT, "POST", "/api/auth/login", null, { email: "bruno@test.com", password: "Test123!" });
    ok(loginBruno.status === 200, "login Bruno sin platform → 200", `status=${loginBruno.status}`);
    const db3 = new DatabaseSync(dbPath);
    const brunoAfter = db3.prepare("SELECT platform, last_login_at FROM users WHERE email = ?").get("bruno@test.com");
    ok(brunoAfter && brunoAfter.platform === "ios" && brunoAfter.last_login_at > "2026-11-29 18:30:00",
      "login sin platform mantiene 'ios' y actualiza last_login_at", JSON.stringify(brunoAfter));
    db3.close();

    // ---- 17) Envío con el mailer MOCKEADO (app en proceso, mismo DB temporal).
    const express = require("express");
    const jwt = require("jsonwebtoken");
    const { router: reportsRouter, setEmailSender, bulkEmailHtml } = require("./routes/admin-reports");
    const sentTo = [];
    setEmailSender(async ({ to }) => { sentTo.push(to); return { sent: true, id: "mock-1" }; });
    const app = express();
    app.use(express.json());
    app.use("/api/admin", reportsRouter);
    inProcessApp = await new Promise((resolve) => {
      const s = app.listen(PORT2, () => resolve(s));
    });
    const db4 = new DatabaseSync(dbPath);
    const adminId = db4.prepare("SELECT id FROM users WHERE is_admin = 1").get().id;
    db4.close();
    const adminJwt = jwt.sign({ uid: adminId }, JWT_SECRET);
    const mockSend = await api(PORT2, "POST", "/api/admin/bulk-email/send", adminJwt,
      { mode: "selected", userIds: [u1, u2], subject: "Prueba mock", body: "Hola con mock.", confirmed: true });
    ok(mockSend.status === 200 && mockSend.json.sent === 2 && mockSend.json.failed === 0,
      "send con mailer mockeado → sent=2, failed=0", JSON.stringify(mockSend.json));
    ok(sentTo.length === 2 && sentTo.includes("ana@test.com") && sentTo.includes("bruno@test.com"),
      "el stub recibió los 2 correos correctos", JSON.stringify(sentTo));
    const db5 = new DatabaseSync(dbPath);
    const logCount = db5.prepare("SELECT COUNT(*) AS n FROM admin_email_log").get().n;
    ok(logCount === 2, "admin_email_log tiene 2 envíos (HTTP + mock)", `n=${logCount}`);
    db5.close();
    const userJwt = jwt.sign({ uid: u1 }, JWT_SECRET);
    const mockForbidden = await api(PORT2, "POST", "/api/admin/bulk-email/preview", userJwt,
      { mode: "all", subject: "x", body: "y" });
    ok(mockForbidden.status === 403, "app en proceso: no-admin → 403", `status=${mockForbidden.status}`);

    // ---- 18) bulkEmailHtml escapa HTML y conserva el texto.
    const html = bulkEmailHtml("Hola <script>alert(1)</script>\n\nSegunda línea 💛");
    ok(html.includes("Hola &lt;script&gt;") && !html.includes("<script>alert") && html.includes("Segunda línea"),
      "bulkEmailHtml escapa HTML y conserva el cuerpo", "");
  } finally {
    if (inProcessApp) inProcessApp.close();
    child.kill("SIGTERM");
  }
  console.log(`\n${passes} pasaron, ${failures} fallaron`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
