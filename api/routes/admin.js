/* Reaviva API — admin dashboard.
 *
 * Todas las rutas exigen is_admin === 1 (middleware requireAdmin).
 * Endpoints:
 *   GET  /api/admin/stats            → resumen general
 *   GET  /api/admin/db-size           → tamaño de la base (límite Turso 5 GB)
 *   GET  /api/admin/db-size/detail    → desglose: fotos, audios, archivos,
 *                                        textos y resto (sistema/espacio libre)
 *   GET  /api/admin/growth           → últimos 30 días (gráfico de crecimiento)
 *   GET  /api/admin/users            → lista de usuarios con su plan
 *   GET  /api/admin/users/:id        → detalle de un usuario
 *   GET  /api/admin/messages         → mensajes enviados por el admin
 *   POST /api/admin/messages         → enviar mensaje a un usuario o a todos
 *   POST /api/admin/users/:id/unmute → reactiva el chat de un usuario muteado
 *   GET  /api/admin/chat-violations   → intentos bloqueados por anti-spam
 *   GET  /api/admin/verified-domains  → lista de dominios verificados
 *   POST /api/admin/verified-domains  → agregar dominio verificado
 *   DELETE /api/admin/verified-domains/:id → quitar dominio verificado
 */
"use strict";

const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../db");
const { ah } = db;
const { requireAuth } = require("./auth");
const { isEmailConfigured, verificationUrl, sendPlanChangedEmail } = require("../email");
const { flagLevel } = require("./flags");

const router = express.Router();

/* Solo administradores. */
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.is_admin !== 1)
      return res.status(403).json({ error: "Solo administradores" });
    next();
  });
}

/* ---------- helpers ---------- */
function planLabel(row) {
  if (!row) return "SIN PLAN";
  if (row.status === "ACTIVE") return "CON PLAN";
  if (row.status === "PAST_DUE") return "PAGO VENCIDO";
  if (row.status === "CANCELLED") return "CANCELADO";
  return "SIN PLAN";
}

