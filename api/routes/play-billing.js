/* Reaviva API — Google Play Billing (compras dentro de la app Android).
 *
 * Flujo (el cliente NUNCA decide el beneficio: todo se verifica aquí):
 *  1. La app compra en Google Play (expo-iap) y recibe un purchaseToken.
 *  2. La app: POST /api/billing/play/verify { productId, purchaseToken }
 *  3. Este endpoint verifica la compra contra la Google Play Developer API
 *     (subscriptionsv2 para planes, products para paquetes RV) con una
 *     cuenta de servicio, y solo entonces otorga el plan o acredita los RV.
 *  4. La app marca la compra como terminada (finishTransaction) DESPUÉS
 *     de que este endpoint responde ok — nunca antes. Así, si la app se
 *     cierra a mitad de camino, la compra queda pendiente y se recupera
 *     con getAvailablePurchases() en el próximo inicio.
 *
 * Productos (IDs de Google Play — deben crearse en Play Console con
 * EXACTAMENTE estos IDs; los precios de la tienda los fija Georges ahí,
 * pero deben coincidir con los de la web: mensual $4.99, anual $39.99):
 *   reaviva_monthly → Plan Mensual $4.99
 *   reaviva_annual  → Plan Anual   $39.99
 *   rv_120 → 120 RV $12 · rv_300 → 300 RV $25 · rv_700 → 700 RV $50
 *
 * Idempotencia: cada compra queda registrada en play_purchases con
 * purchase_token UNIQUE — verificar el mismo token dos veces otorga el
 * beneficio UNA sola vez. Un token otorgado a un usuario NO puede ser
 * reclamado por otro (403).
 *
 * Unificación de planes: el plan se guarda en users (subscribed,
 * plan_type, plan_expires_at) igual que el webhook de PayPal, así que
 * un usuario con plan web lo ve activo en la app y viceversa. Si la
 * suscripción de Play vence y NO hay suscripción PayPal ACTIVA, el plan
 * se retira (el mismo chequeo de requireAuth lo hace al expirar
 * plan_expires_at). El servidor NO consume ni confirma compras: eso lo
 * hace el cliente con finishTransaction (isConsumable=true en RV para
 * poder volver a comprar el mismo pack).
 *
 * Credenciales: SOLO desde variables de entorno. Nada hardcodeado,
 * nada logueado:
 *   GOOGLE_PLAY_SERVICE_ACCOUNT_JSON — JSON completo de la clave de la
 *     cuenta de servicio (una sola línea). Sin ella, /verify da 503.
 *   GOOGLE_PLAY_PACKAGE_NAME — paquete de la app (por defecto com.reaviva.app).
 * Variables SOLO para pruebas locales (apuntan a un servidor falso):
 *   GOOGLE_PLAY_API_BASE, GOOGLE_OAUTH_TOKEN_URL.
 */
"use strict";

const crypto = require("crypto");
const express = require("express");
const db = require("../db");
const { ah } = db;
const { requireAuth } = require("./auth");
const { getRV } = require("../spam");
const { getPlanType } = require("../plan");

const router = express.Router();

/* Catálogo de productos de Play. `plan` es el valor que se guarda en
 * users.plan_type ('yearly'/'monthly', igual que el webhook de PayPal);
 * `planType` es el valor que devuelve getPlanType() ('annual'/'monthly'). */
const PRODUCTS = {
  reaviva_monthly: {
    kind: "subscription", plan: "monthly", planType: "monthly",
    price: "4.99", currency: "USD", rvBonus: 50,
    label: "Plan Mensual", detalle: "Acceso total al programa, se renueva cada mes",
  },
  reaviva_annual: {
    kind: "subscription", plan: "yearly", planType: "annual",
    price: "39.99", currency: "USD", rvBonus: 200,
    label: "Plan Anual", detalle: "Acceso total al programa, se renueva cada año",
  },
  rv_120: {
    kind: "rv", rv: 120, amount: "12.00", currency: "USD",
    label: "120 RV", detalle: "60 links o 96 imágenes",
  },
  rv_300: {
    kind: "rv", rv: 300, amount: "25.00", currency: "USD", popular: true,
    label: "300 RV", detalle: "150 links o 240 imágenes · Más popular",
  },
  rv_700: {
    kind: "rv", rv: 700, amount: "50.00", currency: "USD",
    label: "700 RV", detalle: "350 links o 560 imágenes · Mejor valor",
  },
};

