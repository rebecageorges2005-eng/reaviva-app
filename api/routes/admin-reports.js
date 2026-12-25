/* Reaviva API — reportes de admin + correo masivo (30 nov 2026).
 *
 * Pedido de Georges:
 *   - Reporte de descargas por plataforma (Android vs iOS, y web/sin datos).
 *   - Reporte de actividad en PDF por semana/mes/año, con logo + "Reaviva"
 *     arriba y "ING Georges Myson Jean Baptiste" al pie de CADA hoja.
 *   - Reporte individual por usuario y por conversación, con fecha a elegir.
 *   - Correo masivo: a todos o a elegidos, filtro por país, 23 mensajes
 *     preescritos (solo el admin los modifica), validación antes de enviar,
 *     mensaje libre, y recordatorio al admin 3 días antes de cada fecha.
 *
 * Decisiones de Georges (30 nov 15:24):
 *   - "Hora conectada" = ÚLTIMA vez que entró (users.last_login_at).
 *   - "Conversación" = DMs (private_messages) + mensajes de comunidad.
 *   - "Toda la actividad" = registro, días completados, pagos (PayPal +
 *     Play Billing), movimientos RV, mensajes, trivia y menciones.
 *     (El diario emocional NO está en esa lista: no se incluye.)
 *
 * Mapeo de actividad a tablas reales:
 *   registro        → users.created_at
 *   días            → progress (day, done_at)
 *   pagos           → credit_purchases (packs RV, PayPal y Play) +
 *                     play_purchases (suscripciones/packs de Google Play) +
 *                     paypal_subscriptions (cambios de estado del plan)
 *   RV              → credit_purchases (entradas) + credit_spending
 *                     (gastos y bonos; credits_used negativo = abono)
 *   mensajes        → community_comments + private_messages
 *   trivia          → trivia_attempts
 *   menciones       → video_mentions
 *
 * Todas las rutas exigen requireAdmin. Nada se envía sin confirmación
 * explícita del admin (POST /bulk-email/send exige confirmed: true).
 */
"use strict";

const express = require("express");
const db = require("../db");
const { ah } = db;
const { requireAdmin } = require("./admin");
const { sendEmail, unsubscribeUrl } = require("../email");
const { languageOrDefault } = require("../language");
const { buildActivityPdf, fmtFechaAbs } = require("../report-pdf");
const { upcomingTemplates, sendAdminReminders } = require("../admin-reminders");
const {
  isValidMonthKey, prevMonthKey, collectMonthly, buildMonthlyPdf,
  sendMonthlyReport, ADMIN_EMAIL,
} = require("../admin-pdf-reports");

const router = express.Router();

/* Remitente de correos masivos (inyectable en tests: el stub evita
 * llamar a Resend; en producción es el sendEmail real de email.js). */
let emailSender = sendEmail;
function setEmailSender(fn) { emailSender = fn || sendEmail; }

const MAX_RECIPIENTS = 500;
const MAX_EVENTS_PER_USER = 300;

/* ---------- helpers ---------- */

/* Normaliza un país para comparar sin tildes ni mayúsculas
 * ("México" == "mexico" == "MEXICO"). */
function normalizeCountry(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function planInfo(u, sub) {
  const planDetalle = (u && (u.plan || u.plan_type)) || null;
  if (!sub) return { plan: u && u.subscribed === 1 ? "CON PLAN" : "SIN PLAN", planDetalle };
  if (sub.status === "ACTIVE") return { plan: "CON PLAN", planDetalle };
  if (sub.status === "PAST_DUE") return { plan: "PAGO VENCIDO", planDetalle };
  if (sub.status === "CANCELLED") return { plan: "CANCELADO", planDetalle };
  return { plan: "SIN PLAN", planDetalle };
}

function fmtLastLogin(iso) {
  if (!iso) return "Nunca";
  return fmtFechaAbs(iso);
}

function isValidDateStr(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ""))) return false;
  const d = new Date(String(s) + "T12:00:00Z");
  return !isNaN(d) && d.toISOString().slice(0, 10) === String(s);
}

/* Rango UTC [from, to) de un día calendario de America/La_Paz.
 * La Paz es UTC-4 fijo (sin horario de verano): el día D en La Paz
 * es D 04:00 UTC .. D+1 04:00 UTC. */
function laPazDayRange(dateStr) {
  const start = new Date(dateStr + "T04:00:00Z");
  const end = new Date(start.getTime() + 86400000);
  const fmt = (d) => d.toISOString().slice(0, 19).replace("T", " ");
  return [fmt(start), fmt(end)];
}

/* Hoy en La Paz como "YYYY-MM-DD". */
function todayLaPaz() {
  return new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10);
}

function parsePeriod(q) {
  const p = String(q || "month").toLowerCase();
  if (p === "week" || p === "semana") return { key: "week", days: 7, label: "Semana (últimos 7 días)" };
  if (p === "year" || p === "ano" || p === "año") return { key: "year", days: 365, label: "Año (últimos 365 días)" };
  return { key: "month", days: 30, label: "Mes (últimos 30 días)" };
}

/* Rango UTC [from, to) de los últimos N días, terminando hoy (La Paz). */
function periodRange(days) {
  const today = todayLaPaz();
  const startDate = new Date(today + "T12:00:00Z");
  startDate.setUTCDate(startDate.getUTCDate() - (days - 1));
  const fromStr = startDate.toISOString().slice(0, 10);
  const [from] = laPazDayRange(fromStr);
  const [, to] = laPazDayRange(today);
  return { from, to, fromLabel: fromStr, toLabel: today };
}

/* ---------- actividad de un usuario en un rango ---------- */