function fmtDay(iso) {
  if (!iso) return "—";
  const d = new Date(iso.length <= 10 ? iso + "T12:00:00" : iso);
  if (isNaN(d)) return "—";
  return d.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function fmtDateTime(iso) {
  if (!iso) return "nunca";
  const d = new Date(iso.length <= 10 ? iso + "T12:00:00" : iso.replace(" ", "T") + "Z");
  if (isNaN(d)) return "—";
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "ahora mismo";
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `hace ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD === 1) return "ayer";
  if (diffD < 7) return `hace ${diffD} días`;
  return d.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/* Fecha absoluta (para vencimientos futuros): "20/11/2026 15:57". */
function fmtFechaAbs(iso) {
  if (!iso) return null;
  const s = String(iso);
  const d = new Date(s.length <= 10 ? s + "T12:00:00" : s.replace(" ", "T") + "Z");
  if (isNaN(d)) return "—";
  return d.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/La_Paz" }) +
    " " + d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "America/La_Paz" });
}

/* ---------- GET /api/admin/stats ---------- */
router.get("/stats", requireAdmin, ah(async (req, res) => {
  const totalUsers = (await db.get("SELECT COUNT(*) AS n FROM users")).n;
  const subscribedUsers = (await db.get("SELECT COUNT(*) AS n FROM users WHERE subscribed = 1")).n;
  const trialUsers = (await db.get("SELECT COUNT(*) AS n FROM users WHERE subscribed = 0")).n;
  const onlineNow = (await db.get("SELECT COUNT(*) AS n FROM users WHERE last_seen >= datetime('now', '-5 minutes')")).n;
  const signupsToday = (await db.get("SELECT COUNT(*) AS n FROM users WHERE date(created_at) = date('now')")).n;
  const activeSubscriptions = (await db.get("SELECT COUNT(*) AS n FROM paypal_subscriptions WHERE status = 'ACTIVE'")).n;
  // Estimación de ingresos mensuales recurrentes (MRR): 4.99 mensual, 39.99/12 anual
  const plans = await db.all("SELECT plan, COUNT(*) AS n FROM paypal_subscriptions WHERE status = 'ACTIVE' GROUP BY plan");
  let mrr = 0;
  for (const p of plans) {
    if (p.plan === "monthly") mrr += p.n * 4.99;
    else if (p.plan === "yearly") mrr += p.n * (39.99 / 12);
  }

  // Países: cuántos países distintos y top 5
  const countriesCount = (await db.get("SELECT COUNT(DISTINCT country) AS n FROM users WHERE country IS NOT NULL")).n;
  const topCountries = await db.all(
      `SELECT country AS pais, country_code AS codigo, COUNT(*) AS usuarios
       FROM users
       WHERE country IS NOT NULL
       GROUP BY country, country_code
       ORDER BY usuarios DESC
       LIMIT 5`
    );

  res.json({
    totalUsers,
    subscribedUsers,
    trialUsers,
    onlineNow,
    signupsToday,
    activeSubscriptions,
    mrr: Math.round(mrr * 100) / 100,
    countriesCount,
    topCountries,
    // Chats deshabilitados (muteados por anti-spam o por bandera roja)
    mutedChats: (await db.get("SELECT COUNT(*) AS n FROM users WHERE chat_muted = 1 OR chat_disabled = 1")).n,
    // Usuarios con banderas de advertencia
    flaggedUsers: (await db.get("SELECT COUNT(DISTINCT target_user_id) AS n FROM user_flags")).n,
    // Banderas rojas pendientes de decisión
    redFlags: (await db.get(`SELECT COUNT(*) AS n FROM (
        SELECT target_user_id FROM user_flags GROUP BY target_user_id HAVING COUNT(*) >= 4
      )`)).n,
    // Planes cancelados
    cancelledPlans: (await db.get("SELECT COUNT(*) AS n FROM paypal_subscriptions WHERE status = 'CANCELLED'")).n,
    // Referidos: usuarios que llegaron por un link compartido + top invitadores
    referredUsers: (await db.get("SELECT COUNT(*) AS n FROM users WHERE referred_by IS NOT NULL")).n,
    // RV en circulación: suma de saldos de los usuarios (sin el admin)
    rvCirculacion: (await db.get("SELECT COALESCE(SUM(credits), 0) AS n FROM users WHERE is_admin = 0")).n,
    // Ingresos por venta de RV (compras reales, sin los bonos BONO-*)
    ingresosRV: Math.round(((await db.get("SELECT COALESCE(SUM(CAST(amount_usd AS REAL)), 0) AS n FROM credit_purchases WHERE status = 'completed' AND paypal_order_id NOT LIKE 'BONO-%'")).n) * 100) / 100,
    rvVendidos: (await db.get("SELECT COALESCE(SUM(pack_credits), 0) AS n FROM credit_purchases WHERE status = 'completed' AND paypal_order_id NOT LIKE 'BONO-%'")).n,
    topReferrers: await db.all(`
      SELECT u.id, u.name AS nombre, COUNT(r.id) AS referidos
      FROM users u
      JOIN users r ON r.referred_by = u.id
      GROUP BY u.id, u.name
      ORDER BY referidos DESC
      LIMIT 10
    `),
  });
}));

/* ---------- GET /api/admin/play-stats ----------
 * Pagos de Google Play verificados (tabla play_purchases).
 * totalPagos = compras con status 'granted' (suscripciones activas + todos
 * los packs RV; una renovación con el mismo token NO suma otra fila).
 * La compra de prueba de zoe (cancelada por Google) queda 'expired' y NO
 * cuenta. Sirve al recordatorio "a los 5 pagos, pagar el servidor". */
router.get("/play-stats", requireAdmin, ah(async (req, res) => {
  const totalPagos = (await db.get("SELECT COUNT(*) AS n FROM play_purchases WHERE status = 'granted'")).n;
  const porProducto = await db.all(
    "SELECT product_id, COUNT(*) AS n FROM play_purchases WHERE status = 'granted' GROUP BY product_id ORDER BY n DESC"
  );
  const ultimoPago = await db.get(
    "SELECT product_id, amount_usd, created_at FROM play_purchases WHERE status = 'granted' ORDER BY created_at DESC LIMIT 1"
  );
  res.json({ totalPagos, porProducto, ultimoPago: ultimoPago || null });
}));

/* ---------- GET /api/admin/db-size ----------
 * Tamaño real de la base de datos (Turso gratis = 5 GB por base).
 * PRAGMA page_count × PRAGMA page_size. En Turso el PRAGMA corre contra
 * la base remota; en local, contra el archivo (verificado: el producto
 * coincide exactamente con el tamaño del archivo). Sirve al medidor del
 * panel para avisar antes de que la base se llene. */
router.get("/db-size", requireAdmin, ah(async (req, res) => {
  const LIMIT_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB, plan gratis de Turso
  const pc = await db.get("PRAGMA page_count");
  const ps = await db.get("PRAGMA page_size");
  const pageCount = Number(pc && pc.page_count) || 0;
  const pageSize = Number(ps && ps.page_size) || 0;
  const bytes = pageCount * pageSize;
  res.json({
    bytes,
    mb: Math.round((bytes / 1024 / 1024) * 100) / 100,
    limitBytes: LIMIT_BYTES,
    limitGb: 5,
    percent: Math.round((bytes / LIMIT_BYTES) * 10000) / 100,
  });
}));

/* ---------- GET /api/admin/db-size/detail ----------
 * Desglose de qué consume la base: fotos, audios, archivos, textos y
 * resto (sistema: perfiles, progreso, trivia, pagos, plantillas…).
 * Mide con SUM(LENGTH(columna)) el contenido real guardado; el resto es
 * el total (PRAGMA) menos la suma, porque el archivo incluye páginas
 * libres, índices y esquema. Las fotos son data URLs base64: LENGTH
 * cuenta lo guardado, que es lo que ocupa en la base.
 * Crecimiento: por categoría, bytes creados en los últimos 7 y 30 días
 * (created_at del contenido). Las fotos de perfil/portada no tienen
 * fecha de subida, así que no entran en el crecimiento, solo en el total.
 * mayorCrecimiento = la categoría que más creció en los últimos 7 días. */
router.get("/db-size/detail", requireAdmin, ah(async (req, res) => {
  const LIMIT_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB, plan gratis de Turso
  const pc = await db.get("PRAGMA page_count");
  const ps = await db.get("PRAGMA page_size");
  const total = (Number(pc && pc.page_count) || 0) * (Number(ps && ps.page_size) || 0);
  const one = async (sql) => {
    const r = await db.get(sql);
    return { bytes: Number(r && r.b) || 0, count: Number(r && r.n) || 0, b7: Number(r && r.b7) || 0, b30: Number(r && r.b30) || 0 };
  };
  const g7 = "COALESCE(SUM(CASE WHEN created_at >= datetime('now','-7 days') THEN LENGTH(%COL%) ELSE 0 END),0) AS b7";
  const g30 = "COALESCE(SUM(CASE WHEN created_at >= datetime('now','-30 days') THEN LENGTH(%COL%) ELSE 0 END),0) AS b30";
  const withGrowth = (col, where) =>
    `SELECT COALESCE(SUM(LENGTH(${col})),0) AS b, COUNT(*) AS n, ${g7.replaceAll("%COL%", col)}, ${g30.replaceAll("%COL%", col)} FROM %TBL%${where ? " WHERE " + where : ""}`;
  const [alb, comFoto, dmFoto, perfil, portada, menciones, audios, archivos, dmTexto, comTexto] = await Promise.all([
    one(withGrowth("photo", "").replace("%TBL%", "album_photos")),
    one(withGrowth("photo_data", "msg_type = 'photo' AND photo_data IS NOT NULL").replace("%TBL%", "community_comments")),
    one(withGrowth("file_data", "msg_type = 'photo'").replace("%TBL%", "private_messages")),
    one("SELECT COALESCE(SUM(LENGTH(photo)),0) AS b, COUNT(photo) AS n FROM users"),
    one("SELECT COALESCE(SUM(LENGTH(cover_photo)),0) AS b, COUNT(cover_photo) AS n FROM users"),
    one(withGrowth("image", "").replace("%TBL%", "video_mention_images")),
    one(withGrowth("audio_data", "msg_type = 'voice'").replace("%TBL%", "private_messages")),
    one(withGrowth("file_data", "msg_type = 'file'").replace("%TBL%", "private_messages")),
    one(withGrowth("text", "").replace("%TBL%", "private_messages")),
    one(withGrowth("text", "").replace("%TBL%", "community_comments")),
  ]);
  const fotos = {
    bytes: alb.bytes + comFoto.bytes + dmFoto.bytes + perfil.bytes + portada.bytes + menciones.bytes,
    count: alb.count + comFoto.count + dmFoto.count + perfil.count + portada.count + menciones.count,
    b7: alb.b7 + comFoto.b7 + dmFoto.b7 + menciones.b7,
    b30: alb.b30 + comFoto.b30 + dmFoto.b30 + menciones.b30,
  };
  const textos = { bytes: dmTexto.bytes + comTexto.bytes, count: dmTexto.count + comTexto.count, b7: dmTexto.b7 + comTexto.b7, b30: dmTexto.b30 + comTexto.b30 };
  const restoBytes = Math.max(0, total - fotos.bytes - audios.bytes - archivos.bytes - textos.bytes);
  const mbOf = (b) => Math.round((b / 1024 / 1024) * 100) / 100;
  const mk = (clave, nombre, c) => ({
    clave, nombre, bytes: c.bytes, count: c.count,
    mb: mbOf(c.bytes),
    percent: total ? Math.round((c.bytes / total) * 1000) / 10 : 0,
    crec7d: c.b7 || 0, crec7dMb: mbOf(c.b7 || 0),
    crec30d: c.b30 || 0, crec30dMb: mbOf(c.b30 || 0),
  });
  const cats = [
    mk("fotos", "📷 Fotos", fotos),
    mk("audios", "🎙️ Audios", audios),
    mk("archivos", "📎 Archivos", archivos),
    mk("textos", "💬 Mensajes de texto", textos),
    mk("resto", "🗄️ Sistema y resto", { bytes: restoBytes, count: 0, b7: 0, b30: 0 }),
  ];
  const mayor = cats.slice(0, 4).reduce((m, c) => (c.crec7d > (m ? m.crec7d : 0) ? c : m), null);
  res.json({
    bytes: total,
    mb: mbOf(total),
    limitBytes: LIMIT_BYTES,
    limitGb: 5,
    percent: Math.round((total / LIMIT_BYTES) * 10000) / 100,
    mayorCrecimiento: mayor && mayor.crec7d > 0
      ? { clave: mayor.clave, nombre: mayor.nombre, crec7d: mayor.crec7d, crec7dMb: mayor.crec7dMb }
      : null,
    categorias: cats,
  });
}));

/* ---------- GET /api/admin/growth ----------
 * ?days=N — período: 8, 15, 30, 60, 90, 180, 365 (por defecto 30).
 * Si days <= 90 agrupa por día; si days > 90 agrupa por semana
 * (strftime('%Y-%W')) para que la tabla/gráfico no sea eterna.
 * Rellena los períodos sin actividad con ceros para que el gráfico sea continuo. */
router.get("/growth", requireAdmin, ah(async (req, res) => {
  const ALLOWED = [8, 15, 30, 60, 90, 180, 365];
  let days = parseInt(req.query.days, 10);
  if (!ALLOWED.includes(days)) days = 30;
  const byWeek = days > 90;

  let rows;
  if (byWeek) {
    rows = await db.all(
        `SELECT strftime('%Y-%W', created_at) AS periodo, COUNT(*) AS signups, SUM(subscribed) AS new_subs
         FROM users
         WHERE created_at >= date('now', '-' || ? || ' days')
         GROUP BY periodo
         ORDER BY periodo`
      , days);
  } else {
    rows = await db.all(
        `SELECT date(created_at) AS periodo, COUNT(*) AS signups, SUM(subscribed) AS new_subs
         FROM users
         WHERE created_at >= date('now', '-' || ? || ' days')
         GROUP BY periodo
         ORDER BY periodo`
      , days);
  }

  const byPeriodo = {};
  for (const r of rows) byPeriodo[r.periodo] = { signups: r.signups, newSubs: r.new_subs || 0 };

  const periods = [];
  if (byWeek) {
    // Genera las semanas del período (lunes de cada semana)
    const today = new Date();
    const monday = new Date(today);
    const dow = (monday.getDay() + 6) % 7; // 0 = lunes
    monday.setDate(monday.getDate() - dow);
    const numWeeks = Math.ceil(days / 7);
    for (let i = numWeeks - 1; i >= 0; i--) {
      const w = new Date(monday);
      w.setDate(w.getDate() - i * 7);
      const year = w.getFullYear();
      // semana ISO aproximada (coincide con strftime %W lo suficiente para etiquetas)
      const weekNum = String(Math.ceil((((w - new Date(year, 0, 1)) / 86400000) + 1) / 7)).padStart(2, "0");
      const key = `${year}-${weekNum}`;
      const v = byPeriodo[key] || { signups: 0, newSubs: 0 };
      const label = `semana del ${w.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" })}`;
      periods.push({
        periodo: key,
        etiqueta: label,
        nuevosUsuarios: v.signups,
        nuevosConPlan: v.newSubs,
      });
    }
  } else {
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const v = byPeriodo[key] || { signups: 0, newSubs: 0 };
      periods.push({
        periodo: key,
        etiqueta: d.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" }),
        nuevosUsuarios: v.signups,
        nuevosConPlan: v.newSubs,
      });
    }
  }

  const totalSignups = periods.reduce((a, p) => a + p.nuevosUsuarios, 0);
  const totalSubs = periods.reduce((a, p) => a + p.nuevosConPlan, 0);

  res.json({ days, porSemana: byWeek, periods, totalSignups, totalSubs });
}));

/* ---------- GET /api/admin/growth-geo?days=N ----------
 * Crecimiento por PAÍS y por CIUDAD (registros del período).
 * La ciudad sale de la IP del último ingreso (se guarda en users.city
 * desde el login; los usuarios antiguos la obtienen al volver a entrar). */