const PACKAGE_NAME = String(process.env.GOOGLE_PLAY_PACKAGE_NAME || "com.reaviva.app").trim();
const PLAY_API_BASE = String(process.env.GOOGLE_PLAY_API_BASE || "https://androidpublisher.googleapis.com").replace(/\/$/, "");
const OAUTH_TOKEN_URL = String(process.env.GOOGLE_OAUTH_TOKEN_URL || "https://oauth2.googleapis.com/token");
const ANDROID_PUBLISHER_SCOPE = "https://www.googleapis.com/auth/androidpublisher";

/* --- Cuenta de servicio (solo de entorno, nunca de archivo ni de código) --- */
let serviceAccount = null;
let serviceAccountError = null;
function loadServiceAccount() {
  if (serviceAccount || serviceAccountError) return serviceAccount;
  const raw = String(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON || "").trim();
  if (!raw) { serviceAccountError = "sin configurar"; return null; }
  try {
    const j = JSON.parse(raw);
    if (!j.client_email || !j.private_key) throw new Error("falta client_email o private_key");
    serviceAccount = j;
  } catch (e) {
    serviceAccountError = e.message;
    console.error("[play] GOOGLE_PLAY_SERVICE_ACCOUNT_JSON inválido:", e.message);
  }
  return serviceAccount;
}

function playConfigured() {
  return !!loadServiceAccount();
}

/* --- OAuth2 con cuenta de servicio (JWT RS256 firmado con crypto) --- */
const b64url = (v) => Buffer.from(v).toString("base64url");
let tokenCache = { token: null, exp: 0 };

async function googleAccessToken() {
  const sa = loadServiceAccount();
  if (!sa) throw new Error("Google Play no configurado");
  if (tokenCache.token && Date.now() < tokenCache.exp - 60000) return tokenCache.token;
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss: sa.client_email,
    scope: ANDROID_PUBLISHER_SCOPE,
    aud: OAUTH_TOKEN_URL,
    iat: now,
    exp: now + 3600,
  };
  const unsigned = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const sig = crypto.sign("RSA-SHA256", Buffer.from(unsigned, "utf8"), sa.private_key);
  const assertion = `${unsigned}.${b64url(sig)}`;
  const r = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(assertion)}`,
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new Error(`OAuth de Google falló: HTTP ${r.status} ${t.slice(0, 200)}`);
  }
  const j = await r.json();
  if (!j.access_token) throw new Error("Google no devolvió access_token");
  tokenCache = { token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return tokenCache.token;
}

/* GET autenticado contra la Play Developer API.
 * Devuelve { status, json } (json=null si el cuerpo no es JSON). */
async function googleGet(path) {
  const token = await googleAccessToken();
  const r = await fetch(`${PLAY_API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  let j = null;
  try { j = await r.json(); } catch { /* cuerpo vacío (p. ej. 204) */ }
  return { status: r.status, ok: r.ok, json: j };
}

function toDbDate(iso) {
  // Google devuelve ISO ("2026-12-27T13:00:00Z"); la base guarda
  // "YYYY-MM-DD HH:MM:SS" (mismo formato que datetime('now')) porque
  // requireAuth NO sabe parsear el ISO con "T...Z" (da NaN y el plan
  // nunca vencería). Todo en UTC.
  const d = new Date(String(iso || ""));
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 19).replace("T", " ");
}

/* --- Verificación contra Google --- */

/* Suscripción: GET purchases.subscriptionsv2/tokens/{token}.
 * Devuelve el lineItem del producto pedido, o { error }.
 * Google responde 404/410 cuando el token no existe o ya no es válido. */
async function verifySubscription(productId, purchaseToken) {
  const { status, ok, json } = await googleGet(
    `/androidpublisher/v3/applications/${encodeURIComponent(PACKAGE_NAME)}` +
    `/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`);
  if (status === 404 || status === 410)
    return { error: "not_found" };
  if (!ok)
    throw new Error(`Play subscriptionsv2 falló: HTTP ${status}`);
  const line = (json.lineItems || []).find((li) => li.productId === productId);
  if (!line) return { error: "wrong_product" };
  return { state: json.subscriptionState, line, raw: json };
}

/* Consumible RV: GET purchases.products/{productId}/tokens/{token}.
 * purchaseState: 0 = comprado, 1 = cancelado. */
async function verifyProduct(productId, purchaseToken) {
  const { status, ok, json } = await googleGet(
    `/androidpublisher/v3/applications/${encodeURIComponent(PACKAGE_NAME)}` +
    `/purchases/products/${encodeURIComponent(productId)}` +
    `/tokens/${encodeURIComponent(purchaseToken)}`);
  if (status === 404 || status === 410)
    return { error: "not_found" };
  if (!ok)
    throw new Error(`Play products falló: HTTP ${status}`);
  return { purchaseState: Number(json.purchaseState), raw: json };
}