async function collectUserActivity(userId, fromUtc, toUtc, opts) {
  const eventos = [];
  const resumen = { registro: null, dias: 0, pagos: 0, rv: 0, mensajes: 0, trivia: 0, menciones: 0 };
  /* fotos: incluir el data URL de las fotos de DMs y comunidad en los
   * eventos (solo lo pide el PDF de conversación: en el JSON de actividad
   * del mes no van, para no inflar la respuesta con megabytes de imágenes). */
  const conFotos = !!(opts && opts.fotos);

  /* Las 10 consultas en paralelo: en serie eran ~11 viajes seguidos a
   * Turso por usuario (~22 s para 29 usuarios); en paralelo, ~1 viaje. */
  const [u, days, packs, play, subs, spending, comm, dms, trivia, mentions] = await Promise.all([
    db.get("SELECT created_at FROM users WHERE id = ?", userId),
    db.all(
      "SELECT day, done_at FROM progress WHERE user_id = ? AND done_at >= ? AND done_at < ? ORDER BY done_at ASC"
    , userId, fromUtc, toUtc),
    db.all(
      `SELECT pack_credits, amount_usd, paypal_order_id, status, created_at
       FROM credit_purchases WHERE user_id = ? AND created_at >= ? AND created_at < ?
       ORDER BY created_at ASC`
    , userId, fromUtc, toUtc),
    db.all(
      `SELECT product_id, kind, amount_usd, status, created_at
       FROM play_purchases WHERE user_id = ? AND created_at >= ? AND created_at < ?
       ORDER BY created_at ASC`
    , userId, fromUtc, toUtc),
    db.all(
      `SELECT plan, status, next_billing_date, updated_at
       FROM paypal_subscriptions s
       WHERE s.email = (SELECT email FROM users WHERE id = ?)
         AND updated_at >= ? AND updated_at < ? ORDER BY updated_at ASC`
    , userId, fromUtc, toUtc),
    db.all(
      "SELECT credits_used, reason, created_at FROM credit_spending WHERE user_id = ? AND created_at >= ? AND created_at < ? ORDER BY created_at ASC"
    , userId, fromUtc, toUtc),
    db.all(
      "SELECT text, msg_type, photo_data, deleted_at, created_at FROM community_comments WHERE user_id = ? AND created_at >= ? AND created_at < ? ORDER BY created_at ASC"
    , userId, fromUtc, toUtc),
    db.all(
      `SELECT m.from_user_id, m.to_user_id, m.text, m.msg_type, m.file_data, m.deleted_at, m.created_at, u.name AS peer_name
       FROM private_messages m
       LEFT JOIN users u ON u.id = CASE WHEN m.from_user_id = ? THEN m.to_user_id ELSE m.from_user_id END
       WHERE (m.from_user_id = ? OR m.to_user_id = ?) AND m.created_at >= ? AND m.created_at < ?
       ORDER BY m.created_at ASC`
    , userId, userId, userId, fromUtc, toUtc),
    db.all(
      "SELECT day_key, score, correct, total, rv_earned, created_at FROM trivia_attempts WHERE user_id = ? AND created_at >= ? AND created_at < ? ORDER BY created_at ASC"
    , userId, fromUtc, toUtc),
    db.all(
      "SELECT name, status, rv_cost, created_at FROM video_mentions WHERE user_id = ? AND created_at >= ? AND created_at < ? ORDER BY created_at ASC"
    , userId, fromUtc, toUtc),
  ]);

  if (u && u.created_at >= fromUtc && u.created_at < toUtc) {
    resumen.registro = u.created_at;
    eventos.push({ fecha: u.created_at, tipo: "Registro", detalle: "Cuenta creada" });
  }

  resumen.dias = days.length;
  for (const d of days) eventos.push({ fecha: d.done_at, tipo: "Día completado", detalle: "Día " + d.day + " del programa" });

  for (const p of packs) {
    if (p.status === "completed") resumen.pagos++;
    resumen.rv++;
    eventos.push({
      fecha: p.created_at, tipo: "Compra RV",
      detalle: p.pack_credits + " RV — $" + p.amount_usd + (p.status !== "completed" ? " (" + p.status + ")" : ""),
    });
  }

  for (const p of play) {
    if (p.status === "granted") resumen.pagos++;
    eventos.push({
      fecha: p.created_at, tipo: "Pago Google Play",
      detalle: p.product_id + (p.kind === "rv" ? " (pack RV)" : " (suscripción)") +
        " — $" + (p.amount_usd || "?") + (p.status !== "granted" ? " (" + p.status + ")" : ""),
    });
  }

  for (const s of subs) {
    eventos.push({
      fecha: s.updated_at, tipo: "Suscripción PayPal",
      detalle: "Plan " + (s.plan || "?") + " — " + s.status +
        (s.next_billing_date ? " (próximo cobro " + String(s.next_billing_date).slice(0, 10) + ")" : ""),
    });
  }

  for (const s of spending) {
    resumen.rv++;
    const n = Number(s.credits_used) || 0;
    eventos.push({
      fecha: s.created_at, tipo: "RV",
      detalle: (n < 0 ? "Abono " + (-n) + " RV" : "Gasto " + n + " RV") + " — " + (s.reason || ""),
    });
  }

  for (const c of comm) {
    resumen.mensajes++;
    eventos.push({
      fecha: c.created_at, tipo: "Mensaje comunidad",
      detalle: (c.msg_type === "photo" ? "Foto publicada" : String(c.text || "").slice(0, 120)) +
        (c.deleted_at ? " · 🗑️ Eliminado el " + fmtFechaAbs(c.deleted_at) : ""),
      ...(conFotos && c.msg_type === "photo" && c.photo_data ? { foto: c.photo_data } : {}),
    });
  }

  for (const m of dms) {
    resumen.mensajes++;
    const peer = m.peer_name || "usuario";
    const esFoto = m.msg_type === "photo";
    eventos.push({
      fecha: m.created_at,
      tipo: m.from_user_id === userId ? "DM enviado" : "DM recibido",
      detalle: (m.from_user_id === userId ? "a " : "de ") + peer + ": " + (esFoto ? "📷 Foto" : String(m.text || "").slice(0, 120)) +
        (m.deleted_at ? " · 🗑️ Eliminado el " + fmtFechaAbs(m.deleted_at) : ""),
      ...(conFotos && esFoto && m.file_data ? { foto: m.file_data } : {}),
    });
  }

  resumen.trivia = trivia.length;
  for (const t of trivia) {
    eventos.push({
      fecha: t.created_at, tipo: "Trivia",
      detalle: "Puntaje " + t.score + " (" + t.correct + "/" + t.total + ")" +
        (t.rv_earned ? " — ganó " + t.rv_earned + " RV" : ""),
    });
  }

  resumen.menciones = mentions.length;
  for (const m of mentions) {
    eventos.push({
      fecha: m.created_at, tipo: "Mención en video",
      detalle: (m.name || "") + " — " + m.status + " (" + m.rv_cost + " RV)",
    });
  }

  eventos.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const truncado = eventos.length > MAX_EVENTS_PER_USER;
  return { resumen, eventos: truncado ? eventos.slice(0, MAX_EVENTS_PER_USER) : eventos, truncado };
}