router.get("/growth-geo", requireAdmin, ah(async (req, res) => {
  const ALLOWED = [8, 15, 30, 60, 90, 180, 365];
  let days = parseInt(req.query.days, 10);
  if (!ALLOWED.includes(days)) days = 30;
  const paises = await db.all(
      `SELECT country AS pais, country_code AS codigo, COUNT(*) AS signups, SUM(subscribed) AS new_subs
       FROM users
       WHERE created_at >= date('now', '-' || ? || ' days') AND country IS NOT NULL AND country != ''
       GROUP BY country, country_code
       ORDER BY signups DESC`
    , days);
  const ciudades = await db.all(
      `SELECT city AS ciudad, country AS pais, COUNT(*) AS signups, SUM(subscribed) AS new_subs
       FROM users
       WHERE created_at >= date('now', '-' || ? || ' days') AND city IS NOT NULL AND city != ''
       GROUP BY city, country
       ORDER BY signups DESC
       LIMIT 50`
    , days);
  res.json({
    days,
    paises: paises.map((r) => ({ pais: r.pais, codigo: r.codigo || "", nuevosUsuarios: r.signups, nuevosConPlan: r.new_subs || 0 })),
    ciudades: ciudades.map((r) => ({ ciudad: r.ciudad, pais: r.pais || "", nuevosUsuarios: r.signups, nuevosConPlan: r.new_subs || 0 })),
  });
}));

/* ---------- GET /api/admin/users ---------- */
router.get("/users", requireAdmin, ah(async (req, res) => {
  const emailOk = isEmailConfigured();
  const users = await db.all(
      `SELECT u.id, u.email, u.name, u.subscribed, u.is_admin, u.created_at, u.last_seen,
              u.ip, u.country, u.country_code, u.email_verified, u.verification_token,
              u.chat_strikes, u.chat_strikes_date, u.chat_muted, u.chat_mutes, u.credits,
              u.gender, u.birthdate, u.plan_type, u.plan_expires_at,
              u.deleted_at, u.deleted_email,
              s.plan, s.status AS sub_status, s.next_billing_date
       FROM users u
       LEFT JOIN paypal_subscriptions s ON s.email = u.email
       ORDER BY u.created_at DESC
       LIMIT 500`
    );

  res.json({
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      nombre: u.name,
      conPlan: u.subscribed === 1,
      plan: planLabel(u.sub_status ? { status: u.sub_status } : null),
      planDetalle: u.plan || u.plan_type || null,
      estadoSuscripcion: u.sub_status || null,
      proximoCobro: u.next_billing_date ? fmtDay(u.next_billing_date) : null,
    planVence: u.plan_expires_at ? fmtFechaAbs(u.plan_expires_at) : null,
    planDiasRestantes: u.plan_expires_at ? Math.max(0, Math.ceil((new Date(String(u.plan_expires_at).replace(" ", "T") + "Z").getTime() - Date.now()) / 86400000)) : null,
    planEsPaypal: u.sub_status === "ACTIVE",
      esAdmin: u.is_admin === 1,
      registrado: fmtDateTime(u.created_at),
      registradoRaw: u.created_at,
      cuentaEliminada: !!u.deleted_at,
      eliminadoEl: u.deleted_at ? fmtDateTime(u.deleted_at) : null,
      emailOriginal: u.deleted_email || null,
      ultimaConexion: fmtDateTime(u.last_seen),
      enLinea: !!u.last_seen && new Date(u.last_seen.replace(" ", "T") + "Z").getTime() > Date.now() - 5 * 60000,
      ip: u.ip || null,
      pais: u.country || null,
      codigoPais: u.country_code || null,
      emailVerificado: u.email_verified === 1,
      // Si el correo automático no está configurado, el admin ve el link
      // para enviarlo manualmente (WhatsApp, etc.). Nunca se expone a no-admins.
      verificationLink: (!emailOk && u.email_verified !== 1 && u.verification_token)
        ? verificationUrl(u.verification_token)
        : null,
      chatMuted: Number(u.chat_muted || 0) === 1,
      chatStrikes: Number(u.chat_strikes || 0),
      chatMutes: Number(u.chat_mutes || 0),
      rv: u.is_admin === 1 ? -1 : Math.max(0, Number(u.credits || 0)), // -1 = ilimitado (admin)
      gender: u.gender || null,
    })),
  });
}));

/* ============================================================
   DETALLE COMPLETO DE USUARIO (para la vista de actividad)
   ============================================================ */

/* Calcula la racha de días consecutivos completados (igual que el frontend).
 * doneDays: lista ordenada de días completados; currentDay: día actual del programa. */
function calcularRacha(doneDays, currentDay) {
  const arr = doneDays.slice().sort((a, b) => a - b);
  let max = 0;
  for (const x of arr) if (x <= currentDay) max = Math.max(max, x);
  let n = 0;
  while (arr.includes(max - n)) n++;
  return n;
}

/* Día actual del programa según program_start (YYYY-MM-DD). Sin inicio → 1.
 * Sin tope en 30: con la Fase 2 el contador sigue (31, 32, …). */
function diaActual(programStart) {
  if (!programStart) return 1;
  const diff = Math.floor((Date.now() - new Date(programStart + "T12:00:00").getTime()) / 86400000) + 1;
  return Math.max(diff, 1);
}

/* ---------- GET /api/admin/users/:id ---------- */
router.get("/users/:id", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });

  const u = await db.get(
      `SELECT u.id, u.email, u.name, u.subscribed, u.is_admin, u.created_at, u.last_seen,
              u.program_start, u.ip, u.country, u.country_code, u.photo,
              u.email_verified, u.verification_token,
              u.chat_strikes, u.chat_strikes_date, u.chat_muted, u.chat_mutes,
              u.chat_disabled, u.gender, u.birthdate,
              u.locked_until, u.disabled_until, u.failed_logins,
              u.credits, u.img_block_remaining,
              u.banned, u.ban_reason, u.plan_type, u.plan_expires_at,
              u.deleted_at, u.deleted_email,
              s.plan, s.status AS sub_status, s.next_billing_date, s.subscription_id
       FROM users u
       LEFT JOIN paypal_subscriptions s ON s.email = u.email
       WHERE u.id = ?`
    , id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });

  const doneRows = (await db.all("SELECT day FROM progress WHERE user_id = ? ORDER BY day", id))
    .map((r) => r.day);
  const currentDay = diaActual(u.program_start);
  const racha = calcularRacha(doneRows, currentDay);

  const journalRows = await db.all("SELECT date, mood, text FROM journal WHERE user_id = ? ORDER BY date DESC LIMIT 10", id);

  const communityCount = (await db.get("SELECT COUNT(*) AS n FROM community_comments WHERE user_id = ?", id)).n;
  const communityRows = await db.all(
      "SELECT id, text, msg_type, photo_data, deleted_at, created_at, hidden FROM community_comments WHERE user_id = ? ORDER BY created_at DESC LIMIT 10"
    , id);

  const topicsRows = await db.all("SELECT id, name, created_at, expires_at FROM chat_topics WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", id);

  const today = new Date().toISOString().slice(0, 10);
  const chatToday = await db.get("SELECT seconds_used FROM chat_usage WHERE user_id = ? AND date = ?", id, today);
  const chatHistory = await db.all("SELECT date, seconds_used FROM chat_usage WHERE user_id = ? ORDER BY date DESC LIMIT 7", id);

  const messagesRows = await db.all(
      `SELECT id, title, body, created_at, read_at FROM admin_messages
       WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`
    , id);

  const violationsRows = await db.all(
      `SELECT attempted_text, violation_type, detail, created_at FROM chat_violations
       WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`
    , id);

  const emailOk = isEmailConfigured();

  // Banderas de advertencia: nivel actual + quiénes las pusieron.
  const nivelBandera = await flagLevel(id);
  const banderasDe = (await db.all(
      `SELECT f.created_at, r.name AS reportero, r.email AS reportero_email
       FROM user_flags f
       LEFT JOIN users r ON r.id = f.reporter_user_id
       WHERE f.target_user_id = ?
       ORDER BY f.created_at DESC`
    , id))
    .map((f) => ({
      reportero: f.reportero || f.reportero_email || "—",
      fecha: fmtDateTime(f.created_at),
    }));

  res.json({
    id: u.id,
    email: u.email,
    nombre: u.name,
    foto: u.photo || null,
    gender: u.gender || null,
    conPlan: u.subscribed === 1,
    plan: planLabel(u.sub_status ? { status: u.sub_status } : null),
    planDetalle: u.plan || u.plan_type || null,
    estadoSuscripcion: u.sub_status || null,
    proximoCobro: u.next_billing_date ? fmtDay(u.next_billing_date) : null,
    planVence: u.plan_expires_at ? fmtFechaAbs(u.plan_expires_at) : null,
    planDiasRestantes: u.plan_expires_at ? Math.max(0, Math.ceil((new Date(String(u.plan_expires_at).replace(" ", "T") + "Z").getTime() - Date.now()) / 86400000)) : null,
    planEsPaypal: u.sub_status === "ACTIVE",
    subscriptionId: u.subscription_id || null,
    esAdmin: u.is_admin === 1,
    registrado: fmtDateTime(u.created_at),
    cuentaEliminada: !!u.deleted_at,
    eliminadoEl: u.deleted_at ? fmtDateTime(u.deleted_at) : null,
    emailOriginal: u.deleted_email || null,
    ultimaConexion: fmtDateTime(u.last_seen),
    enLinea: !!u.last_seen && new Date(u.last_seen.replace(" ", "T") + "Z").getTime() > Date.now() - 5 * 60000,
    lockedUntil: u.locked_until ? fmtDateTime(u.locked_until) : null,
    disabledUntil: u.disabled_until ? fmtDateTime(u.disabled_until) : null,
    cuentaBloqueada: !!((u.locked_until && u.locked_until > new Date().toISOString().slice(0, 19).replace("T", " ")) || (u.disabled_until && u.disabled_until > new Date().toISOString().slice(0, 19).replace("T", " "))),
    inicioPrograma: u.program_start ? fmtDay(u.program_start) : null,
    programa: {
      diasCompletados: doneRows,
      totalCompletados: doneRows.length,
      diaActual: currentDay,
      racha,
    },
    diasCompletados: doneRows.length,
    ultimoDiaCompletado: doneRows.length ? Math.max(...doneRows) : 0,
    diario: {
      total: (await db.get("SELECT COUNT(*) AS n FROM journal WHERE user_id = ?", id)).n,
      entradas: journalRows.map((j) => ({
        fecha: fmtDay(j.date),
        animo: j.mood || "—",
        texto: (j.text || "").slice(0, 300),
      })),
    },
    entradasDiario: journalRows.length,
    comunidad: {
      total: communityCount,
      mensajes: communityRows.map((c) => ({
        id: c.id,
        texto: c.msg_type === "photo" ? "📷 Foto" : (c.text || "").slice(0, 200),
        tipo: c.msg_type || "text",
        foto: c.msg_type === "photo" ? (c.photo_data || null) : null,
        fecha: fmtDateTime(c.created_at),
        eliminadoEl: c.deleted_at ? fmtFechaAbs(c.deleted_at) : null,
        oculto: c.hidden === 1,
      })),
      temas: topicsRows.map((t) => ({
        id: t.id,
        nombre: t.name,
        creado: fmtDateTime(t.created_at),
        expirado: new Date(String(t.expires_at).replace(" ", "T") + "Z").getTime() < Date.now(),
      })),
    },
    chat: {
      segundosHoy: chatToday ? chatToday.seconds_used : 0,
      historial: chatHistory.map((h) => ({
        fecha: fmtDay(h.date),
        segundos: h.seconds_used,
      })),
    },
    violaciones: violationsRows.map((v) => ({
      intento: v.attempted_text,
      tipo: v.violation_type,
      detalle: v.detail,
      fecha: fmtDateTime(v.created_at),
    })),
    mensajes: messagesRows.map((m) => ({
      id: m.id,
      titulo: m.title,
      cuerpo: m.body,
      enviado: fmtDateTime(m.created_at),
      leido: !!m.read_at,
    })),
    ip: u.ip || null,
    pais: u.country || null,
    codigoPais: u.country_code || null,
    emailVerificado: u.email_verified === 1,
    verificationLink: (!emailOk && u.email_verified !== 1 && u.verification_token)
      ? verificationUrl(u.verification_token)
      : null,
    chatMuted: Number(u.chat_muted || 0) === 1,
    chatStrikes: Number(u.chat_strikes || 0),
    chatMutes: Number(u.chat_mutes || 0),
    chatStrikesFecha: u.chat_strikes_date || null,
    chatDisabled: Number(u.chat_disabled || 0) === 1,
    nivelBandera,
    banderasDe,
    banned: Number(u.banned || 0) === 1,
    banReason: u.ban_reason || null,
    rv: u.is_admin === 1 ? -1 : Math.max(0, Number(u.credits || 0)), // -1 = ilimitado (admin)
    rvBloqueImagenes: Math.max(0, Number(u.img_block_remaining || 0)),
  });
}));

