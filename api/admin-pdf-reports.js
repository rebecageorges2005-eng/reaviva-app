/* Reaviva — reportes PDF automáticos para Georges (23 dic 2026).
 *
 * Pedido exacto de Georges:
 *   1. ANTES de borrar cualquier cosa en una limpieza (cuentas
 *      eliminadas / registros): enviarle un PDF con TODO lo que se va
 *      a borrar. Ningún borrado permanente automático sin generar
 *      antes ese PDF, enviárselo a los dos correos de Georges y dejar copia
 *      registrada visible en el panel. Si el correo no sale, el
 *      borrado NO se ejecuta (createPreDeleteReport aborta).
 *   2. PDF MENSUAL automático (web + Android + iOS) a
 *      ambos correos de Georges: registrados por país, quiénes pagaron,
 *      quiénes cancelaron, usuarios nuevos, cuánto dinero entró,
 *      actividades sospechosas y dónde hay más público.
 *   3. Todo automático: el cron diario existente detecta el cambio de
 *      mes y envía el PDF del mes anterior UNA sola vez (unique_key
 *      en admin_pdf_reports); botón en el panel para generarlo a mano.
 *
 * Honestidad de datos:
 *   - Plataforma: users.platform ('web'|'android'|'ios'|NULL). Los
 *     registros viejos sin dato salen como «sin dato».
 *   - País: users.country (elegido al registrarse). Ciudad:
 *     users.city (aproximada por IP del último ingreso; puede faltar).
 *   - Dinero: se suma lo REGISTRADO en la base (credit_purchases
 *     completadas sin bonos + play_purchases otorgadas). El cobro
 *     recurrente de suscripción PayPal no guarda monto en la base y
 *     el backend de compras Apple aún no existe: el total es el
 *     ingreso registrado, no necesariamente todo el cobrado; el PDF
 *     lo dice en una nota.
 *   - Sospechosos: security_events (desde esta migración: logins
 *     fallidos, bloqueos de IP, webhooks rechazados) + blocked_ips y
 *     chat_violations del mes. Antes de esta fecha no había historial
 *     de logins fallidos/webhooks: el PDF lo aclara.
 *
 * La retención de cuentas eliminadas (30/90 días) sigue SIN decidir:
 * purgeDeletedAccounts queda listo pero nadie lo llama solo; cuando
 * Georges decida el plazo se conecta al cron diario.
 */
"use strict";

const crypto = require("crypto");
const db = require("./db");
const { sendEmail } = require("./email");
const { buildSectionsPdf, fmtFechaAbs } = require("./report-pdf");

/* Destinatarios de reportes (Georges, 23 dic 2026): los DOS correos.
 * ADMIN_REPORT_EMAIL puede traer uno o varios separados por coma. */
const ADMIN_EMAILS = (process.env.ADMIN_REPORT_EMAIL ||
  "mysonjeanbaptistegeorges@gmail.com,zoe.bagay2891@gmail.com")
  .split(",").map((e) => e.trim()).filter(Boolean);