/* Bloque de usuario para JSON y PDF. opts.fotos: incluir las fotos de
 * DMs y comunidad en los eventos (solo el PDF de conversación lo pide). */
async function userBlock(row, fromUtc, toUtc, opts) {
  const [sub, act] = await Promise.all([
    db.get("SELECT plan, status FROM paypal_subscriptions WHERE email = ?", String(row.email || "").toLowerCase()),
    collectUserActivity(row.id, fromUtc, toUtc, opts),
  ]);
  const info = planInfo(row, sub);
  return {
    id: row.id,
    nombre: row.name,
    email: row.email,
    plan: info.plan,
    planDetalle: info.planDetalle,
    ultimaConexion: row.last_login_at || null,
    ultimaConexionTexto: fmtLastLogin(row.last_login_at),
    pais: row.country || null,
    plataforma: row.platform || null,
    plataformaTexto: row.platform ? row.platform : "Sin datos",
    registrado: row.created_at,
    resumen: act.resumen,
    eventos: act.eventos,
    eventosTruncados: act.truncado,
  };
}

/* ---------- reportes ---------- */

/* GET /api/admin/reports/platforms → conteos + lista por usuario. */
router.get("/reports/platforms", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    "SELECT id, name, email, country, platform, last_login_at, created_at FROM users WHERE is_admin != 1 ORDER BY created_at DESC"
  );
  const counts = { android: 0, ios: 0, web: 0, unknown: 0 };
  for (const r of rows) {
    const p = String(r.platform || "").toLowerCase();
    if (p === "android" || p === "ios" || p === "web") counts[p]++;
    else counts.unknown++;
  }
  res.json({
    counts,
    total: rows.length,
    usuarios: rows.map((r) => ({
      id: r.id,
      nombre: r.name,
      email: r.email,
      pais: r.country || null,
      plataforma: r.platform || null,
      plataformaTexto: r.platform ? r.platform : "Sin datos",
      ultimaConexion: r.last_login_at || null,
      ultimaConexionTexto: fmtLastLogin(r.last_login_at),
      registrado: r.created_at,
    })),
  });
}));

async function activityData(period) {
  const range = periodRange(period.days);
  const rows = await db.all(
    `SELECT u.id, u.name, u.email, u.country, u.platform, u.last_login_at, u.created_at,
            u.subscribed, u.plan_type, s.plan, s.status
     FROM users u
     LEFT JOIN paypal_subscriptions s ON s.email = u.email
     WHERE u.is_admin != 1
     ORDER BY u.created_at DESC`
  );
  const usuarios = [];
  const totales = { usuarios: rows.length, conPlan: 0, dias: 0, pagos: 0, rv: 0, mensajes: 0, trivia: 0, menciones: 0 };
  for (const row of rows) {
    const b = await userBlock(row, range.from, range.to);
    if (b.plan === "CON PLAN") totales.conPlan++;
    totales.dias += b.resumen.dias;
    totales.pagos += b.resumen.pagos;
    totales.rv += b.resumen.rv;
    totales.trivia += b.resumen.trivia;
    totales.menciones += b.resumen.menciones;
    usuarios.push(b);
  }
  /* Mensajes del agregado: cada mensaje cuenta UNA vez. (En el resumen
   * individual de cada usuario, un DM cuenta para los dos participantes
   * — enviado para uno y recibido para el otro — así que la suma de los
   * bloques por usuario es mayor que este total; es correcto en ambos.) */
  const commN = await db.get("SELECT COUNT(*) AS n FROM community_comments WHERE created_at >= ? AND created_at < ?", range.from, range.to);
  const dmN = await db.get("SELECT COUNT(*) AS n FROM private_messages WHERE created_at >= ? AND created_at < ?", range.from, range.to);
  totales.mensajes = (commN?.n || 0) + (dmN?.n || 0);
  return {
    periodo: period.key,
    periodoLabel: period.label,
    desde: range.fromLabel,
    hasta: range.toLabel,
    generado: new Date().toISOString().slice(0, 19).replace("T", " "),
    totales,
    usuarios,
  };
}

/* GET /api/admin/reports/activity?period=week|month|year → datos (vista previa). */
router.get("/reports/activity", requireAdmin, ah(async (req, res) => {
  const period = parsePeriod(req.query.period);
  res.json(await activityData(period));
}));