/* ---------- GET /api/admin/credit-purchases ----------
 * Lista todas las compras de RV (para el admin). */
router.get("/credit-purchases", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
      `SELECT p.id, p.user_id, u.email, u.name, p.pack_credits AS rv, p.amount_usd AS monto,
              p.paypal_order_id AS orden, p.status AS estado, p.created_at
       FROM credit_purchases p
       JOIN users u ON u.id = p.user_id
       ORDER BY p.created_at DESC LIMIT 200`
    );
  res.json({
    compras: rows.map((r) => ({
      id: r.id,
      usuario: r.name,
      email: r.email,
      rv: Number(r.rv),
      monto: r.monto,
      orden: r.orden,
      estado: r.estado,
      fecha: fmtDateTime(r.created_at),
    })),
  });
}));

/* ---------- POST /api/admin/users/:id/credits ----------
 * Ajusta manualmente el saldo de RV de un usuario (soporte).
 * Body: { amount } — puede ser positivo (agregar) o negativo (quitar). */
router.post("/users/:id/credits", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const amount = Number(req.body?.amount);
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100000)
    return res.status(400).json({ error: "Monto inválido" });
  const u = await db.get("SELECT id, credits FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  const nuevo = Math.max(0, (Number(u.credits) || 0) + Math.trunc(amount));
  await db.run("UPDATE users SET credits = ? WHERE id = ?", nuevo, id);
  res.json({ ok: true, rv: nuevo });
}));

/* ---------- POST /api/admin/users/:id/verify ----------
 * Marca manualmente a un usuario como verificado (casos de soporte:
 * el correo no llegó, el usuario no puede abrir el link, etc.). */
router.post("/users/:id/verify", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const u = await db.get("SELECT id, email FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  await db.run("UPDATE users SET email_verified = 1, verification_token = NULL WHERE id = ?", id);
  res.json({ ok: true, verificado: true, email: u.email });
}));

/* ---------- POST /api/admin/users/:id/message ----------
 * Envía un mensaje PRIVADO a un usuario (aparece en su app vía GET /api/messages).
 * Body: { text, title? } — title por defecto: "Mensaje privado 💛" */
router.post("/users/:id/message", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const u = await db.get("SELECT id, email, name FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });

  const text = String(req.body?.text || "").trim();
  if (!text) return res.status(400).json({ error: "Escribe el mensaje primero" });
  if (text.length > 2000)
    return res.status(400).json({ error: "El mensaje es muy largo (máximo 2000 caracteres)" });
  const title = String(req.body?.title || "").trim() || "Mensaje privado 💛";

  const r = await db.run("INSERT INTO admin_messages (user_id, email, title, body) VALUES (?, ?, ?, ?)", u.id, u.email, title, text);
  res.status(201).json({ ok: true, id: Number(r.lastInsertRowid), para: u.email });
}));

/* ---------- GET /api/admin/users/:id/conversation ----------
 * Toda la conversación con un usuario: mensajes enviados por el admin
 * (admin_messages) + mensajes de contacto del usuario (contact_messages),
 * en orden cronológico, para ver el historial al responder. */
router.get("/users/:id/conversation", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const u = await db.get("SELECT id, name, email FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  const sent = await db.all(
    "SELECT title, body, created_at FROM admin_messages WHERE user_id = ? ORDER BY created_at ASC LIMIT 100", id);
  const received = u.email
    ? await db.all("SELECT name, message, created_at FROM contact_messages WHERE email = ? ORDER BY created_at ASC LIMIT 100", u.email)
    : [];
  // Fecha absoluta (día/mes/año + hora de Bolivia) para que el admin sepa
  // exactamente cuándo se envió cada mensaje.
  const conv = [
    ...sent.map((m) => ({ from: "admin", title: m.title, body: m.body, created_at: fmtFechaAbs(m.created_at), _t: m.created_at })),
    ...received.map((m) => ({ from: "user", name: m.name, body: m.message, created_at: fmtFechaAbs(m.created_at), _t: m.created_at })),
  ].sort((a, b) => String(a._t).localeCompare(String(b._t)));
  res.json({ conversation: conv.map(({ _t, ...rest }) => rest) });
}));

/* ---------- POST /api/admin/users/:id/unmute ----------
 * Reactiva la capacidad de escribir en el chat de un usuario muteado
 * por el sistema anti-spam. Reinicia sus strikes. */
router.post("/users/:id/unmute", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const u = await db.get("SELECT id, email, chat_muted FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  await db.run(
    "UPDATE users SET chat_muted = 0, chat_strikes = 0, chat_strikes_date = NULL WHERE id = ?"
  , id);
  res.json({ ok: true, reactivado: true, email: u.email });
}));

/* ---------- GET /api/admin/chat-violations ----------
 * Lista de intentos bloqueados por el filtro anti-spam (los más recientes).
 * Muestra quién intentó qué y cuándo, para revisión del administrador. */
router.get("/chat-violations", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
      `SELECT v.id, v.user_id, v.attempted_text, v.violation_type, v.detail, v.created_at,
              u.name, u.email
       FROM chat_violations v
       LEFT JOIN users u ON u.id = v.user_id
       ORDER BY v.created_at DESC
       LIMIT 100`
    );
  res.json({
    infracciones: rows.map((v) => ({
      id: v.id,
      userId: v.user_id,
      usuario: v.name || v.email || ("#" + v.user_id),
      email: v.email || null,
      intento: v.attempted_text,
      tipo: v.violation_type,
      detalle: v.detail,
      fecha: v.created_at,
    })),
  });
}));

/* ---------- GET /api/admin/messages ---------- */

/* ---------- Dominios verificados 🔒 ----------
 * Solo se permiten links de páginas verificadas en mensajes
 * promocionales (anti-phishing/hackers). */
router.get("/verified-domains", requireAdmin, ah(async (req, res) => {
  const rows = await db.all("SELECT id, domain, approved_by, approved_at FROM verified_domains ORDER BY domain ASC");
  res.json({
    dominios: rows.map((d) => ({
      id: d.id,
      dominio: d.domain,
      aprobadoPor: d.approved_by || null,
      fecha: d.approved_at,
    })),
  });
}));

