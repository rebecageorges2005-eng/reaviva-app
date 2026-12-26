/* Reaviva API — notificaciones diarias del programa e insignias.
 *
 *   GET  /api/notifications              → avisos sin leer del usuario
 *   POST /api/notifications/:id/read     → marcar un aviso como leído
 *   GET  /api/notifications/badges       → { dm, community, total }
 *        contadores para las insignias de Mensajes y Comunidad en
 *        web y móvil (orden de Georges, 23 dic 2026: aviso en todos
 *        los dispositivos si hay chat privado o actividad en la
 *        comunidad). El conteo de comunidad es del servidor
 *        (community_read_state), así la insignia coincide entre
 *        dispositivos; la primera vez se parte del último mensaje
 *        existente para no mostrar todo el historial como nuevo.
 *   POST /api/notifications/community/read → marca la comunidad leída
 *   POST /api/notifications/push-token   → guarda el token push del
 *        dispositivo (Expo Push; el aviso diario lo envía a las
 *        8:00 am America/La_Paz vía exp.host → FCM/APNs)
 *   POST /api/admin/daily-notifications  → generar el aviso del día
 *        (SOLO admin; lo dispara el cron externo del agente principal.
 *        Body opcional: { "dayKey": "YYYY-MM-DD" } para reponer un día
 *        concreto; sin dayKey usa hoy en America/La_Paz. La generación
 *        es idempotente: re-ejecutarla el mismo día no duplica avisos
 *        ni correos. Ver api/DAILY_NOTIFICATIONS.md.)
 *
 * El aviso en app lo muestra el banner de la pantalla principal
 * (web/app.js: checkDailyNotifications) y se cierra marcándolo leído.
 */
"use strict";

const express = require("express");
const db = require("../db");
const { ah } = db;
const { requireAuth } = require("./auth");
const { generateDailyNotifications, ensureTable } = require("../daily-notifications");

/* --- Avisos del usuario --- */
const router = express.Router();

router.get("/", requireAuth, ah(async (req, res) => {
  await ensureTable();
  const rows = await db.all(
    `SELECT id, day_key, program_day, title, body, created_at
     FROM user_notifications
     WHERE user_id = ? AND read_at IS NULL
     ORDER BY created_at DESC LIMIT 10`,
    req.user.id);
  res.json({
    notifications: rows.map((r) => ({
      id: r.id,
      dayKey: r.day_key,
      programDay: r.program_day,
      titulo: r.title,
      cuerpo: r.body,
      fecha: r.created_at,
    })),
  });
}));

/* --- Insignias de mensajes (DM + comunidad), 23 dic 2026 --- */