/* --- Otorgar beneficios (idempotentes) --- */

/* Bono RV por pago de suscripción (igual que PayPal: mensual +50,
 * anual +200). Una vez por periodo: el marcador incluye el vencimiento,
 * así re-verificar el mismo periodo no duplica. */
async function grantSubscriptionBonus(user, product, purchaseToken, expiryMs) {
  const marker = `PLAY-BONO-${purchaseToken}-${expiryMs}`;
  const dup = await db.get(
    "SELECT id FROM credit_purchases WHERE paypal_order_id = ? LIMIT 1", marker);
  if (dup) return 0;
  await db.run(
    `INSERT INTO credit_purchases
       (user_id, pack_credits, amount_usd, paypal_order_id, status, created_at)
     VALUES (?, ?, 0, ?, 'play_bonus', datetime('now'))`
  , user.id, product.rvBonus, marker);
  await db.run("UPDATE users SET credits = COALESCE(credits, 0) + ? WHERE id = ?", product.rvBonus, user.id);
  return product.rvBonus;
}

async function grantSubscription(user, product, productId, purchaseToken, verified) {
  const expiryMs = Date.parse(verified.line.expiryTime || "");
  const state = verified.state;
  const stillActive =
    state === "SUBSCRIPTION_STATE_ACTIVE" ||
    state === "SUBSCRIPTION_STATE_IN_GRACE_PERIOD" ||
    ((state === "SUBSCRIPTION_STATE_CANCELED" ||
      state === "SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED") &&
     !isNaN(expiryMs) && expiryMs > Date.now());
  if (!stillActive) {
    // Vencida: si era LA suscripción activa de este usuario y no tiene
    // PayPal ACTIVO, se retira el plan (el RV se conserva, como en PayPal).
    if (state === "SUBSCRIPTION_STATE_EXPIRED" || (!isNaN(expiryMs) && expiryMs <= Date.now())) {
      const me = await db.get("SELECT play_subscription_token FROM users WHERE id = ?", user.id);
      if (me && me.play_subscription_token === purchaseToken) {
        const pp = await db.get(
          "SELECT status FROM paypal_subscriptions WHERE email = ?",
          String(user.email || "").toLowerCase());
        if (!pp || pp.status !== "ACTIVE") {
          await db.run(
            "UPDATE users SET subscribed = 0, plan_type = NULL, plan_expires_at = NULL, play_subscription_token = NULL WHERE id = ?",
            user.id);
        }
        await db.run(
          "UPDATE play_purchases SET status = 'expired', updated_at = datetime('now') WHERE purchase_token = ?",
          purchaseToken);
      }
    }
    return { ok: false, error: "La suscripción ya no está activa en Google Play." };
  }
  if (isNaN(expiryMs)) return { ok: false, error: "Google no devolvió fecha de vencimiento." };

  const prev = await db.get("SELECT * FROM play_purchases WHERE purchase_token = ?", purchaseToken);
  if (prev && Number(prev.expiry_ms) === expiryMs && prev.product_id === productId) {
    return { ok: true, already: true, planType: product.planType, vence: prev.expiry_ms };
  }

  const venceDb = toDbDate(verified.line.expiryTime);
  await db.run(
    `INSERT INTO play_purchases
       (user_id, product_id, purchase_token, kind, status, amount_usd, rv_credits, expiry_ms, created_at, updated_at)
     VALUES (?, ?, ?, 'subscription', 'granted', ?, 0, ?, datetime('now'), datetime('now'))
     ON CONFLICT(purchase_token) DO UPDATE SET
       product_id = excluded.product_id,
       status = 'granted',
       expiry_ms = excluded.expiry_ms,
       updated_at = datetime('now')`
  , user.id, productId, purchaseToken, product.price, expiryMs);
  await db.run(
    `UPDATE users SET subscribed = 1, plan_type = ?, plan_expires_at = ?, play_subscription_token = ?
     WHERE id = ?`
  , product.plan, venceDb, purchaseToken, user.id);

  const bonus = await grantSubscriptionBonus(user, product, purchaseToken, expiryMs);
  return { ok: true, already: false, planType: product.planType, vence: expiryMs, bonus };
}