router.post("/verified-domains", requireAdmin, ah(async (req, res) => {
  const { normalizarDominio, invalidarCache } = require("../linkverify");
  const dominio = normalizarDominio(req.body && req.body.domain);
  if (!dominio || !/^[a-z0-9][a-z0-9\-.]*\.[a-z]{2,}$/.test(dominio)) {
    return res.status(400).json({ error: "Dominio inválido. Ejemplo: mitienda.com" });
  }
  try {
    await db.run(
      "INSERT INTO verified_domains (domain, approved_by) VALUES (?, ?)"
    , dominio, (req.user && (req.user.name || req.user.email)) || "admin");
  } catch (e) {
    if (String(e.message || "").includes("UNIQUE")) {
      return res.status(409).json({ error: "Ese dominio ya está verificado." });
    }
    throw e;
  }
  invalidarCache();
  res.status(201).json({ ok: true, dominio });
}));

router.delete("/verified-domains/:id", requireAdmin, ah(async (req, res) => {
  const { invalidarCache } = require("../linkverify");
  const r = await db.run("DELETE FROM verified_domains WHERE id = ?", req.params.id);
  invalidarCache();
  if (r.changes === 0) return res.status(404).json({ error: "No encontrado." });
  res.json({ ok: true });
}));
/* ---------- Planes manuales y apodo del admin en el chat ----------
 * El admin puede: dar plan mensual/anual a cualquier cuenta, quitarlo,
 * y participar en el chat grupal con el apodo que quiera (chat_alias). */
router.post("/users/:id/plan", requireAdmin, ah(async (req, res) => {
  const plan = String((req.body || {}).plan || "");
  const id = req.params.id;
  const u = await db.get("SELECT id, is_admin, email, name, plan_expires_at, subscribed, language FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  let bonus = 0;
  if (plan === "monthly" || plan === "annual") {
    // El plan manual queda con fecha de vencimiento: si ya tenía tiempo
    // vigente, el período se SUMA sobre ese vencimiento; si no, desde hoy.
    const periodMs = (plan === "annual" ? 365 : 30) * 86400000;
    const curExp = u.plan_expires_at ? new Date(String(u.plan_expires_at).replace(" ", "T") + "Z").getTime() : 0;
    const base = Math.max(Date.now(), isNaN(curExp) ? 0 : curExp);
    const expiry = new Date(base + periodMs).toISOString().slice(0, 19).replace("T", " ");
    await db.run("UPDATE users SET subscribed = 1, plan_type = ?, plan_expires_at = ? WHERE id = ?", plan, expiry, id);
    // TODOS los beneficios: acceso vía plan_type + bono RV del plan
    // (+50 mensual / +200 anual, igual que pagando) + correo al usuario.
    bonus = plan === "annual" ? 200 : 50;
    await db.run("UPDATE users SET credits = COALESCE(credits, 0) + ? WHERE id = ?", bonus, id);
    try {
      await db.run("INSERT INTO credit_spending (user_id, credits_used, reason) VALUES (?, ?, ?)",
        id, -bonus, plan === "annual" ? "Bono plan Anual (asignado por el administrador)" : "Bono plan Mensual (asignado por el administrador)");
    } catch (e) { /* el abono ya se hizo; el registro es secundario */ }
  } else if (plan === "none" || plan === "" || plan === "free") {
    await db.run("UPDATE users SET subscribed = 0, plan_type = NULL, plan_expires_at = NULL WHERE id = ?", id);
  } else {
    return res.status(400).json({ error: "Plan inválido. Usa monthly, annual o none." });
  }
  // Correo al usuario avisando del cambio (no bloquea la respuesta).
  try { sendPlanChangedEmail({ to: u.email, name: u.name, plan: plan === "monthly" || plan === "annual" ? plan : "none", bonus, language: u.language }); } catch (e) { /* correo secundario */ }
  res.json({ ok: true, plan, bonus });
}));

/* ---------- POST /api/admin/users/:id/plan-time ----------
 * Suma o resta días al vencimiento del plan de un usuario.
 * Body: { days } — positivo agrega, negativo quita. Si el usuario
 * tiene plan manual sin fecha, el conteo empieza desde hoy. Si el
 * resultado queda en el pasado, el plan termina de inmediato.
 * Los planes de PayPal ACTIVOS no se tocan (PayPal controla su tiempo). */
router.post("/users/:id/plan-time", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const days = Math.trunc(Number((req.body || {}).days));
  if (!Number.isFinite(days) || days === 0 || Math.abs(days) > 3650)
    return res.status(400).json({ error: "Cantidad de días inválida" });
  const u = await db.get("SELECT id, email, subscribed, plan_expires_at FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  if (u.subscribed !== 1) return res.status(400).json({ error: "El usuario no tiene un plan activo" });
  const sub = await db.get("SELECT status FROM paypal_subscriptions WHERE email = ?", String(u.email || "").toLowerCase());
  if (sub && sub.status === "ACTIVE")
    return res.status(400).json({ error: "Es un plan de PayPal: su tiempo lo controla PayPal" });
  const curExp = u.plan_expires_at ? new Date(String(u.plan_expires_at).replace(" ", "T") + "Z").getTime() : 0;
  const base = Math.max(Date.now(), isNaN(curExp) ? 0 : curExp);
  const nuevo = base + days * 86400000;
  if (nuevo <= Date.now()) {
    await db.run("UPDATE users SET subscribed = 0, plan_type = NULL, plan_expires_at = NULL WHERE id = ?", id);
    return res.json({ ok: true, terminado: true, planVence: null, planDiasRestantes: 0 });
  }
  const expiry = new Date(nuevo).toISOString().slice(0, 19).replace("T", " ");
  await db.run("UPDATE users SET plan_expires_at = ? WHERE id = ?", expiry, id);
  res.json({ ok: true, planVence: fmtFechaAbs(expiry), planDiasRestantes: Math.ceil((nuevo - Date.now()) / 86400000) });
}));

/* ---------- Álbumes de un usuario (el admin puede ver y eliminar) ---------- */
router.get("/users/:id/albums", requireAdmin, ah(async (req, res) => {
  const albums = await db.all("SELECT id, title, created_at FROM albums WHERE user_id = ? ORDER BY created_at DESC", req.params.id);
  const out = [];
  for (const a of albums) {
    const fotos = await db.all("SELECT id, photo, caption FROM album_photos WHERE album_id = ? ORDER BY created_at ASC", a.id);
    out.push({
      id: a.id,
      titulo: a.title,
      creado: a.created_at,
      fotos: fotos.map((f) => ({ id: f.id, foto: f.photo, caption: f.caption || "" })),
    });
  }
  res.json({ albumes: out });
}));

router.delete("/albums/:albumId", requireAdmin, ah(async (req, res) => {
  await db.run("DELETE FROM album_photos WHERE album_id = ?", req.params.albumId);
  await db.run("DELETE FROM albums WHERE id = ?", req.params.albumId);
  res.json({ ok: true });
}));

router.delete("/albums/photos/:photoId", requireAdmin, ah(async (req, res) => {
  await db.run("DELETE FROM album_photos WHERE id = ?", req.params.photoId);
  res.json({ ok: true });
}));

/* ---------- Contenido del programa: audios por día/sexo ---------- */
/* POST /api/admin/users/:id/reactivate — levanta la desactivación de
 * la cuenta: la de 48h por intentos fallidos de contraseña
 * (locked_until) y la de 15 días (disabled_until), y reinicia el
 * contador de intentos. No toca banderas ni muteos del chat. */
router.post("/users/:id/reactivate", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const u = await db.get("SELECT id FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  await db.run("UPDATE users SET locked_until = NULL, disabled_until = NULL, failed_logins = 0 WHERE id = ?", id);
  res.json({ ok: true });
}));

router.get("/program-audios", requireAdmin, ah(async (req, res) => {
  const rows = await db.all("SELECT day, gender, updated_at, LENGTH(audio) AS len FROM program_audios ORDER BY day ASC, gender ASC");
  res.json({
    audios: rows.map((r) => ({
      day: r.day,
      gender: r.gender,
      kb: Math.max(1, Math.round((Number(r.len) || 0) * 0.75 / 1024)),
      actualizado: r.updated_at,
    })),
  });
}));

router.post("/program-audios", requireAdmin, ah(async (req, res) => {
  const day = parseInt((req.body || {}).day, 10);
  const gender = String((req.body || {}).gender || "");
  const audio = String((req.body || {}).audio || "");
  if (!(day >= 1 && day <= 366)) return res.status(400).json({ error: "Elige un día válido (1–30 de la Fase 1, o 31+ de la Fase 2)." });
  if (gender !== "M" && gender !== "F") return res.status(400).json({ error: "Elige la voz (hombre o mujer)." });
  if (!/^data:audio\/(mpeg|mp3|x-mpeg);base64,[A-Za-z0-9+/=\s]+$/.test(audio)) {
    return res.status(400).json({ error: "El archivo debe ser un MP3 válido." });
  }
  if (audio.length > 9 * 1024 * 1024) return res.status(400).json({ error: "El MP3 es demasiado grande (máx ~6 MB)." });
  await db.run(
    `INSERT INTO program_audios (day, gender, audio, updated_at) VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(day, gender) DO UPDATE SET audio = excluded.audio, updated_at = datetime('now')`
  , day, gender, audio);
  res.json({ ok: true, day, gender });
}));