/* GET /api/admin/reports/activity.pdf?period=week|month|year → PDF. */
router.get("/reports/activity.pdf", requireAdmin, ah(async (req, res) => {
  const period = parsePeriod(req.query.period);
  const data = await activityData(period);
  const buf = await buildActivityPdf({
    title: "Reporte de actividad — " + data.periodoLabel,
    subtitle: "Período: " + data.desde + " — " + data.hasta + " (America/La_Paz)",
    generatedAt: data.generado,
    summary: [
      { etiqueta: "Usuarios registrados", valor: data.totales.usuarios },
      { etiqueta: "Con plan pagado", valor: data.totales.conPlan },
      { etiqueta: "Días completados", valor: data.totales.dias },
      { etiqueta: "Pagos", valor: data.totales.pagos },
      { etiqueta: "Movimientos RV", valor: data.totales.rv },
      { etiqueta: "Mensajes (comunidad + DMs)", valor: data.totales.mensajes },
      { etiqueta: "Partidas de trivia", valor: data.totales.trivia },
      { etiqueta: "Menciones en video", valor: data.totales.menciones },
    ],
    users: data.usuarios,
  });
  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", `attachment; filename="reaviva-actividad-${data.periodo}-${data.hasta}.pdf"`);
  res.send(buf);
}));

/* GET /api/admin/reports/user/:id.pdf?date=YYYY-MM-DD → reporte individual (PDF). */
router.get("/reports/user/:id.pdf", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const date = String(req.query.date || todayLaPaz());
  if (!isValidDateStr(date)) return res.status(400).json({ error: "Fecha inválida (YYYY-MM-DD)" });
  const row = await db.get(
    `SELECT u.id, u.name, u.email, u.country, u.platform, u.last_login_at, u.created_at,
            u.subscribed, u.plan_type, s.plan, s.status
     FROM users u LEFT JOIN paypal_subscriptions s ON s.email = u.email
     WHERE u.id = ?`
  , id);
  if (!row) return res.status(404).json({ error: "Usuario no encontrado" });
  const [from, to] = laPazDayRange(date);
  const b = await userBlock(row, from, to);
  const buf = await buildActivityPdf({
    title: "Reporte individual — " + (b.nombre || b.email),
    subtitle: "Fecha: " + date + " (America/La_Paz)",
    generatedAt: new Date().toISOString().slice(0, 19).replace("T", " "),
    summary: [
      { etiqueta: "Días completados", valor: b.resumen.dias },
      { etiqueta: "Pagos", valor: b.resumen.pagos },
      { etiqueta: "Movimientos RV", valor: b.resumen.rv },
      { etiqueta: "Mensajes (comunidad + DMs)", valor: b.resumen.mensajes },
      { etiqueta: "Partidas de trivia", valor: b.resumen.trivia },
      { etiqueta: "Menciones en video", valor: b.resumen.menciones },
    ],
    users: [b],
  });
  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", `attachment; filename="reaviva-usuario-${id}-${date}.pdf"`);
  res.send(buf);
}));

/* GET /api/admin/reports/user/:id?date=YYYY-MM-DD → reporte individual (JSON). */
router.get("/reports/user/:id", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const date = String(req.query.date || todayLaPaz());
  if (!isValidDateStr(date)) return res.status(400).json({ error: "Fecha inválida (YYYY-MM-DD)" });
  const row = await db.get(
    `SELECT u.id, u.name, u.email, u.country, u.platform, u.last_login_at, u.created_at,
            u.subscribed, u.plan_type, s.plan, s.status
     FROM users u LEFT JOIN paypal_subscriptions s ON s.email = u.email
     WHERE u.id = ?`
  , id);
  if (!row) return res.status(404).json({ error: "Usuario no encontrado" });
  const [from, to] = laPazDayRange(date);
  const b = await userBlock(row, from, to);
  res.json({ fecha: date, usuario: b });
}));

/* GET /api/admin/reports/conversation/:id.pdf?date=YYYY-MM-DD → PDF de la conversación. */
router.get("/reports/conversation/:id.pdf", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const date = String(req.query.date || todayLaPaz());
  if (!isValidDateStr(date)) return res.status(400).json({ error: "Fecha inválida (YYYY-MM-DD)" });
  const row = await db.get(
    `SELECT u.id, u.name, u.email, u.country, u.platform, u.last_login_at, u.created_at,
            u.subscribed, u.plan_type, s.plan, s.status
     FROM users u LEFT JOIN paypal_subscriptions s ON s.email = u.email
     WHERE u.id = ?`
  , id);
  if (!row) return res.status(404).json({ error: "Usuario no encontrado" });
  const [from, to] = laPazDayRange(date);
  const b = await userBlock(row, from, to, { fotos: true });
  // Solo eventos de conversación (DMs + comunidad) para este PDF.
  const convEventos = b.eventos.filter((e) =>
    e.tipo === "DM enviado" || e.tipo === "DM recibido" || e.tipo === "Mensaje comunidad");
  const buf = await buildActivityPdf({
    title: "Reporte de conversación — " + (b.nombre || b.email),
    subtitle: "Fecha: " + date + " (America/La_Paz) — DMs y mensajes de comunidad",
    generatedAt: new Date().toISOString().slice(0, 19).replace("T", " "),
    summary: [{ etiqueta: "Mensajes ese día", valor: convEventos.length }],
    users: [{ ...b, eventos: convEventos }],
  });
  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", `attachment; filename="reaviva-conversacion-${id}-${date}.pdf"`);
  res.send(buf);
}));

