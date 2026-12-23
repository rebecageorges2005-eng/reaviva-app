/* Pruebas de reportes PDF automáticos (23 dic 2026).
 * Uso: node test-admin-pdf-reports.js
 * BD temporal + remitente inyectado: NINGÚN correo real sale.
 * Cubre: PDF mensual con secciones, envío simulado registrado,
 * no duplica en segunda corrida automática, PDF previo a borrado
 * generado/enviado ANTES de cualquier DELETE y aborto si falla. */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pdf-reports-"));
process.env.DB_PATH = path.join(tmp, "test.db");
process.env.TURSO_DATABASE_URL = "";
process.env.TURSO_AUTH_TOKEN = "";
process.env.RESEND_API_KEY = "";

let failures = 0, passes = 0;
function ok(cond, name, extra = "") {
  if (cond) { passes++; console.log("  PASS " + name); }
  else { failures++; console.log("  FAIL " + name + " " + extra); }
}
function pdfText(buf) {
  // PDF sin comprimir: pdfkit escribe hex en arrays TJ.
  const raw = buf.toString("latin1");
  let out = "";
  for (const m of raw.matchAll(/<([0-9A-Fa-f]+)>/g)) {
    try { out += Buffer.from(m[1], "hex").toString("latin1"); } catch (e) {}
  }
  return out;
}