router.delete("/program-audios/:day/:gender", requireAdmin, ah(async (req, res) => {
  await db.run("DELETE FROM program_audios WHERE day = ? AND gender = ?", parseInt(req.params.day, 10), req.params.gender === "F" ? "F" : "M");
  res.json({ ok: true });
}));

/* ---------- Contenido del programa: preguntas extra de los tests ---------- */
router.get("/program-questions", requireAdmin, ah(async (req, res) => {
  const rows = await db.all("SELECT id, question, kind, created_at FROM program_test_questions ORDER BY id ASC");
  res.json({ preguntas: rows });
}));

router.post("/program-questions", requireAdmin, ah(async (req, res) => {
  const question = String((req.body || {}).question || "").trim().slice(0, 300);
  const kind = (req.body || {}).kind === "open" ? "open" : "scale";
  if (question.length < 8) return res.status(400).json({ error: "La pregunta es muy corta." });
  const n = (await db.get("SELECT COUNT(*) AS n FROM program_test_questions")).n;
  if (n >= 10) return res.status(400).json({ error: "Ya hay 10 preguntas extra (el máximo). Quita alguna primero." });
  await db.run("INSERT INTO program_test_questions (question, kind) VALUES (?, ?)", question, kind);
  res.json({ ok: true });
}));

router.delete("/program-questions/:id", requireAdmin, ah(async (req, res) => {
  await db.run("DELETE FROM program_test_questions WHERE id = ?", req.params.id);
  res.json({ ok: true });
}));

/* ---------- Celebraciones automáticas (cumpleaños + semestral) ----------
 * POST /api/admin/celebrations/run — barrido del día (lo llama el
 * cron diario; es idempotente por celebration_log). */
router.post("/celebrations/run", requireAdmin, ah(async (req, res) => {
  const { runCelebrations } = require("../celebrations");
  const out = await runCelebrations();
  res.json(out);
}));

router.get("/celebrations/log", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    `SELECT c.id, c.user_id, u.name AS nombre, u.email, c.kind, c.period_key, c.template_idx, c.sent_at
     FROM celebration_log c JOIN users u ON u.id = c.user_id
     ORDER BY c.id DESC LIMIT 50`);
  res.json({ envios: rows });
}));

router.get("/celebrations/upcoming", requireAdmin, ah(async (req, res) => {
  const { upcomingCelebrations } = require("../celebrations");
  const days = Math.min(120, Math.max(1, Number(req.query.days) || 30));
  res.json(await upcomingCelebrations(days));
}));

router.post("/chat-alias", requireAdmin, ah(async (req, res) => {
  const alias = String((req.body || {}).alias || "").trim().slice(0, 30);
  await db.run("UPDATE users SET chat_alias = ? WHERE id = ?", alias || null, req.user.id);
  res.json({ ok: true, alias });
}));

router.get("/chat-alias", requireAdmin, ah(async (req, res) => {
  const u = await db.get("SELECT chat_alias FROM users WHERE id = ?", req.user.id);
  res.json({ alias: (u && u.chat_alias) || "" });
}));

/* ---------- Link Pub: links publicados en el perfil de los usuarios ----------
 * El admin promociona un link (su canal, blog…) segmentando por usuarios
 * específicos, países (solo los de usuarios registrados) y sexo (M/F). */
router.get("/links", requireAdmin, ah(async (req, res) => {
  const links = await db.all("SELECT * FROM admin_links ORDER BY id DESC");
  const cRows = await db.all(
    "SELECT DISTINCT country FROM users WHERE country IS NOT NULL AND country != '' ORDER BY country");
  res.json({
    links: links.map((l) => ({
      id: l.id, url: l.url, title: l.title || "",
      target_users: l.target_users ? JSON.parse(l.target_users) : [],
      target_countries: l.target_countries ? JSON.parse(l.target_countries) : [],
      target_gender: l.target_gender || "",
      created_at: l.created_at,
    })),
    countries: cRows.map((r) => r.country),
  });
}));

router.post("/links", requireAdmin, ah(async (req, res) => {
  const b = req.body || {};
  const url = String(b.url || "").trim();
  if (!/^https?:\/\//i.test(url))
    return res.status(400).json({ error: "El link debe empezar con http:// o https://" });
  const title = String(b.title || "").trim().slice(0, 120);
  const userIds = Array.isArray(b.userIds) ? b.userIds.map(Number).filter((n) => n > 0) : [];
  const countries = Array.isArray(b.countries) ? b.countries.map((c) => String(c)).filter(Boolean) : [];
  const gender = ["M", "F"].includes(String(b.gender || "").toUpperCase())
    ? String(b.gender).toUpperCase() : "";
  const r = await db.run(
    "INSERT INTO admin_links (url, title, target_users, target_countries, target_gender) VALUES (?, ?, ?, ?, ?)",
    url, title || null,
    userIds.length ? JSON.stringify(userIds) : null,
    countries.length ? JSON.stringify(countries) : null,
    gender || null);
  res.json({ ok: true, id: r.lastID });
}));

router.delete("/links/:id", requireAdmin, ah(async (req, res) => {
  const r = await db.run("DELETE FROM admin_links WHERE id = ?", req.params.id);
  if (r.changes === 0) return res.status(404).json({ error: "No encontrado." });
  res.json({ ok: true });
}));

/* ---------- Contacto: sugerencias y problemas de los usuarios ---------- */
router.get("/contact-messages", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    "SELECT id, name, email, message, type, created_at FROM contact_messages ORDER BY id DESC LIMIT 100");
  res.json({ messages: rows });
}));

router.delete("/contact-messages/:id", requireAdmin, ah(async (req, res) => {
  const r = await db.run("DELETE FROM contact_messages WHERE id = ?", req.params.id);
  if (r.changes === 0) return res.status(404).json({ error: "No encontrado." });
  res.json({ ok: true });
}));

/* ---------- Menciones en video: solicitudes pagadas con RV ---------- */
router.get("/video-mentions", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    `SELECT m.id, m.user_id, m.name, m.name2, m.gender, m.comment, m.has_image, m.image,
            m.rv_cost, m.status, m.created_at, u.name AS user_name, u.email AS user_email
     FROM video_mentions m LEFT JOIN users u ON u.id = m.user_id
     ORDER BY m.id DESC LIMIT 100`);
  // Imágenes: tabla nueva (hasta 5); si una solicitud vieja no tiene filas
  // ahí, se usa su columna legacy `image` como única imagen.
  const byMention = {};
  if (rows.length) {
    const ids = rows.map((r) => r.id);
    const ph = ids.map(() => "?").join(",");
    const imgs = await db.all(
      `SELECT mention_id, image FROM video_mention_images
       WHERE mention_id IN (${ph}) ORDER BY mention_id, sort_order ASC, id ASC`, ...ids);
    for (const im of imgs) {
      if (!byMention[im.mention_id]) byMention[im.mention_id] = [];
      byMention[im.mention_id].push(im.image);
    }
  }
  const mentions = rows.map((m) => ({
    ...m,
    images: (byMention[m.id] && byMention[m.id].length) ? byMention[m.id] : (m.image ? [m.image] : []),
  }));
  res.json({ mentions });
}));

/* Descarga segura de una imagen de mención (solo admin).
 * El servidor vuelve a verificar los magic bytes JPG/PNG y sirve solo esos
 * bytes con Content-Type de imagen + nosniff: nada ejecutable puede pasar. */
router.get("/video-mentions/:id/images/:index", requireAdmin, ah(async (req, res) => {
  const m = await db.get("SELECT id, image FROM video_mentions WHERE id = ?", req.params.id);
  if (!m) return res.status(404).json({ error: "No encontrado." });
  const idx = Number(req.params.index);
  const rows = await db.all(
    "SELECT image FROM video_mention_images WHERE mention_id = ? ORDER BY sort_order ASC, id ASC", m.id);
  const list = rows.length ? rows.map((r) => r.image) : (m.image ? [m.image] : []);
  if (!Number.isInteger(idx) || idx < 0 || idx >= list.length)
    return res.status(404).json({ error: "No encontrado." });
  const mm = String(list[idx]).match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
  if (!mm) return res.status(400).json({ error: "Imagen inválida." });
  const buf = Buffer.from(mm[2], "base64");
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (!((mm[1] === "jpeg" && isJpeg) || (mm[1] === "png" && isPng)))
    return res.status(400).json({ error: "Imagen inválida." });
  const ext = mm[1] === "jpeg" ? "jpg" : "png";
  res.set("Content-Type", "image/" + mm[1]);
  res.set("Content-Disposition", `attachment; filename="mencion-${m.id}-${idx + 1}.${ext}"`);
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Cache-Control", "private, no-store");
  res.send(buf);
}));

router.post("/video-mentions/:id/status", requireAdmin, ah(async (req, res) => {
  const status = String((req.body || {}).status || "");
  if (!["aprobada", "rechazada", "pendiente"].includes(status))
    return res.status(400).json({ error: "Estado inválido." });
  const r = await db.run("UPDATE video_mentions SET status = ? WHERE id = ?", status, req.params.id);
  if (r.changes === 0) return res.status(404).json({ error: "No encontrado." });
  res.json({ ok: true });
}));

router.delete("/video-mentions/:id", requireAdmin, ah(async (req, res) => {
  const r = await db.run("DELETE FROM video_mentions WHERE id = ?", req.params.id);
  if (r.changes === 0) return res.status(404).json({ error: "No encontrado." });
  await db.run("DELETE FROM video_mention_images WHERE mention_id = ?", req.params.id);
  res.json({ ok: true });
}));