/* GET /api/admin/reports/conversation/:id?date=YYYY-MM-DD → DMs + comunidad de ese día (JSON). */
router.get("/reports/conversation/:id", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const date = String(req.query.date || todayLaPaz());
  if (!isValidDateStr(date)) return res.status(400).json({ error: "Fecha inválida (YYYY-MM-DD)" });
  const u = await db.get("SELECT id, name, email FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  const [from, to] = laPazDayRange(date);

  const comm = await db.all(
    "SELECT text, msg_type, photo_data, deleted_at, created_at FROM community_comments WHERE user_id = ? AND created_at >= ? AND created_at < ? ORDER BY created_at ASC"
  , id, from, to);

  const peers = await db.all(
      `SELECT DISTINCT other.id, other.name, other.email
       FROM (
         SELECT to_user_id AS oid FROM private_messages WHERE from_user_id = ? AND created_at >= ? AND created_at < ?
         UNION
         SELECT from_user_id AS oid FROM private_messages WHERE to_user_id = ? AND created_at >= ? AND created_at < ?
       ) x
       JOIN users other ON other.id = x.oid
       ORDER BY other.name`
    , id, from, to, id, from, to);
  const conversaciones = [];
  for (const p of peers) {
    const msgs = await db.all(
        `SELECT id, from_user_id, text, msg_type, file_data, deleted_at, created_at
         FROM private_messages
         WHERE ((from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?))
           AND created_at >= ? AND created_at < ?
         ORDER BY created_at ASC, id ASC`
      , id, p.id, p.id, id, from, to);
    conversaciones.push({
      contraparteId: p.id,
      contraparte: p.name || p.email,
      email: p.email,
      total: msgs.length,
      mensajes: msgs.map((m) => ({
        id: m.id,
        de: m.from_user_id === id ? "usuario" : "contraparte",
        texto: m.text,
        tipo: m.msg_type || "text",
        foto: m.msg_type === "photo" ? (m.file_data || null) : null,
        eliminadoEl: m.deleted_at ? fmtFechaAbs(m.deleted_at) : null,
        fecha: m.created_at,
      })),
    });
  }
  res.json({
    fecha: date,
    usuario: { id: u.id, nombre: u.name, email: u.email },
    comunidad: comm.map((c) => ({
      texto: c.msg_type === "photo" ? "Foto publicada" : (c.text || ""),
      tipo: c.msg_type || "text",
      foto: c.msg_type === "photo" ? (c.photo_data || null) : null,
      eliminadoEl: c.deleted_at ? fmtFechaAbs(c.deleted_at) : null,
      fecha: c.created_at,
    })),
    conversaciones,
    totalMensajes: comm.length + conversaciones.reduce((a, c) => a + c.total, 0),
  });
}));

/* ---------- plantillas de mensajes preescritos ---------- */

/* GET /api/admin/message-templates → las 23 plantillas (general primero, luego por país y fecha). */
router.get("/message-templates", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    "SELECT id, occasion_key, occasion, country, month, day, day_rule, subject, body, updated_at FROM admin_message_templates"
  );
  const { nextOccurrence } = require("../admin-reminders");
  const ref = todayLaPaz();
  const withDate = rows.map((t) => ({ ...t, nextDate: nextOccurrence(t, ref) }));
  withDate.sort((a, b) => {
    const ga = a.country ? 1 : 0, gb = b.country ? 1 : 0;
    if (ga !== gb) return ga - gb;
    if ((a.country || "") !== (b.country || "")) return String(a.country || "").localeCompare(String(b.country || ""));
    return String(a.nextDate || "").localeCompare(String(b.nextDate || ""));
  });
  res.json({ templates: withDate });
}));

/* PUT /api/admin/message-templates/:id → editar asunto y/o cuerpo (solo admin). */
router.put("/message-templates/:id", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const subject = String(req.body?.subject ?? "").trim();
  const body = String(req.body?.body ?? "").trim();
  if (subject !== "" && (subject.length < 3 || subject.length > 200))
    return res.status(400).json({ error: "El asunto debe tener entre 3 y 200 caracteres" });
  if (body !== "" && (body.length < 10 || body.length > 8000))
    return res.status(400).json({ error: "El mensaje debe tener entre 10 y 8000 caracteres" });
  if (subject === "" && body === "")
    return res.status(400).json({ error: "Nada que cambiar" });
  const t = await db.get("SELECT id FROM admin_message_templates WHERE id = ?", id);
  if (!t) return res.status(404).json({ error: "Plantilla no encontrada" });
  if (subject !== "" && body !== "") {
    await db.run("UPDATE admin_message_templates SET subject = ?, body = ?, updated_at = datetime('now') WHERE id = ?", subject, body, id);
  } else if (subject !== "") {
    await db.run("UPDATE admin_message_templates SET subject = ?, updated_at = datetime('now') WHERE id = ?", subject, id);
  } else {
    await db.run("UPDATE admin_message_templates SET body = ?, updated_at = datetime('now') WHERE id = ?", body, id);
  }
  const row = await db.get("SELECT id, occasion_key, occasion, country, month, day, day_rule, subject, body, updated_at FROM admin_message_templates WHERE id = ?", id);
  res.json({ ok: true, template: row });
}));

/* GET /api/admin/message-templates/upcoming?days=3 → ocasiones en los próximos N días. */
router.get("/message-templates/upcoming", requireAdmin, ah(async (req, res) => {
  const days = Math.max(0, Math.min(30, Number(req.query.days) || 3));
  const list = await upcomingTemplates(days);
  res.json({
    days,
    upcoming: list.map((x) => ({
      id: x.template.id,
      occasion: x.template.occasion,
      country: x.template.country,
      subject: x.template.subject,
      date: x.date,
      daysUntil: x.daysUntil,
    })),
  });
}));

/* POST /api/admin/message-templates/remind → manda AHORA el correo de
 * recordatorio al admin por las ocasiones próximas (lo usa el cron
 * diario; el admin también puede dispararlo a mano desde el panel). */
router.post("/message-templates/remind", requireAdmin, ah(async (req, res) => {
  res.json(await sendAdminReminders());
}));

