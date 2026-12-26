/* Reaviva — push de mensajes nuevos (orden de Georges, 26 dic 2026).
 * Aviso genérico: NUNCA incluye texto, nombre ni contenido del mensaje.
 * Respeta bloqueos en cualquier sentido, cuentas baneadas/eliminadas
 * y nunca avisa al propio remitente. Fallos no rompen el envío del
 * mensaje (se llama sin await en las rutas). */
"use strict";
const db = require("./db");
const { sendExpoPush } = require("./push");

async function tokensFor(userIds) {
  if (!userIds.length) return [];
  const ph = userIds.map(() => "?").join(",");
  const rows = await db.all(
    `SELECT pt.token FROM push_tokens pt JOIN users u ON u.id = pt.user_id
     WHERE pt.user_id IN (${ph})
       AND COALESCE(u.banned,0) = 0 AND u.deleted_at IS NULL`, ...userIds);
  return rows.map((r) => r.token);
}

async function sendTo(userIds, title, body, url, fetchImpl) {
  const tokens = await tokensFor(userIds);
  if (!tokens.length) return { sent: 0, failed: 0, skipped: true };
  const r = await sendExpoPush(
    tokens.map((to) => ({ to, title, body, data: { url, type: "message" } })),
    { fetchImpl });
  for (const dead of r.deadTokens || []) {
    try { await db.run("DELETE FROM push_tokens WHERE token = ?", dead); } catch {}
  }
  return r;
}

/* Mensaje privado: avisa solo al destinatario. */
async function notifyPrivateMessage(fromId, toId, opts = {}) {
  fromId = Number(fromId); toId = Number(toId);
  if (!fromId || !toId || fromId === toId) return { sent: 0, skipped: true };
  const blocked = await db.get(
    `SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?)
     OR (blocker_id=? AND blocked_id=?) LIMIT 1`, fromId, toId, toId, fromId);
  if (blocked) return { sent: 0, skipped: true };
  const sender = await db.get(
    "SELECT banned, deleted_at FROM users WHERE id=?", fromId);
  if (!sender || sender.banned === 1 || sender.deleted_at)
    return { sent: 0, skipped: true };
  return sendTo([toId], "Reaviva tu Fe 💛", "Tienes un mensaje nuevo",
    "/(app)/(tabs)/conversaciones", opts.fetchImpl);
}

/* Comunidad: avisa a los demás usuarios con token, menos quienes
 * bloquearon al autor o fueron bloqueados por él. */
async function notifyCommunityMessage(fromId, opts = {}) {
  fromId = Number(fromId);
  if (!fromId) return { sent: 0, skipped: true };
  const sender = await db.get(
    "SELECT banned, deleted_at FROM users WHERE id=?", fromId);
  if (!sender || sender.banned === 1 || sender.deleted_at)
    return { sent: 0, skipped: true };
  const rows = await db.all(
    `SELECT DISTINCT pt.user_id FROM push_tokens pt
     JOIN users u ON u.id = pt.user_id
     WHERE pt.user_id != ? AND COALESCE(u.banned,0)=0 AND u.deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM user_blocks b
         WHERE (b.blocker_id=pt.user_id AND b.blocked_id=?)
            OR (b.blocker_id=? AND b.blocked_id=pt.user_id))`,
    fromId, fromId, fromId);
  return sendTo(rows.map((r) => r.user_id), "Reaviva tu Fe 💛",
    "Hay un mensaje nuevo en la comunidad",
    "/(app)/(tabs)/comunidad", opts.fetchImpl);
}

module.exports = { notifyPrivateMessage, notifyCommunityMessage };