async function ensureBadgeTables() {
  await db.run(`CREATE TABLE IF NOT EXISTS community_read_state (
    user_id INTEGER PRIMARY KEY REFERENCES users(id),
    last_read_id INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  await db.run(`CREATE TABLE IF NOT EXISTS push_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    token TEXT NOT NULL,
    platform TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, token)
  )`);
}

/* DM sin leer: misma regla que GET /api/dm/unread-count (routes/dm.js). */
async function dmUnread(userId) {
  const r = await db.get(
    `SELECT COUNT(*) AS n FROM private_messages
     WHERE to_user_id = ? AND read_at IS NULL AND deleted_at IS NULL
       AND (expires_at IS NULL OR expires_at > datetime('now'))
       AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = ? AND b.blocked_id = private_messages.from_user_id)
       AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = private_messages.from_user_id AND b.blocked_id = ?)`,
    userId, userId, userId);
  return (r && r.n) || 0;
}

/* Último id visible de la comunidad para este usuario (0 si no hay). */
async function communityMaxId(userId) {
  const r = await db.get(
    `SELECT COALESCE(MAX(c.id), 0) AS m FROM community_comments c
     WHERE c.hidden = 0 AND c.deleted_at IS NULL
       AND (c.msg_type = 'photo' OR c.expires_at IS NULL OR c.expires_at > datetime('now'))`);
  return (r && r.m) || 0;
}

/* Estado de lectura de comunidad; la primera vez parte del último
 * mensaje existente (el historial no cuenta como nuevo). */
async function communityLastRead(userId) {
  const row = await db.get(
    "SELECT last_read_id FROM community_read_state WHERE user_id = ?", userId);
  if (row) return row.last_read_id || 0;
  const start = await communityMaxId(userId);
  await db.run(
    "INSERT OR IGNORE INTO community_read_state (user_id, last_read_id) VALUES (?, ?)",
    userId, start);
  return start;
}

async function communityUnread(userId) {
  const lastRead = await communityLastRead(userId);
  const r = await db.get(
    `SELECT COUNT(*) AS n FROM community_comments c
     WHERE c.id > ? AND c.user_id != ?
       AND c.hidden = 0 AND c.deleted_at IS NULL
       AND (c.msg_type = 'photo' OR c.expires_at IS NULL OR c.expires_at > datetime('now'))
       AND NOT EXISTS (SELECT 1 FROM hidden_messages h WHERE h.user_id = ? AND h.message_id = c.id)
       AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = ? AND b.blocked_id = c.user_id)`,
    lastRead, userId, userId, userId);
  return (r && r.n) || 0;
}

router.get("/badges", requireAuth, ah(async (req, res) => {
  await ensureBadgeTables();
  const [dm, community] = [await dmUnread(req.user.id), await communityUnread(req.user.id)];
  res.json({ dm, community, total: dm + community });
}));

router.post("/community/read", requireAuth, ah(async (req, res) => {
  await ensureBadgeTables();
  const maxId = await communityMaxId(req.user.id);
  await db.run(
    `INSERT INTO community_read_state (user_id, last_read_id, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       last_read_id = MAX(last_read_id, excluded.last_read_id),
       updated_at = datetime('now')`,
    req.user.id, maxId);
  res.json({ ok: true, community: 0 });
}));

/* Guarda el token push del dispositivo (26 dic 2026: proyecto
 * Firebase «reaviva-tu-fe» creado; la app registra su token de Expo
 * Push Service y el aviso diario se envía vía exp.host → FCM/APNs,
 * ver api/push.js). Un mismo dispositivo que cambia de cuenta pasa
 * a ser solo de la cuenta actual: se borra el token de otros
 * usuarios para no mandarle el aviso de otra persona. */
router.post("/push-token", requireAuth, ah(async (req, res) => {
  await ensureBadgeTables();
  const token = String((req.body && req.body.token) || "").trim();
  const platform = String((req.body && req.body.platform) || "").trim().toLowerCase();
  if (!token || token.length > 512 || !["ios", "android", "web"].includes(platform)) {
    return res.status(400).json({ error: "Token o plataforma no válidos." });
  }
  await db.run(
    "DELETE FROM push_tokens WHERE token = ? AND user_id != ?",
    token, req.user.id);
  await db.run(
    `INSERT INTO push_tokens (user_id, token, platform, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, token) DO UPDATE SET
       platform = excluded.platform, updated_at = datetime('now')`,
    req.user.id, token, platform);
  res.json({ ok: true });
}));

router.post("/:id/read", requireAuth, ah(async (req, res) => {
  await ensureTable();
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: "ID inválido" });
  await db.run(
    `UPDATE user_notifications SET read_at = datetime('now')
     WHERE id = ? AND user_id = ?`,
    id, req.user.id);
  res.json({ ok: true });
}));

/* --- Disparo diario (solo admin) --- */
const adminRouter = express.Router();

adminRouter.post("/daily-notifications", requireAuth, ah(async (req, res) => {
  if (req.user.is_admin !== 1) {
    return res.status(403).json({ error: "Solo administradores" });
  }
  const dayKey = req.body?.dayKey ? String(req.body.dayKey) : undefined;
  const summary = await generateDailyNotifications({ dayKey });
  console.log(`[daily-notifications] día ${summary.dayKey}: ` +
    `${summary.generated} generados, ${summary.emailed} correos, ` +
    `${summary.pushed || 0} push, ` +
    `${summary.skipped} ya tenían aviso, ${summary.failures.length} fallos`);
  res.json({ ok: true, ...summary });
}));

module.exports = { notificationsRouter: router, dailyAdminRouter: adminRouter };