router.get("/messages", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
      `SELECT id, user_id, email, title, body, created_at, read_at
       FROM admin_messages
       ORDER BY created_at DESC
       LIMIT 100`
    );
  res.json({
    messages: rows.map((m) => ({
      id: m.id,
      para: m.user_id ? m.email || `usuario #${m.user_id}` : "TODOS",
      titulo: m.title,
      cuerpo: m.body,
      enviado: fmtDateTime(m.created_at),
      leido: !!m.read_at,
    })),
  });
}));

/* ---------- POST /api/admin/messages ----------
 * Body: { userId: number | "all", title, body } */
router.post("/messages", requireAdmin, ah(async (req, res) => {
  const { userId, title, body } = req.body || {};
  const t = String(title || "").trim();
  const b = String(body || "").trim();
  if (!t) return res.status(400).json({ error: "El título es requerido" });
  if (!b) return res.status(400).json({ error: "El mensaje es requerido" });

  if (userId === "all" || userId === undefined || userId === null) {
    await db.run(
      "INSERT INTO admin_messages (user_id, email, title, body) VALUES (NULL, NULL, ?, ?)"
    , t, b);
    const total = (await db.get("SELECT COUNT(*) AS n FROM users WHERE is_admin != 1")).n;
    return res.status(201).json({ ok: true, para: "todos", destinatarios: total });
  }

  const id = Number(userId);
  if (!id) return res.status(400).json({ error: "Usuario inválido" });
  const u = await db.get("SELECT id, email FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });

  await db.run(
    "INSERT INTO admin_messages (user_id, email, title, body) VALUES (?, ?, ?, ?)"
  , u.id, u.email, t, b);
  res.status(201).json({ ok: true, para: u.email });
}));

/* ============================================================
   COMUNIDAD — moderación (solo admin)
   ============================================================ */

/* GET /api/admin/community → todos los comentarios CON la identidad real
 * del autor (solo el admin puede ver quién escribió qué). */
router.get("/community", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
      `SELECT c.id, c.user_id, c.text, c.msg_type, c.photo_data, c.deleted_at, c.created_at, c.hidden,
              u.name AS nombre, u.email
       FROM community_comments c
       LEFT JOIN users u ON u.id = c.user_id
       ORDER BY c.created_at DESC
       LIMIT 200`
    );
  res.json({
    comentarios: rows.map((c) => ({
      id: c.id,
      texto: c.msg_type === "photo" ? "📷 Foto" : (c.text || ""),
      tipo: c.msg_type || "text",
      foto: c.msg_type === "photo" ? (c.photo_data || null) : null,
      fecha: c.created_at,
      eliminadoEl: c.deleted_at ? fmtFechaAbs(c.deleted_at) : null,
      oculto: c.hidden === 1,
      usuarioId: c.user_id,
      nombre: c.nombre || "(eliminado)",
      email: c.email || "—",
    })),
  });
}));

/* POST /api/admin/community/:id/hide → ocultar comentario inapropiado. */
router.post("/community/:id/hide", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Comentario inválido" });
  const r = await db.run("UPDATE community_comments SET hidden = 1 WHERE id = ?", id);
  if (!r.changes) return res.status(404).json({ error: "Comentario no encontrado" });
  res.json({ ok: true, oculto: true });
}));

/* POST /api/admin/community/:id/unhide → volver a mostrar. */
router.post("/community/:id/unhide", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Comentario inválido" });
  const r = await db.run("UPDATE community_comments SET hidden = 0 WHERE id = ?", id);
  if (!r.changes) return res.status(404).json({ error: "Comentario no encontrado" });
  res.json({ ok: true, oculto: false });
}));

/* ============ SEGURIDAD: IPs bloqueadas y usuarios baneados ============ */
const { blockIp, unblockIp, banUser, unbanUser, getClientIp } = require("../security");

/* GET /api/admin/blocked-ips → lista de IPs bloqueadas. */
router.get("/blocked-ips", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    "SELECT ip, reason, blocked_at, blocked_by FROM blocked_ips ORDER BY blocked_at DESC LIMIT 200"
  );
  res.json({ ips: rows });
}));

/* POST /api/admin/blocked-ips { ip, reason } → bloquear IP manualmente. */
router.post("/blocked-ips", requireAdmin, (req, res) => {
  const ip = String(req.body?.ip || "").trim();
  const reason = String(req.body?.reason || "Bloqueo manual").slice(0, 200);
  if (!ip) return res.status(400).json({ error: "IP requerida" });
  // No permitir bloquear la propia IP del admin por accidente.
  if (ip === getClientIp(req))
    return res.status(400).json({ error: "No puedes bloquear tu propia IP" });
  blockIp(ip, reason, "admin");
  res.json({ ok: true, ip });
});

/* DELETE /api/admin/blocked-ips/:ip → desbloquear IP. */
router.delete("/blocked-ips/:ip", requireAdmin, (req, res) => {
  const ip = String(req.params.ip || "").trim();
  if (!ip) return res.status(400).json({ error: "IP requerida" });
  unblockIp(ip);
  res.json({ ok: true, ip });
});

/* GET /api/admin/banned-users → lista de usuarios baneados. */
router.get("/banned-users", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    "SELECT id, name, email, country, ban_reason FROM users WHERE banned = 1 ORDER BY id DESC LIMIT 200"
  );
  res.json({ usuarios: rows });
}));

/* POST /api/admin/users/:id/ban { reason } → banear permanentemente. */
router.post("/users/:id/ban", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Usuario inválido" });
  const target = await db.get("SELECT id, is_admin FROM users WHERE id = ?", id);
  if (!target) return res.status(404).json({ error: "Usuario no encontrado" });
  if (target.is_admin === 1)
    return res.status(400).json({ error: "No se puede banear a un administrador" });
  const reason = String(req.body?.reason || "Violación de términos").slice(0, 200);
  banUser(id, reason);
  res.json({ ok: true, baneado: true });
}));

/* POST /api/admin/users/:id/unban → quitar el baneo. */
router.post("/users/:id/unban", requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "Usuario inválido" });
  unbanUser(id);
  res.json({ ok: true, baneado: false });
});

/* ============================================================
   CAMBIO DE CONTRASEÑA DEL ADMIN 🔑 (+ correo de respaldo)
   ============================================================
 * POST /api/admin/change-password
 *   { current_password, new_password, backup_email? }
 *
 * Seguridad: current_password debe ser la contraseña actual (si el admin
 * ya fijó una) o el ADMIN_CODE (credencial actual del acceso admin).
 * new_password: mínimo 6 caracteres. Se guarda con bcrypt.
 * backup_email: opcional; si se envía, se valida el formato y se guarda
 *   en users.backup_email (para futura recuperación de cuenta).
 */
function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim());
}

router.post("/change-password", requireAdmin, ah(async (req, res) => {
  const current = String(req.body?.current_password || "");
  const nuevo = String(req.body?.new_password || "");
  const backupEmail = String(req.body?.backup_email || "").trim().toLowerCase();

  if (nuevo.length < 6)
    return res.status(400).json({ error: "La nueva contraseña debe tener al menos 6 caracteres" });

  const admin = await db.get("SELECT id, password_hash FROM users WHERE id = ?", req.user.id);
  if (!admin) return res.status(404).json({ error: "Administrador no encontrado" });

  // Verificación: contraseña actual (si existe) o el código de admin.
  const adminCode = process.env.ADMIN_CODE || "";
  let ok = false;
  try {
    if (admin.password_hash && bcrypt.compareSync(current, admin.password_hash)) ok = true;
  } catch (e) { /* sigue */ }
  if (!ok && adminCode && current === adminCode) ok = true;
  if (!ok)
    return res.status(401).json({ error: "La contraseña actual (o código de admin) es incorrecta" });

  // Validar correo de respaldo si se proporcionó.
  if (backupEmail && !emailValido(backupEmail))
    return res.status(400).json({ error: "El correo de respaldo no tiene un formato válido" });

  const hash = bcrypt.hashSync(nuevo, 10);
  if (backupEmail) {
    await db.run("UPDATE users SET password_hash = ?, backup_email = ? WHERE id = ?", hash, backupEmail, admin.id);
  } else {
    await db.run("UPDATE users SET password_hash = ? WHERE id = ?", hash, admin.id);
  }
  res.json({
    ok: true,
    message: "Contraseña actualizada ✅" + (backupEmail ? " Correo de respaldo guardado 📧" : ""),
    backup_email: backupEmail || undefined,
  });
}));

/* GET /api/admin/backup-email → correo de respaldo actual del admin. */
router.get("/backup-email", requireAdmin, ah(async (req, res) => {
  const row = await db.get("SELECT backup_email FROM users WHERE id = ?", req.user.id);
  res.json({ backup_email: row?.backup_email || null });
}));

/* ---------- Banderas de advertencia (moderación comunitaria) ----------
 * GET  /api/admin/flagged → usuarios con bandera roja (level 4) pendientes
 *        de decisión: reactivar o denegar la rehabilitación.
 * POST /api/admin/users/:id/reactivate → borra sus flags (level → 0),
 *        chat_disabled=0, notifica al usuario.
 * POST /api/admin/users/:id/deny-reactivation → mantiene deshabilitado,
 *        notifica al usuario que su solicitud fue denegada. */