(async () => {
  const db = require("./db");
  await db.ready;
  const R = require("./admin-pdf-reports");

  // Datos de noviembre 2026 (mes anterior a un "hoy" simulado en diciembre).
  const mkUser = async (email, name, country, city, platform, created, extra = "") => {
    const r = await db.run(
      `INSERT INTO users (email, name, password_hash, country, city, platform, created_at ${extra ? "," + extra.split("=")[0] : ""})
       VALUES (?, ?, 'x', ?, ?, ?, ? ${extra ? ",?" : ""})`,
      email, name, country, city, platform, created,
      ...(extra ? [extra.split("=")[1]] : []));
    return Number(r.lastInsertRowid);
  };
  const ana = await mkUser("ana@test.com", "Ana Nueva", "México", "Guadalajara", "android", "2026-11-05 15:00:00");
  const luis = await mkUser("luis@test.com", "Luis Web", "Colombia", "Bogotá", "web", "2026-11-10 15:00:00");
  await mkUser("viejo@test.com", "Viejo Sin Dato", null, null, null, "2026-10-01 15:00:00");
  await db.run("UPDATE users SET subscribed = 1, plan_type = 'monthly' WHERE id = ?", ana);
  await db.run(
    `INSERT INTO credit_purchases (user_id, pack_credits, amount_usd, paypal_order_id, status, created_at)
     VALUES (?, 120, '12.00', 'ORD-1', 'completed', '2026-11-06 15:00:00')`, ana);
  await db.run(
    `INSERT INTO play_purchases (user_id, product_id, purchase_token, kind, status, amount_usd, created_at)
     VALUES (?, 'reaviva_monthly', 'tok-1', 'subscription', 'granted', '4.99', '2026-11-07 15:00:00')`, luis);
  await db.run(
    `INSERT INTO subscription_cancellations (user_id, email, name, plan_type, source, reason, status, created_at)
     VALUES (?, 'luis@test.com', 'Luis Web', 'monthly', 'paypal', 'Muy caro', 'cancelled', '2026-11-20 15:00:00')`, luis);
  await db.run(
    `INSERT INTO blocked_ips (ip, reason, blocked_by, blocked_at)
     VALUES ('203.0.113.9', '10+ logins fallidos en 15 min', 'auto', '2026-11-08 15:00:00')`);
  await R.logSecurityEvent("login_fallido", { ip: "203.0.113.9", detail: "test" });
  await db.run("UPDATE security_events SET created_at = '2026-11-08 15:00:00'");

  // 1) PDF mensual: secciones y contenido.
  const { data, buf } = await R.buildMonthlyPdf("2026-11", { compress: false });
  ok(buf.slice(0, 4).toString() === "%PDF" && buf.length > 2000, "PDF mensual generado", buf.length + " bytes");
  const txt = pdfText(buf);
  for (const needle of ["Reaviva tu Fe", "ING Georges Myson Jean Baptiste",
    "Usuarios nuevos del mes (2)", "Ana Nueva", "Registrados por país",
    "Quiénes pagaron", "$16.99", "Quiénes cancelaron", "Luis Web",
    "Actividades sospechosas", "login_fallido", "Dónde hay más público",
    "sin dato", "Android", "Web"]) {
    ok(txt.includes(needle), "PDF contiene: " + needle);
  }
  ok(data.nuevos.length === 2 && data.pagaron === 2 && Math.abs(data.ingreso - 16.99) < 0.001,
    "datos mensuales correctos", JSON.stringify({ n: data.nuevos.length, p: data.pagaron, i: data.ingreso }));

  // 2) Envío automático simulado + no duplica.
  const sent = [];
  const sender = async (msg) => { sent.push(msg); return { sent: true, id: "fake-1" }; };
  const now = new Date("2026-12-23T15:00:00Z");
  const r1 = await R.maybeSendMonthlyReport({ now, sender });
  ok(r1.sent === true && r1.monthKey === "2026-11", "mensual automático enviado (simulado)", JSON.stringify(r1));
  ok(sent.length === 1 && sent[0].to === "cashkissy@gmail.com" &&
     sent[0].attachments && sent[0].attachments[0].filename === "reaviva-reporte-mensual-2026-11.pdf" &&
     Buffer.from(sent[0].attachments[0].content, "base64").slice(0, 4).toString() === "%PDF",
    "correo a Georges con PDF adjunto");
  const r2 = await R.maybeSendMonthlyReport({ now, sender });
  ok(r2.skipped === true && sent.length === 1, "segunda corrida no duplica", JSON.stringify(r2));
  const hist = await db.all("SELECT kind, email_status, pdf_bytes FROM admin_pdf_reports");
  ok(hist.length === 1 && hist[0].kind === "monthly_auto" && hist[0].email_status === "sent" && hist[0].pdf_bytes > 2000,
    "copia registrada para el panel", JSON.stringify(hist));

  // 3) PDF previo a borrado: correo ANTES del DELETE.
  const order = [];
  const sender2 = async (msg) => { order.push("email"); sent.push(msg); return { sent: true, id: "fake-2" }; };
  const pre = await R.createPreDeleteReport({
    reason: "Prueba de limpieza",
    items: [{ tabla: "users", registro: { id: 99, email: "borrar@test.com", password_hash: "secreto", photo: "data:image/png;base64,AAAA" } }],
    sender: sender2, compress: false,
    deleteFn: async () => { order.push("delete"); return { borrados: 1 }; },
  });
  ok(pre.sent && order.join(",") === "email,delete", "PDF previo enviado antes del DELETE", order.join(","));
  const preTxt = pdfText(Buffer.from(sent[sent.length - 1].attachments[0].content, "base64"));
  ok(preTxt.includes("borrar@test.com") && !preTxt.includes("secreto") &&
     preTxt.includes("oculto por seguridad"), "PDF previo lista registros sin secretos");

  // 4) Si el correo falla, NO se borra.
  let deleteCalled = false;
  let threw = false;
  try {
    await R.createPreDeleteReport({
      reason: "Prueba fallida",
      items: [{ tabla: "users", registro: { id: 100, email: "no@test.com" } }],
      sender: async () => ({ sent: false, reason: "sin-api-key" }),
      deleteFn: async () => { deleteCalled = true; },
    });
  } catch (e) { threw = /borrado cancelado/.test(e.message); }
  ok(threw && !deleteCalled, "si el PDF no sale, el borrado se cancela");

  // 5) Purga sin plazo decidido: no hace nada. Con plazo: PDF + borra.
  const sinPlazo = await R.purgeDeletedAccounts({ retentionDays: null, sender });
  ok(sinPlazo.skipped && sinPlazo.reason === "sin-plazo-decidido", "sin plazo decidido no purga");
  await db.run(
    `INSERT INTO users (email, name, password_hash, created_at, deleted_at, deleted_email)
     VALUES ('deleted_7@deleted.reaviva', 'Cuenta Borrada', 'x', '2026-08-01 15:00:00', '2026-09-01 15:00:00', 'borrada@test.com')`);
  const purge = await R.purgeDeletedAccounts({ retentionDays: 30, now, sender });
  const queda = await db.get("SELECT id FROM users WHERE deleted_email = 'borrada@test.com'");
  ok(purge.sent && purge.deleted && purge.deleted.cuentasBorradas === 1 && !queda,
    "con plazo: PDF previo y luego borrado permanente", JSON.stringify(purge.deleted));

  console.log("\n" + passes + " PASS, " + failures + " FAIL");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
