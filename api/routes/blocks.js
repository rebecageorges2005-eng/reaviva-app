/* Reaviva API — bloqueo de usuario (App Store guideline 1.2).
 *
 *   POST   /api/blocks  { blocked_user_id } → bloquear a un usuario.
 *   DELETE /api/blocks/:blocked_id          → desbloquear.
 *   GET    /api/blocks                      → usuarios que YO bloqueé.
 *
 * Reglas:
 *   - No se puede bloquear a uno mismo ni al admin.
 *   - Bloquear es idempotente (segundo POST devuelve ok sin duplicar).
 *   - El bloqueo NO borra nada ni deshabilita el chat de nadie (eso es
 *     el sistema de flags): solo FILTRA LECTURAS del lado del usuario
 *     (ver community.js y dm.js). El admin sigue viendo TODO en sus
 *     reportes, como con deleted_at (retención aprobada 30 nov 2026).
 *
 * Helpers exportados para community.js y dm.js:
 *   isBlockedBetween(a, b) → true si hay bloqueo en cualquier sentido.
 *   blockDirection(me, other) → 'yo-lo-bloquee' | 'me-bloqueo' | null.
 *   getBlockedIds(userId) → Set con los ids que ese usuario bloqueó.
 */
"use strict";

const express = require("express");
const db = require("../db");
const { ah } = db;
const { requireAuth } = require("./auth");
const { displayProfile } = require("../plan");

const router = express.Router();

/* ¿Hay bloqueo entre a y b, en cualquier sentido? */
async function isBlockedBetween(a, b) {
  if (!a || !b || a === b) return false;
  const row = await db.get(
    `SELECT 1 AS x FROM user_blocks
     WHERE (blocker_id = ? AND blocked_id = ?)
        OR (blocker_id = ? AND blocked_id = ?)
     LIMIT 1`
  , a, b, b, a);
  return !!row;
}

/* ¿En qué sentido va el bloqueo? null si no hay ninguno. */
async function blockDirection(me, other) {
  if (!me || !other || me === other) return null;
  const row = await db.get(
    `SELECT blocker_id FROM user_blocks
     WHERE (blocker_id = ? AND blocked_id = ?)
        OR (blocker_id = ? AND blocked_id = ?)
     LIMIT 1`
  , me, other, other, me);
  if (!row) return null;
  return row.blocker_id === me ? "yo-lo-bloquee" : "me-bloqueo";
}

/* Ids que userId bloqueó (para filtrar lecturas). */
async function getBlockedIds(userId) {
  const rows = await db.all(
    "SELECT blocked_id FROM user_blocks WHERE blocker_id = ?", userId);
  return new Set(rows.map((r) => r.blocked_id));
}

/* POST /api/blocks { blocked_user_id } — bloquear (idempotente). */
router.post("/", requireAuth, ah(async (req, res) => {
  const me = req.user;
  const targetId = Number(req.body?.blocked_user_id);
  if (!targetId || targetId === me.id)
    return res.status(400).json({ error: "Usuario inválido" });
  const target = await db.get(
    "SELECT id, is_admin, deleted_at FROM users WHERE id = ?", targetId);
  if (!target || target.deleted_at)
    return res.status(404).json({ error: "Usuario no encontrado" });
  if (target.is_admin === 1)
    return res.status(400).json({ error: "No puedes bloquear al administrador" });
  await db.run(
    "INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?)"
  , me.id, targetId);
  res.json({ ok: true, bloqueado: true });
}));

/* DELETE /api/blocks/:blocked_id — desbloquear (idempotente). */
router.delete("/:blocked_id", requireAuth, ah(async (req, res) => {
  const targetId = Number(req.params.blocked_id);
  if (!targetId)
    return res.status(400).json({ error: "Usuario inválido" });
  await db.run(
    "DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?"
  , req.user.id, targetId);
  res.json({ ok: true, bloqueado: false });
}));

/* GET /api/blocks — usuarios que YO bloqueé (para gestionarlos). */
router.get("/", requireAuth, ah(async (req, res) => {
  const rows = await db.all(
    `SELECT u.id, u.name, u.photo, u.subscribed, u.is_admin, u.country_code,
            b.created_at AS bloqueado_el
     FROM user_blocks b
     JOIN users u ON u.id = b.blocked_id
     WHERE b.blocker_id = ?
     ORDER BY b.created_at DESC`
  , req.user.id);
  res.json({
    bloqueados: rows.map((u) => ({
      ...displayProfile(u),
      bloqueadoEl: u.bloqueado_el || null,
    })),
  });
}));

module.exports = { router, isBlockedBetween, blockDirection, getBlockedIds };