router.get("/flagged", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
      `SELECT u.id, u.name, u.email, u.chat_disabled,
              (SELECT COUNT(*) FROM user_flags f WHERE f.target_user_id = u.id) AS flags,
              (SELECT MAX(f.created_at) FROM user_flags f WHERE f.target_user_id = u.id) AS ultimo
       FROM users u
       WHERE (SELECT COUNT(*) FROM user_flags f WHERE f.target_user_id = u.id) >= 4
       ORDER BY ultimo DESC`
    );
  res.json({ flagged: rows });
}));

router.post("/users/:id/reactivate", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const u = await db.get("SELECT id, email, name FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  await db.run("DELETE FROM user_flags WHERE target_user_id = ?", id);
  await db.run("UPDATE users SET chat_disabled = 0 WHERE id = ?", id);
  try {
    await db.run(
      "INSERT INTO admin_messages (user_id, email, title, body) VALUES (?, ?, ?, ?)"
    , id, u.email, "✅ Tu cuenta fue rehabilitada",
      "El administrador revisó tu caso y rehabilitó tu cuenta. Ya puedes volver a chatear y publicar. Por favor mantén un buen comportamiento en la comunidad. 💛");
  } catch (e) { /* no bloquea */ }
  res.json({ ok: true, reactivado: true, email: u.email });
}));

router.post("/users/:id/deny-reactivation", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const u = await db.get("SELECT id, email, name FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  try {
    await db.run(
      "INSERT INTO admin_messages (user_id, email, title, body) VALUES (?, ?, ?, ?)"
    , id, u.email, "⛔ Rehabilitación denegada",
      "El administrador revisó tu caso y decidió no rehabilitar tu cuenta por ahora. Tu permiso para chatear sigue deshabilitado.");
  } catch (e) { /* no bloquea */ }
  res.json({ ok: true, denegado: true, email: u.email });
}));

/* ---------- GET /api/admin/users/:id/dms ----------
 * Conversaciones DM de un usuario: por cada contraparte (nombre, id),
 * los mensajes intercambiados ordenados por fecha. Incluye mensajes
 * aunque hayan expirado (si aún están en la tabla). Solo lectura. */
router.get("/users/:id/dms", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const u = await db.get("SELECT id, name, email FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });

  // Contrapartes: usuarios con los que intercambió DMs (en ambas direcciones).
  const peers = await db.all(
      `SELECT DISTINCT other.id, other.name, other.email
       FROM (
         SELECT to_user_id AS oid FROM private_messages WHERE from_user_id = ?
         UNION
         SELECT from_user_id AS oid FROM private_messages WHERE to_user_id = ?
       ) x
       JOIN users other ON other.id = x.oid
       ORDER BY other.name`
    , id, id);

  /* await Promise.all: peers.map con callback async devuelve promesas;
   * sin él, res.json serializaba [{}, {}] y el visor de DMs del panel
   * quedaba vacío (bug latente, descubierto al añadir las fotos). */
  const conversations = await Promise.all(peers.map(async (p) => {
    const msgs = await db.all(
        `SELECT id, from_user_id, to_user_id, text, msg_type, file_data, deleted_at, created_at, read_at, expires_at
         FROM private_messages
         WHERE (from_user_id = ? AND to_user_id = ?)
            OR (from_user_id = ? AND to_user_id = ?)
         ORDER BY created_at ASC, id ASC`
      , id, p.id, p.id, id);
    return {
      id: p.id,
      nombre: p.name || p.email,
      email: p.email,
      total: msgs.length,
      mensajes: msgs.map((m) => ({
        id: m.id,
        de: m.from_user_id === id ? "usuario" : "contraparte",
        deId: m.from_user_id,
        texto: m.text,
        tipo: m.msg_type || "text",
        foto: m.msg_type === "photo" ? (m.file_data || null) : null,
        fecha: fmtDateTime(m.created_at),
        leido: !!m.read_at,
        eliminadoEl: m.deleted_at ? fmtFechaAbs(m.deleted_at) : null,
        expirado: m.expires_at
          ? new Date(String(m.expires_at).replace(" ", "T") + "Z").getTime() < Date.now()
          : false,
      })),
    };
  }));

  res.json({ ok: true, usuario: { id: u.id, nombre: u.name, email: u.email }, conversaciones: conversations });
}));

/* ---------- POST /api/admin/users/:id/flag ----------
 * El admin agrega UNA bandera de advertencia al usuario manualmente.
 * Si ya tiene 4, no hace nada. Al llegar a 4: chat_disabled=1.
 * El admin no puede banderearse a sí mismo ni a otro admin. */
router.post("/users/:id/flag", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  if (id === req.user.id)
    return res.status(400).json({ error: "No puedes banderearte a ti mismo" });
  const target = await db.get("SELECT id, email, name, is_admin, chat_disabled FROM users WHERE id = ?", id);
  if (!target) return res.status(404).json({ error: "Usuario no encontrado" });
  if (target.is_admin === 1)
    return res.status(400).json({ error: "No puedes banderear al administrador" });

  // Un flag por reportero (el admin cuenta como un reportero).
  const existing = await db.get("SELECT id FROM user_flags WHERE target_user_id = ? AND reporter_user_id = ?", id, req.user.id);
  if (!existing) {
    await db.run(
      "INSERT INTO user_flags (target_user_id, reporter_user_id) VALUES (?, ?)"
    , id, req.user.id);
  }

  const level = await flagLevel(id);

  // Notificar al usuario de la advertencia manual del admin.
  const levelNames = ["blanca ⚪", "azul 🔵", "amarilla 🟡", "negra ⚫", "roja 🔴"];
  try {
    await db.run(
      "INSERT INTO admin_messages (user_id, email, title, body) VALUES (?, ?, ?, ?)"
    , id, target.email, "⚠️ Advertencia del administrador",
      `El administrador te envió una advertencia directa (bandera ${levelNames[level]}). ` +
      `Por favor evita ese comportamiento. Si llegas a la bandera roja, tu cuenta será deshabilitada para chatear.`);
  } catch (e) { /* no bloquea */ }

  // Bandera roja: deshabilitar chat (sin aviso "ultimadecision": lo hizo el admin).
  if (level >= 4 && target.chat_disabled !== 1) {
    await db.run("UPDATE users SET chat_disabled = 1 WHERE id = ?", id);
    try {
      await db.run(
        "INSERT INTO admin_messages (user_id, email, title, body) VALUES (?, ?, ?, ?)"
      , id, target.email, "🔴 Tu cuenta fue deshabilitada para chatear",
        `El administrador te puso bandera roja. Tu permiso para chatear y publicar contenido quedó deshabilitado.`);
    } catch (e) { /* no bloquea */ }
  }

  res.json({ ok: true, level });
}));

/* ---------- DELETE /api/admin/users/:id/flags ----------
 * El admin quita TODAS las banderas del usuario (nivel → 0).
 * Si el chat estaba deshabilitado por bandera roja, se reactiva.
 * Sin notificación "ultimadecision". */
router.delete("/users/:id/flags", requireAdmin, ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  const u = await db.get("SELECT id, email FROM users WHERE id = ?", id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  await db.run("DELETE FROM user_flags WHERE target_user_id = ?", id);
  await db.run("UPDATE users SET chat_disabled = 0 WHERE id = ?", id);
  res.json({ ok: true, level: 0 });
}));

/* ---------- GET /api/admin/community/recent ----------
 * Mensajes recientes del chat grupal para la vista en vivo del admin.
 * Sin anonimizar: el admin ve nombres reales. Incluye ocultos. */
router.get("/community/recent", requireAdmin, ah(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const rows = await db.all(
      `SELECT c.id, c.user_id, c.text, c.created_at, c.msg_type, c.photo_data, c.deleted_at, c.hidden,
              u.name, u.email, u.is_admin
       FROM community_comments c
       JOIN users u ON u.id = c.user_id
       ORDER BY c.created_at DESC
       LIMIT ?`
    , limit);
  res.json({
    ok: true,
    mensajes: rows.map((c) => ({
      id: c.id,
      userId: c.user_id,
      nombre: c.name || c.email,
      email: c.email,
      esAdmin: c.is_admin === 1,
      texto: c.msg_type === "photo" ? "📷 Foto" : (c.text || ""),
      tipo: c.msg_type,
      foto: c.msg_type === "photo" ? (c.photo_data || null) : null,
      fecha: fmtDateTime(c.created_at),
      eliminadoEl: c.deleted_at ? fmtFechaAbs(c.deleted_at) : null,
      oculto: c.hidden === 1,
    })),
  });
}));

/* ---------- 📊 Reportes de Muse para el administrador ---------- */
router.get("/reports", requireAdmin, ah(async (req, res) => {
  const rows = await db.all(
    "SELECT id, title, content, report_type, user_id, user_name, is_read, created_at FROM admin_reports ORDER BY id DESC LIMIT 50"
  );
  const unread = await db.get("SELECT COUNT(*) AS n FROM admin_reports WHERE is_read = 0");
  res.json({ ok: true, reports: rows, unread: unread ? unread.n : 0 });
}));

router.post("/reports/:id/read", requireAdmin, ah(async (req, res) => {
  await db.run("UPDATE admin_reports SET is_read = 1 WHERE id = ?", req.params.id);
  res.json({ ok: true });
}));

module.exports = { router, requireAdmin };