/* ---------- correo masivo ---------- */

/* Resuelve los destinatarios según el modo elegido.
 * mode: 'all' | 'country' | 'selected'. Siempre excluye al admin, a
 * los baneados y a las cuentas eliminadas, y solo incluye correos con
 * formato válido.
 * DECISIÓN DE GEORGES (24 dic 2026): los saludos/plantillas del panel
 * llegan a TODOS los usuarios activos, incluidos los antiguos sin
 * consentimiento separado (marketing_opt_in): con la regla anterior
 * (23 dic) la vista previa de Navidad daba 0 destinatarios. Se sigue
 * respetando la baja de correos (email_unsubscribed_at: enlace de
 * baja o desactivación en el perfil) y cada correo lleva su enlace
 * de baja firmado + List-Unsubscribe one-click. */
const RECIPIENT_WHERE = "email_unsubscribed_at IS NULL AND deleted_at IS NULL";
async function resolveRecipients(mode, country, userIds) {
  let rows;
  if (mode === "selected") {
    const ids = Array.isArray(userIds) ? userIds.map(Number).filter((n) => n > 0) : [];
    if (!ids.length) return { users: [], total: 0, excluidos: 0 };
    const ph = ids.map(() => "?").join(",");
    rows = await db.all(
      `SELECT id, name, email, country, language FROM users WHERE id IN (${ph}) AND is_admin != 1 AND banned != 1 AND ${RECIPIENT_WHERE}`
    , ...ids);
  } else if (mode === "country") {
    const want = normalizeCountry(country);
    if (!want) return { users: [], total: 0, excluidos: 0 };
    rows = await db.all(`SELECT id, name, email, country, language FROM users WHERE is_admin != 1 AND banned != 1 AND country IS NOT NULL AND ${RECIPIENT_WHERE}`);
    rows = rows.filter((r) => normalizeCountry(r.country) === want);
  } else {
    rows = await db.all(`SELECT id, name, email, country, language FROM users WHERE is_admin != 1 AND banned != 1 AND ${RECIPIENT_WHERE}`);
  }
  const excluidos = (await db.get("SELECT COUNT(*) AS n FROM users WHERE banned = 1 AND is_admin != 1")).n || 0;
  const users = rows.filter((r) => r.email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(r.email)));
  return { users, total: users.length, excluidos };
}

function resolveContent(body) {
  return { templateId: body?.templateId != null ? Number(body.templateId) : null, subject: body?.subject, bodyText: body?.body };
}

/* Cuerpo del correo masivo (HTML cálido, marca Reaviva).
 * unsubUrl: enlace de baja firmado del destinatario (obligatorio en
 * envíos reales; en la vista previa del panel puede ir sin él).
 * IDIOMA: asunto y cuerpo son texto del admin que Georges valida tal
 * cual antes de enviar — NO se traducen automáticamente. La plantilla
 * base (lema, pie y línea de baja) sí va en el idioma del destinatario. */