const ADMIN_EMAIL = ADMIN_EMAILS.join(", ");
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/* ---------- fechas (America/La_Paz = UTC-4 fijo) ---------- */
function monthKeyOf(date = new Date()) {
  return new Date(date.getTime() - 4 * 3600 * 1000).toISOString().slice(0, 7);
}
function prevMonthKey(date = new Date()) {
  const [y, m] = monthKeyOf(date).split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return d.toISOString().slice(0, 7);
}
function isValidMonthKey(s) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || ""))) return false;
  const y = Number(String(s).slice(0, 4));
  return y >= 2020 && y <= 2100;
}
/* Rango UTC [from, to) del mes calendario en La Paz. */
function monthRange(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1, 4, 0, 0));
  const to = new Date(Date.UTC(y, m, 1, 4, 0, 0));
  const fmt = (d) => d.toISOString().slice(0, 19).replace("T", " ");
  return { from: fmt(from), to: fmt(to) };
}
function monthLabel(monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  return MESES[m - 1] + " de " + y;
}
function platLabel(p) {
  if (p === "android") return "Android";
  if (p === "ios") return "iOS";
  if (p === "web") return "Web";
  return "sin dato";
}
function money(n) {
  return "$" + (Math.round((Number(n) || 0) * 100) / 100).toFixed(2);
}
async function tableExists(name) {
  try {
    const r = await db.get(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", name);
    return !!r;
  } catch (e) { return false; }
}
async function safeAll(sql, ...args) {
  try { return await db.all(sql, ...args); } catch (e) { return []; }
}
async function safeGet(sql, ...args) {
  try { return await db.get(sql, ...args); } catch (e) { return null; }
}

/* ---------- registro de eventos sospechosos ---------- */
async function logSecurityEvent(eventType, opts = {}) {
  try {
    await db.run(
      `INSERT INTO security_events (event_type, ip, email, user_id, detail)
       VALUES (?, ?, ?, ?, ?)`,
      String(eventType).slice(0, 60),
      opts.ip ? String(opts.ip).slice(0, 64) : null,
      opts.email ? String(opts.email).slice(0, 200) : null,
      opts.userId || null,
      opts.detail ? String(opts.detail).slice(0, 300) : null);
  } catch (e) { /* tabla aún no migrada: nunca romper el flujo */ }
}

/* ---------- recolección mensual ---------- */
async function collectMonthly(monthKey) {
  if (!isValidMonthKey(monthKey)) throw new Error("Mes inválido (YYYY-MM)");
  const { from, to } = monthRange(monthKey);

  const [nuevos, porPais, porPaisNuevos, porPlataforma, porPlataformaNuevos,
    ciudades, pagosRv, pagosPlay, cancelaciones, eventosSeg, ipsBloq,
    violaciones, totalUsuarios, conPlan] = await Promise.all([
    safeAll(
      `SELECT id, name, email, country, city, platform, created_at, subscribed, plan_type
       FROM users WHERE is_admin != 1 AND created_at >= ? AND created_at < ?
       ORDER BY created_at ASC`, from, to),
    safeAll(
      `SELECT COALESCE(NULLIF(TRIM(country), ''), 'sin dato') AS pais, COUNT(*) AS n
       FROM users WHERE is_admin != 1 AND deleted_at IS NULL
       GROUP BY pais ORDER BY n DESC, pais ASC`),
    safeAll(
      `SELECT COALESCE(NULLIF(TRIM(country), ''), 'sin dato') AS pais, COUNT(*) AS n
       FROM users WHERE is_admin != 1 AND created_at >= ? AND created_at < ?
       GROUP BY pais ORDER BY n DESC, pais ASC`, from, to),
    safeAll(
      `SELECT COALESCE(NULLIF(TRIM(platform), ''), 'sin dato') AS plataforma, COUNT(*) AS n
       FROM users WHERE is_admin != 1 AND deleted_at IS NULL
       GROUP BY plataforma ORDER BY n DESC`),
    safeAll(
      `SELECT COALESCE(NULLIF(TRIM(platform), ''), 'sin dato') AS plataforma, COUNT(*) AS n
       FROM users WHERE is_admin != 1 AND created_at >= ? AND created_at < ?
       GROUP BY plataforma ORDER BY n DESC`, from, to),
    safeAll(
      `SELECT city AS ciudad, COALESCE(NULLIF(TRIM(country), ''), 'sin dato') AS pais, COUNT(*) AS n
       FROM users WHERE is_admin != 1 AND deleted_at IS NULL
         AND city IS NOT NULL AND TRIM(city) != ''
       GROUP BY ciudad, pais ORDER BY n DESC, ciudad ASC LIMIT 20`),
    safeAll(
      `SELECT p.amount_usd, p.pack_credits, p.created_at, u.name, u.email, u.country, u.platform
       FROM credit_purchases p JOIN users u ON u.id = p.user_id
       WHERE p.status = 'completed' AND p.paypal_order_id NOT LIKE 'BONO-%'
         AND p.created_at >= ? AND p.created_at < ?
       ORDER BY p.created_at ASC`, from, to),
    safeAll(
      `SELECT p.amount_usd, p.product_id, p.kind, p.created_at, u.name, u.email, u.country, u.platform
       FROM play_purchases p JOIN users u ON u.id = p.user_id
       WHERE p.status = 'granted' AND p.created_at >= ? AND p.created_at < ?
       ORDER BY p.created_at ASC`, from, to),
    safeAll(
      `SELECT name, email, plan_type, source, reason, status, created_at
       FROM subscription_cancellations
       WHERE created_at >= ? AND created_at < ? ORDER BY created_at ASC`, from, to),
    safeAll(
      `SELECT event_type, COUNT(*) AS n FROM security_events
       WHERE created_at >= ? AND created_at < ?
       GROUP BY event_type ORDER BY n DESC`, from, to),
    safeAll(
      `SELECT ip, reason, blocked_by, blocked_at FROM blocked_ips
       WHERE blocked_at >= ? AND blocked_at < ? ORDER BY blocked_at ASC`, from, to),
    safeAll(
      `SELECT v.violation_type, v.created_at, u.name, u.email
       FROM chat_violations v JOIN users u ON u.id = v.user_id
       WHERE v.created_at >= ? AND v.created_at < ? ORDER BY v.created_at ASC`, from, to),
    safeGet("SELECT COUNT(*) AS n FROM users WHERE is_admin != 1 AND deleted_at IS NULL"),
    safeGet("SELECT COUNT(*) AS n FROM users WHERE is_admin != 1 AND deleted_at IS NULL AND subscribed = 1"),
  ]);

  const pagos = [
    ...pagosRv.map((p) => ({
      fecha: p.created_at, nombre: p.name, email: p.email, pais: p.country,
      plataforma: p.platform, concepto: "Pack " + p.pack_credits + " RV (PayPal)",
      monto: Number(p.amount_usd) || 0,
    })),
    ...pagosPlay.map((p) => ({
      fecha: p.created_at, nombre: p.name, email: p.email, pais: p.country,
      plataforma: p.platform || "android",
      concepto: p.product_id + (p.kind === "rv" ? " (pack RV, Google Play)" : " (suscripción, Google Play)"),
      monto: Number(p.amount_usd) || 0,
    })),
  ].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const ingreso = pagos.reduce((a, p) => a + p.monto, 0);
  const pagaron = new Set(pagos.map((p) => String(p.email || "").toLowerCase())).size;

  return {
    monthKey, label: monthLabel(monthKey), from, to,
    totalUsuarios: totalUsuarios ? Number(totalUsuarios.n) : 0,
    conPlan: conPlan ? Number(conPlan.n) : 0,
    nuevos, porPais, porPaisNuevos, porPlataforma, porPlataformaNuevos,
    ciudades, pagos, ingreso, pagaron, cancelaciones,
    eventosSeg, ipsBloq, violaciones,
  };
}

function monthlySections(d) {
  const platLine = (rows) => rows.map((r) =>
    platLabel(r.plataforma) + ": " + r.n).join(" · ") || "sin dato";
  const topPais = d.porPais[0];
  const topCiudad = d.ciudades[0];
  return [
    {
      titulo: "Usuarios nuevos del mes (" + d.nuevos.length + ")",
      lineas: d.nuevos.map((u) =>
        fmtFechaAbs(u.created_at) + " — " + (u.name || "—") + " <" + u.email + "> · " +
        (u.country || "sin dato") + (u.city ? ", " + u.city : "") + " · " + platLabel(u.platform) +
        (u.subscribed === 1 ? " · con plan (" + (u.plan_type || "?") + ")" : "")),
    },
    {
      titulo: "Registrados por país (total actual)",
      lineas: d.porPais.map((r) => r.pais + ": " + r.n),
    },
    {
      titulo: "Nuevos del mes por país",
      lineas: d.porPaisNuevos.map((r) => r.pais + ": " + r.n),
    },
    {
      titulo: "Plataforma (web / Android / iOS)",
      lineas: [
        "Total actual: " + platLine(d.porPlataforma),
        "Nuevos del mes: " + platLine(d.porPlataformaNuevos),
        "Nota: «sin dato» son registros viejos sin plataforma guardada.",
      ],
    },
    {
      titulo: "Dónde hay más público",
      lineas: [
        topPais ? "País con más usuarios: " + topPais.pais + " (" + topPais.n + ")" : "Sin datos de país todavía.",
        topCiudad
          ? "Ciudad con más usuarios: " + topCiudad.ciudad + ", " + topCiudad.pais + " (" + topCiudad.n + ")"
          : "Sin datos de ciudad todavía (la ciudad se guarda de forma aproximada por la IP del ingreso; si falta, no se inventa).",
        ...d.ciudades.map((c) => c.ciudad + ", " + c.pais + ": " + c.n),
        "Para captar ciudad sin rastreadores invasivos: se usa solo la ubicación aproximada de la IP al entrar (ya activa) y el país elegido al registrarse; no se guarda GPS ni historial de ubicaciones.",
      ],
    },
    {
      titulo: "Quiénes pagaron (" + d.pagaron + " persona(s), " + d.pagos.length + " pago(s))",
      lineas: [
        ...d.pagos.map((p) =>
          fmtFechaAbs(p.fecha) + " — " + (p.nombre || "—") + " <" + p.email + "> · " +
          (p.pais || "sin dato") + " · " + platLabel(p.plataforma) + " · " +
          p.concepto + " · " + money(p.monto)),
        "Total que entró (registrado en la base): " + money(d.ingreso),
        "Nota: el cobro recurrente de suscripción PayPal no guarda el monto en la base y las compras de App Store aún no tienen backend; ese dinero puede no estar en este total. Lo de Google Play y packs RV sí está registrado.",
      ],
    },
    {
      titulo: "Quiénes cancelaron (" + d.cancelaciones.length + ")",
      lineas: d.cancelaciones.map((c) =>
        fmtFechaAbs(c.created_at) + " — " + (c.name || "—") + " <" + c.email + "> · plan " +
        (c.plan_type || "—") + " · origen " + c.source + " · estado " + c.status +
        (c.reason ? " · motivo: " + c.reason : "")),
    },
    {
      titulo: "Actividades sospechosas",
      lineas: [
        ...(d.eventosSeg.length
          ? d.eventosSeg.map((e) => e.event_type + ": " + e.n + " vez/veces")
          : ["Sin eventos de seguridad registrados en el mes (el historial de logins fallidos, bloqueos y webhooks rechazados se guarda desde el 23 de diciembre de 2026; antes no existía)."]),
        ...d.ipsBloq.map((b) =>
          fmtFechaAbs(b.blocked_at) + " — IP bloqueada " + b.ip + " (" + b.blocked_by + "): " + (b.reason || "—")),
        ...d.violaciones.map((v) =>
          fmtFechaAbs(v.created_at) + " — Violación de chat (" + v.violation_type + "): " +
          (v.name || "—") + " <" + v.email + ">"),
      ],
    },
  ];
}

async function buildMonthlyPdf(monthKey, opts = {}) {
  const d = await collectMonthly(monthKey);
  const buf = await buildSectionsPdf({
    title: "Reporte mensual — " + d.label,
    subtitle: "Actividades de Reaviva tu Fe: web, Android e iOS (America/La_Paz)",
    compress: opts.compress,
    summary: [
      { etiqueta: "Usuarios registrados (total actual)", valor: d.totalUsuarios },
      { etiqueta: "Con plan pagado (actual)", valor: d.conPlan },
      { etiqueta: "Usuarios nuevos en " + d.label, valor: d.nuevos.length },
      { etiqueta: "Personas que pagaron", valor: d.pagaron },
      { etiqueta: "Dinero que entró (registrado)", valor: money(d.ingreso) },
      { etiqueta: "Cancelaciones", valor: d.cancelaciones.length },
      { etiqueta: "IPs bloqueadas en el mes", valor: d.ipsBloq.length },
    ],
    sections: monthlySections(d),
  });
  return { data: d, buf, filename: "reaviva-reporte-mensual-" + monthKey + ".pdf" };
}

/* ---------- guardar + enviar un PDF a Georges ---------- */
async function storeAndEmailPdf({ kind, periodKey, uniqueKey, title, filename, buf, summary, sender, subject, intro }) {
  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  let rowId = null;
  if (uniqueKey) {
    const existing = await db.get(
      "SELECT id, email_status FROM admin_pdf_reports WHERE unique_key = ?", uniqueKey);
    if (existing && existing.email_status === "sent") {
      return { skipped: true, reason: "ya-enviado", id: existing.id };
    }
    if (existing) {
      rowId = existing.id;
      await db.run(
        `UPDATE admin_pdf_reports SET title = ?, filename = ?, pdf_base64 = ?,
           pdf_bytes = ?, pdf_sha256 = ?, summary_json = ?, email_status = 'pending'
         WHERE id = ?`,
        title, filename, buf.toString("base64"), buf.length, sha,
        JSON.stringify(summary || {}), rowId);
    }
  }
  if (!rowId) {
    const r = await db.run(
      `INSERT INTO admin_pdf_reports
         (kind, period_key, unique_key, title, filename, recipient,
          email_status, pdf_base64, pdf_bytes, pdf_sha256, summary_json)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
      kind, periodKey || null, uniqueKey || null, title, filename, ADMIN_EMAIL,
      buf.toString("base64"), buf.length, sha, JSON.stringify(summary || {}));
    rowId = Number(r.lastInsertRowid);
  }
  const send = sender || sendEmail;
  /* Envío a cada destinatario por separado: basta que al menos uno
   * reciba para dar el envío por bueno (el guardián de borrado no se
   * bloquea si un correo falla y el otro llega); el detalle por
   * destinatario queda registrado en email_detail. */
  const resultados = [];
  for (const destino of ADMIN_EMAILS) {
    let r;
    try {
      r = await send({
        to: destino,
      subject,
      html: "<p>Hola Georges,</p><p>" + intro + "</p>" +
        "<p>El PDF va adjunto y también quedó guardado en tu panel admin " +
        "(Reportes → Historial de PDF automáticos) por si necesitas descargarlo otra vez.</p>" +
        "<p>Reaviva tu Fe</p>",
        attachments: [{ filename, content: buf.toString("base64") }],
      });
    } catch (e) {
      r = { sent: false, reason: e.message };
    }
    resultados.push({ to: destino, sent: !!(r && r.sent),
      detail: (r && (r.id || r.reason)) || "" });
  }
  const sent = resultados.some((r) => r.sent);
  const result = { sent, id: resultados.map((r) =>
      r.to + ": " + (r.sent ? "enviado" : "falló") +
      (r.detail ? " (" + r.detail + ")" : "")).join("; "),
    reason: sent ? null : "falló en todos los destinatarios" };
  await db.run(
    `UPDATE admin_pdf_reports SET email_status = ?, email_detail = ?,
       sent_at = CASE WHEN ? = 1 THEN datetime('now') ELSE sent_at END
     WHERE id = ?`,
    sent ? "sent" : "failed",
    sent ? String(result.id || "enviado") : String((result && result.reason) || "falló"),
    sent ? 1 : 0, rowId);
  return { skipped: false, id: rowId, sent, reason: sent ? null : (result && result.reason) || "falló" };
}

/* Envío mensual. source 'auto' = una sola vez por mes (unique_key);
 * 'manual' = botón del panel, genera y envía de nuevo cuando quiera. */
async function sendMonthlyReport(opts = {}) {
  const monthKey = opts.monthKey || prevMonthKey(opts.now || new Date());
  const source = opts.source === "manual" ? "manual" : "auto";
  if (source === "auto") {
    const existing = await db.get(
      "SELECT id FROM admin_pdf_reports WHERE unique_key = ? AND email_status = 'sent'",
      "monthly:" + monthKey);
    if (existing) return { skipped: true, reason: "ya-enviado", monthKey, id: existing.id };
  }
  const { data, buf, filename } = await buildMonthlyPdf(monthKey, opts);
  const r = await storeAndEmailPdf({
    kind: source === "manual" ? "monthly_manual" : "monthly_auto",
    periodKey: monthKey,
    uniqueKey: source === "auto" ? "monthly:" + monthKey : null,
    title: "Reporte mensual — " + data.label,
    filename, buf,
    summary: {
      nuevos: data.nuevos.length, pagaron: data.pagaron,
      ingreso: Math.round(data.ingreso * 100) / 100,
      cancelaciones: data.cancelaciones.length,
      totalUsuarios: data.totalUsuarios,
    },
    sender: opts.sender,
    subject: "📄 Reaviva tu Fe — reporte mensual de " + data.label,
    intro: "Aquí está el reporte automático de <b>" + data.label + "</b>: " +
      data.nuevos.length + " usuario(s) nuevo(s), " + data.pagaron +
      " persona(s) que pagaron, " + money(data.ingreso) +
      " registrados y " + data.cancelaciones.length + " cancelación(es).",
  });
  return { ...r, monthKey };
}

/* Lo llama el cron diario existente: si el mes anterior aún no se
 * envió, lo genera y lo envía; si ya salió, no hace nada. Así el
 * cambio de mes se detecta solo y un día caído se recupera al
 * siguiente. Si el correo falla, queda 'failed' y se reintenta
 * en la próxima corrida diaria. */
async function maybeSendMonthlyReport(opts = {}) {
  try {
    return await sendMonthlyReport({ ...opts, source: "auto" });
  } catch (e) {
    console.error("[reporte-mensual] error:", e.message);
    return { skipped: false, sent: false, reason: e.message };
  }
}

/* ---------- PDF previo a borrado (guardián) ---------- */
/* Limpia un registro para el PDF: fuera contraseñas, tokens y fotos
 * en base64 (se anota su tamaño). Todo lo demás va tal cual. */
function sanitizeRecord(rec) {
  const out = {};
  for (const [k, v] of Object.entries(rec || {})) {
    if (/password|token|secret|hash/i.test(k)) { out[k] = "[oculto por seguridad]"; continue; }
    if (typeof v === "string" && v.startsWith("data:")) {
      out[k] = "[archivo/foto de " + Math.round(v.length * 3 / 4 / 1024) + " KB]";
      continue;
    }
    out[k] = v;
  }
  return out;
}

/* Genera el PDF con TODO lo que se va a borrar, lo guarda en el panel
 * y se lo envía a Georges. SOLO si el correo salió ejecuta deleteFn.
 * Si el envío falla, lanza error y NO se borra nada.
 * items: [{ tabla, registro }] o [{ titulo, lineas }]. */
async function createPreDeleteReport(opts = {}) {
  const items = Array.isArray(opts.items) ? opts.items : [];
  const reason = String(opts.reason || "Limpieza de registros");
  const sections = [{
    titulo: "Qué se va a borrar y por qué",
    lineas: [
      "Motivo: " + reason,
      "Total de registros en este PDF: " + items.length,
      "Este PDF se generó y se envió ANTES de ejecutar cualquier borrado. Si este correo no hubiera salido, el borrado no se habría hecho.",
      ...(opts.retentionDays
        ? ["Plazo de retención aplicado: " + opts.retentionDays + " días desde la eliminación de la cuenta."]
        : []),
    ],
  }];
  const byTable = new Map();
  for (const it of items) {
    const tabla = it.tabla || it.titulo || "registro";
    if (!byTable.has(tabla)) byTable.set(tabla, []);
    if (Array.isArray(it.lineas)) byTable.get(tabla).push(...it.lineas);
    else byTable.get(tabla).push(JSON.stringify(sanitizeRecord(it.registro)));
  }
  for (const [tabla, lineas] of byTable) {
    sections.push({ titulo: tabla + " (" + lineas.length + ")", lineas });
  }
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const filename = "reaviva-antes-de-borrar-" + stamp + ".pdf";
  const buf = await buildSectionsPdf({
    title: "Antes de borrar — " + reason,
    subtitle: "Todo lo que se va a borrar en esta limpieza. Nada se borró antes de enviarte este PDF.",
    compress: opts.compress,
    summary: [{ etiqueta: "Registros a borrar", valor: items.length }],
    sections,
  });
  const r = await storeAndEmailPdf({
    kind: "pre_delete",
    periodKey: null,
    uniqueKey: null,
    title: "Antes de borrar — " + reason,
    filename, buf,
    summary: { registros: items.length, motivo: reason },
    sender: opts.sender,
    subject: "🗑️ Reaviva tu Fe — PDF antes de borrar (" + items.length + " registro(s))",
    intro: "Antes de borrar nada, aquí tienes el PDF con <b>todo lo que se va a borrar</b> (" +
      items.length + " registro(s)). Motivo: " + reason + ".",
  });
  if (!r.sent) {
    throw new Error("No se envió el PDF previo a Georges (" + (r.reason || "falló") +
      "); borrado cancelado, no se borró nada.");
  }
  let deleted = null;
  if (typeof opts.deleteFn === "function") deleted = await opts.deleteFn();
  return { ...r, filename, deleted };
}

/* Limpieza de cuentas eliminadas tras el plazo que decida Georges.
 * retentionDays debe ser un entero positivo; sin plazo decidido
 * (null/0) NO hace nada. Nadie lo llama automáticamente todavía. */
async function purgeDeletedAccounts(opts = {}) {
  const days = Number(opts.retentionDays);
  if (!Number.isInteger(days) || days <= 0) {
    return { skipped: true, reason: "sin-plazo-decidido" };
  }
  const cutoff = new Date((opts.now || new Date()).getTime() - days * 86400000)
    .toISOString().slice(0, 19).replace("T", " ");
  const users = await safeAll(
    `SELECT id, name, email, deleted_email, country, city, platform,
            created_at, deleted_at, subscribed, plan_type, credits
     FROM users WHERE deleted_at IS NOT NULL AND deleted_at < ? ORDER BY deleted_at ASC`,
    cutoff);
  if (!users.length) return { skipped: true, reason: "nada-que-borrar", retentionDays: days };
  const items = [];
  const countTables = ["progress", "journal", "community_comments", "private_messages",
    "credit_purchases", "credit_spending", "subscription_cancellations"];
  for (const u of users) {
    const conteos = {};
    for (const t of countTables) {
      if (!(await tableExists(t))) continue;
      const col = t === "private_messages" ? null : "user_id";
      const row = col
        ? await safeGet("SELECT COUNT(*) AS n FROM " + t + " WHERE user_id = ?", u.id)
        : await safeGet(
          "SELECT COUNT(*) AS n FROM private_messages WHERE from_user_id = ? OR to_user_id = ?",
          u.id, u.id);
      conteos[t] = row ? Number(row.n) : 0;
    }
    items.push({ tabla: "users (cuenta eliminada)", registro: { ...u, registros_relacionados: conteos } });
  }
  const ids = users.map((u) => u.id);
  return createPreDeleteReport({
    reason: "Borrado permanente de cuentas eliminadas hace más de " + days + " días",
    retentionDays: days,
    items,
    sender: opts.sender,
    compress: opts.compress,
    deleteFn: async () => {
      let n = 0;
      for (const id of ids) {
        const r = await db.run("DELETE FROM users WHERE id = ? AND deleted_at IS NOT NULL", id);
        n += r.changes || 0;
      }
      return { cuentasBorradas: n };
    },
  });
}

module.exports = {
  ADMIN_EMAIL, ADMIN_EMAILS,
  monthKeyOf, prevMonthKey, isValidMonthKey, monthLabel,
  logSecurityEvent,
  collectMonthly, buildMonthlyPdf, sendMonthlyReport, maybeSendMonthlyReport,
  createPreDeleteReport, purgeDeletedAccounts, sanitizeRecord,
};