async function grantRv(user, product, productId, purchaseToken, verified) {
  if (verified.purchaseState !== 0)
    return { ok: false, error: "La compra fue cancelada en Google Play." };
  const prev = await db.get("SELECT * FROM play_purchases WHERE purchase_token = ?", purchaseToken);
  if (prev) {
    return { ok: true, already: true, rvAgregados: Number(prev.rv_credits), rv: await getRV(user.id) };
  }
  const orderId = `PLAY-RV-${purchaseToken}`;
  await db.run(
    `INSERT INTO play_purchases
       (user_id, product_id, purchase_token, kind, status, amount_usd, rv_credits, created_at, updated_at)
     VALUES (?, ?, ?, 'rv', 'granted', ?, ?, datetime('now'), datetime('now'))
     ON CONFLICT(purchase_token) DO NOTHING`
  , user.id, productId, purchaseToken, product.amount, product.rv);
  await db.run(
    `INSERT INTO credit_purchases
       (user_id, pack_credits, amount_usd, paypal_order_id, status, created_at)
     VALUES (?, ?, ?, ?, 'completed', datetime('now'))
     ON CONFLICT(paypal_order_id) DO NOTHING`
  , user.id, product.rv, product.amount, orderId);
  await db.run("UPDATE users SET credits = COALESCE(credits, 0) + ? WHERE id = ?", product.rv, user.id);
  return { ok: true, already: false, rvAgregados: product.rv, rv: await getRV(user.id) };
}

/* --- Rutas --- */

/* GET /api/billing/play/products → catálogo público (como /api/rv/packs). */
router.get("/play/products", (req, res) => {
  res.json({
    configured: playConfigured(),
    products: Object.entries(PRODUCTS).map(([id, p]) => ({
      id,
      kind: p.kind,
      label: p.label,
      detalle: p.detalle,
      price: p.price,
      currency: p.currency,
      rv: p.rv || null,
      plan: p.plan || null,
      popular: !!p.popular,
    })),
  });
});

/* POST /api/billing/play/verify { productId, purchaseToken }
 * Verifica la compra en Google Play y otorga el plan o los RV.
 * Requiere sesión. Idempotente por purchaseToken. */
router.post("/play/verify", requireAuth, ah(async (req, res) => {
  const productId = String(req.body?.productId || "").trim();
  const purchaseToken = String(req.body?.purchaseToken || "").trim();
  const product = PRODUCTS[productId];
  if (!product) return res.status(400).json({ error: "Producto inválido" });
  if (!purchaseToken) return res.status(400).json({ error: "Falta el token de compra" });
  if (!playConfigured())
    return res.status(503).json({ error: "Los pagos en la app no están configurados todavía" });

  // Propiedad: un token otorgado a otro usuario no se puede reclamar.
  const prev = await db.get("SELECT user_id, kind FROM play_purchases WHERE purchase_token = ?", purchaseToken);
  if (prev && Number(prev.user_id) !== Number(req.user.id))
    return res.status(403).json({ error: "Esta compra pertenece a otra cuenta" });

  try {
    if (product.kind === "subscription") {
      const verified = await verifySubscription(productId, purchaseToken);
      if (verified.error === "not_found")
        return res.status(400).json({ error: "No se encontró la compra en Google Play" });
      if (verified.error === "wrong_product")
        return res.status(400).json({ error: "La compra no corresponde a este producto" });
      const out = await grantSubscription(req.user, product, productId, purchaseToken, verified);
      if (!out.ok) return res.status(400).json({ error: out.error });
      // planType actual según la base (por si el usuario también tiene PayPal).
      const fresh = await db.get("SELECT * FROM users WHERE id = ?", req.user.id);
      return res.json({
        ok: true,
        granted: "plan",
        planType: fresh ? getPlanType(fresh) : product.planType,
        yaAcreditado: !!out.already,
        vence: out.vence ? new Date(out.vence).toISOString() : null,
        rvBonus: out.bonus || 0,
        rv: await getRV(req.user.id),
      });
    }

    // Consumible RV: si ya está otorgado, no se vuelve a llamar a Google
    // (tras consumirlo, Google puede responder 404 al mismo token).
    if (prev) {
      const done = await db.get("SELECT rv_credits FROM play_purchases WHERE purchase_token = ?", purchaseToken);
      return res.json({
        ok: true,
        granted: "rv",
        yaAcreditado: true,
        rvAgregados: Number(done?.rv_credits || product.rv),
        rv: await getRV(req.user.id),
      });
    }
    const verified = await verifyProduct(productId, purchaseToken);
    if (verified.error === "not_found")
      return res.status(400).json({ error: "No se encontró la compra en Google Play" });
    const out = await grantRv(req.user, product, productId, purchaseToken, verified);
    if (!out.ok) return res.status(400).json({ error: out.error });
    return res.json({ ok: true, granted: "rv", yaAcreditado: !!out.already, rvAgregados: out.rvAgregados, rv: out.rv });
  } catch (e) {
    console.error("[play] error verificando compra:", e.message);
    return res.status(502).json({ error: "No se pudo verificar la compra con Google Play" });
  }
}));

module.exports = { router, PRODUCTS, playConfigured };