function bulkEmailHtml(bodyText, unsubUrl, language) {
  const lang = languageOrDefault(language);
  const shell = {
    es: { tagline: "30 días para soltar el dolor y recuperar tu paz",
          footer: "Reaviva tu Fe — tu proceso de sanación, un día a la vez 💛",
          unsub: "Recibes este correo porque tienes una cuenta en Reaviva tu Fe. ",
          unsubLink: "Darme de baja" },
    en: { tagline: "30 days to let go of the pain and recover your peace",
          footer: "Reaviva tu Fe — your healing journey, one day at a time 💛",
          unsub: "You're receiving this email because you have a Reaviva tu Fe account. ",
          unsubLink: "Unsubscribe" },
    fr: { tagline: "30 jours pour lâcher la douleur et retrouver ta paix",
          footer: "Reaviva tu Fe — ton chemin de guérison, un jour à la fois 💛",
          unsub: "Tu reçois cet e-mail parce que tu as un compte Reaviva tu Fe. ",
          unsubLink: "Me désinscrire" },
    pt: { tagline: "30 dias para soltar a dor e recuperar a sua paz",
          footer: "Reaviva tu Fe — o seu processo de cura, um dia de cada vez 💛",
          unsub: "Você recebe este e-mail porque tem uma conta no Reaviva tu Fe. ",
          unsubLink: "Cancelar inscrição" },
  }[lang];
  const safe = String(bodyText || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const paras = safe.split(/\n\s*\n/).map((p) =>
    `<p style="color:#4a3728;line-height:1.65;margin:0 0 14px">${p.replace(/\n/g, "<br>")}</p>`).join("");
  return (
    `<!DOCTYPE html><html lang="${lang}"><head><meta charset="UTF-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1.0"></head>` +
    `<body style="margin:0;padding:0;background:#faf6f1;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;">` +
    `<div style="max-width:560px;margin:0 auto;padding:32px 20px;">` +
    `<div style="text-align:center;margin-bottom:24px;">` +
    `<div style="font-size:1.6rem;font-weight:800;color:#4a3728;">Reaviva tu Fe<span style="color:#c4704f;">.</span></div>` +
    `<div style="font-size:.8rem;color:#7a6252;">${shell.tagline}</div>` +
    `</div>` +
    `<div style="background:#ffffff;border-radius:20px;padding:32px 28px;box-shadow:0 4px 20px rgba(74,55,40,.08);">` +
    paras +
    `</div>` +
    `<p style="text-align:center;font-size:.75rem;color:#7a6252;margin-top:20px;">` +
    `${shell.footer}</p>` +
    (unsubUrl
      ? `<p style="text-align:center;font-size:.75rem;color:#7a6252;">${shell.unsub}` +
        `<a href="${unsubUrl}" style="color:#7a6252;text-decoration:underline;">${shell.unsubLink}</a></p>`
      : "") +
    `</div></body></html>`
  );
}

/* POST /api/admin/bulk-email/preview → vista previa SIN enviar.
 * Body: { mode, country, userIds, templateId?, subject?, body? } */
router.post("/bulk-email/preview", requireAdmin, ah(async (req, res) => {
  const b = req.body || {};
  const mode = ["all", "country", "selected"].includes(String(b.mode)) ? String(b.mode) : "all";
  const { users, total, excluidos } = await resolveRecipients(mode, b.country, b.userIds);
  let subject, bodyText, template = null;
  const c = resolveContent(b);
  if (c.templateId) {
    template = await db.get("SELECT id, occasion, country, subject, body FROM admin_message_templates WHERE id = ?", c.templateId);
    if (!template) return res.status(404).json({ error: "Plantilla no encontrada" });
    subject = c.subject !== undefined && String(c.subject).trim() !== "" ? String(c.subject).trim() : template.subject;
    bodyText = c.bodyText !== undefined && String(c.bodyText).trim() !== "" ? String(c.bodyText).trim() : template.body;
  } else {
    subject = String(c.subject || "").trim();
    bodyText = String(c.bodyText || "").trim();
    if (!subject || !bodyText)
      return res.status(400).json({ error: "Escribe el asunto y el mensaje (o elige una plantilla)" });
  }
  if (subject.length > 200 || bodyText.length > 8000)
    return res.status(400).json({ error: "Asunto o mensaje demasiado largo" });
  res.json({
    mode,
    country: mode === "country" ? String(b.country || "") : null,
    template: template ? { id: template.id, occasion: template.occasion, country: template.country } : null,
    recipientCount: total,
    excluidosBaneados: excluidos,
    recipientsPreview: users.slice(0, 10).map((u) => ({ id: u.id, nombre: u.name, email: u.email, pais: u.country || null })),
    subject,
    body: bodyText,
  });
}));

/* POST /api/admin/bulk-email/send → envía. EXIGE confirmed: true.
 * Sin confirmación explícita NO se envía nada (400). Cada envío queda
 * registrado en admin_email_log. */
router.post("/bulk-email/send", requireAdmin, ah(async (req, res) => {
  const b = req.body || {};
  if (b.confirmed !== true)
    return res.status(400).json({ error: "Confirma el envío primero: revisa la vista previa y marca la confirmación." });
  const mode = ["all", "country", "selected"].includes(String(b.mode)) ? String(b.mode) : "all";
  const { users, total } = await resolveRecipients(mode, b.country, b.userIds);
  if (!total) return res.status(400).json({ error: "No hay destinatarios para este envío" });
  if (total > MAX_RECIPIENTS)
    return res.status(400).json({ error: `Demasiados destinatarios (${total}). Máximo ${MAX_RECIPIENTS} por envío.` });
  let subject, bodyText, templateId = null;
  const c = resolveContent(b);
  if (c.templateId) {
    const template = await db.get("SELECT id, subject, body FROM admin_message_templates WHERE id = ?", c.templateId);
    if (!template) return res.status(404).json({ error: "Plantilla no encontrada" });
    templateId = template.id;
    subject = c.subject !== undefined && String(c.subject).trim() !== "" ? String(c.subject).trim() : template.subject;
    bodyText = c.bodyText !== undefined && String(c.bodyText).trim() !== "" ? String(c.bodyText).trim() : template.body;
  } else {
    subject = String(c.subject || "").trim();
    bodyText = String(c.bodyText || "").trim();
    if (!subject || !bodyText)
      return res.status(400).json({ error: "Escribe el asunto y el mensaje (o elige una plantilla)" });
  }
  if (subject.length > 200 || bodyText.length > 8000)
    return res.status(400).json({ error: "Asunto o mensaje demasiado largo" });

  let sent = 0, failed = 0;
  for (const u of users) {
    try {
      // HTML y cabeceras por destinatario: enlace de baja firmado +
      // List-Unsubscribe one-click (Gmail/Yahoo lo exigen al masivo).
      const unsub = unsubscribeUrl(u.id, u.email);
      const r = await emailSender({
        to: u.email, subject, html: bulkEmailHtml(bodyText, unsub, u.language),
        headers: {
          "List-Unsubscribe": `<${unsub}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
      if (r && r.sent) sent++;
      else failed++;
    } catch (e) {
      failed++;
    }
  }
  const log = await db.run(
    `INSERT INTO admin_email_log (template_id, subject, body, recipient_count, sent_count, failed_count, sent_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  , templateId, subject, bodyText, total, sent, failed, req.user.id);
  res.json({ ok: true, logId: Number(log.lastInsertRowid), total, sent, failed });
}));

/* GET /api/admin/bulk-email/log → últimos envíos masivos. */
router.get("/bulk-email/log", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    `SELECT l.id, l.template_id, t.occasion, t.country, l.subject, l.recipient_count,
            l.sent_count, l.failed_count, l.created_at, u.name AS enviado_por
     FROM admin_email_log l
     LEFT JOIN admin_message_templates t ON t.id = l.template_id
     LEFT JOIN users u ON u.id = l.sent_by
     ORDER BY l.id DESC LIMIT 50`
  );
  res.json({
    envios: rows.map((r) => ({
      id: r.id,
      plantilla: r.occasion ? r.occasion + (r.country ? " (" + r.country + ")" : "") : "Mensaje libre",
      asunto: r.subject,
      destinatarios: r.recipient_count,
      enviados: r.sent_count,
      fallidos: r.failed_count,
      enviadoPor: r.enviado_por || "—",
      fecha: fmtFechaAbs(r.created_at),
    })),
  });
}));

/* ---------- cancelaciones + mensajes de regreso (Georges, 23 dic 2026) ---------- */

/* GET /api/admin/cancellations → quiénes cancelaron (usuario, correo,
 * fecha, plan, origen, motivo, estado) y cuántos correos de regreso
 * van enviados a cada uno, con el último envío. */
router.get("/cancellations", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    `SELECT c.id, c.user_id, c.email, c.name, c.plan_type, c.source, c.reason,
            c.status, c.effective_until, c.winback_until, c.winback_stopped_at,
            c.winback_stop_reason, c.created_at,
            u.subscribed, u.deleted_at, u.email_unsubscribed_at,
            (SELECT COUNT(*) FROM winback_email_log w WHERE w.cancellation_id = c.id AND w.status = 'sent') AS winback_sent,
            (SELECT MAX(w.sent_at) FROM winback_email_log w WHERE w.cancellation_id = c.id AND w.status = 'sent') AS winback_last
     FROM subscription_cancellations c
     LEFT JOIN users u ON u.id = c.user_id
     ORDER BY c.id DESC LIMIT 200`);
  res.json({
    cancelaciones: rows.map((r) => ({
      id: r.id,
      usuario: r.name || "—",
      correo: r.email,
      fecha: fmtFechaAbs(r.created_at),
      plan: r.plan_type || "—",
      origen: r.source,
      motivo: r.reason || "—",
      estado: r.status,
      accesoHasta: r.effective_until || null,
      regresoHasta: r.winback_until ? fmtFechaAbs(r.winback_until) : null,
      regresoDetenido: r.winback_stopped_at ? (r.winback_stop_reason || "detenido") : null,
      correosRegreso: Number(r.winback_sent || 0),
      ultimoCorreoRegreso: r.winback_last ? fmtFechaAbs(r.winback_last) : null,
      volvio: r.subscribed === 1 && r.status === "cancelled",
    })),
  });
}));

/* POST /api/admin/winback/run → dispara ahora el envío de mensajes de
 * regreso que toquen (normalmente lo hace el cron diario existente). */
router.post("/winback/run", requireAdmin, ah(async (req, res) => {
  const { sendWinbackEmails } = require("../winback");
  const summary = await sendWinbackEmails({ dryRun: req.body?.dryRun === true });
  res.json({ ok: true, ...summary });
}));


/* ---------- PDF mensual automático + historial (Georges, 23 dic 2026) ---------- */

/* GET /api/admin/reports/monthly?month=YYYY-MM → resumen del mes (JSON). */
router.get("/reports/monthly", requireAdmin, ah(async (req, res) => {
  const month = String(req.query.month || prevMonthKey());
  if (!isValidMonthKey(month)) return res.status(400).json({ error: "Mes inválido (YYYY-MM)" });
  const d = await collectMonthly(month);
  res.json({
    month, label: d.label, totalUsuarios: d.totalUsuarios, conPlan: d.conPlan,
    nuevos: d.nuevos.length, pagaron: d.pagaron,
    ingreso: Math.round(d.ingreso * 100) / 100,
    cancelaciones: d.cancelaciones.length, ipsBloqueadas: d.ipsBloq.length,
    porPais: d.porPais, porPlataforma: d.porPlataforma,
  });
}));

/* GET /api/admin/reports/monthly.pdf?month=YYYY-MM → descarga el PDF. */
router.get("/reports/monthly.pdf", requireAdmin, ah(async (req, res) => {
  const month = String(req.query.month || prevMonthKey());
  if (!isValidMonthKey(month)) return res.status(400).json({ error: "Mes inválido (YYYY-MM)" });
  const { buf, filename } = await buildMonthlyPdf(month);
  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(buf);
}));

/* POST /api/admin/reports/monthly/send { month } → genera y envía AHORA
 * el PDF mensual a Georges (botón manual del panel). */
router.post("/reports/monthly/send", requireAdmin, ah(async (req, res) => {
  const month = String(req.body?.month || prevMonthKey());
  if (!isValidMonthKey(month)) return res.status(400).json({ error: "Mes inválido (YYYY-MM)" });
  const r = await sendMonthlyReport({ monthKey: month, source: "manual", sender: emailSender });
  res.json({ ok: !!r.sent, ...r, recipient: ADMIN_EMAIL });
}));

/* GET /api/admin/reports/pdf-history → historial de PDF automáticos
 * (mensuales y previos a borrado) con su estado de envío. */
router.get("/reports/pdf-history", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    `SELECT id, kind, period_key, title, filename, recipient, email_status,
            email_detail, pdf_bytes, summary_json, created_at, sent_at
     FROM admin_pdf_reports ORDER BY id DESC LIMIT 100`);
  res.json({
    reportes: rows.map((r) => ({
      id: r.id, tipo: r.kind, periodo: r.period_key, titulo: r.title,
      archivo: r.filename, destinatario: r.recipient,
      estado: r.email_status, detalle: r.email_detail,
      bytes: r.pdf_bytes,
      resumen: (() => { try { return JSON.parse(r.summary_json || "{}"); } catch (e) { return {}; } })(),
      generado: fmtFechaAbs(r.created_at),
      enviado: r.sent_at ? fmtFechaAbs(r.sent_at) : null,
    })),
  });
}));

/* GET /api/admin/reports/pdf-history/:id.pdf → descarga la copia guardada. */
router.get("/reports/pdf-history/:id.pdf", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const row = await db.get(
    "SELECT filename, pdf_base64 FROM admin_pdf_reports WHERE id = ?", id);
  if (!row) return res.status(404).json({ error: "Reporte no encontrado" });
  res.set("Content-Type", "application/pdf");
  res.set("Content-Disposition", `attachment; filename="${row.filename}"`);
  res.send(Buffer.from(row.pdf_base64, "base64"));
}));

module.exports = { router, setEmailSender, bulkEmailHtml };
