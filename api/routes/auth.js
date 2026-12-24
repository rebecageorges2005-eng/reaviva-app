/* Reaviva API — auth: signup / login / me + JWT middleware */
"use strict";

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const db = require("../db");
const { ah } = db;
const { sendVerificationEmail, sendWelcomeEmail, sendLoginAlertEmail, sendPasswordResetCodeEmail, verifyUnsubscribeToken } = require("../email");
const { normalizeLanguage, languageOrDefault, SUPPORTED_LANGUAGES } = require("../language");

/* Versión vigente de términos + privacidad (fecha de la última
 * actualización publicada en web/terminos.html y web/privacidad.html).
 * Se guarda con la aceptación de cada registro. */
const TERMS_VERSION = "2026-12-23";
const { getPlanType, billingAccess } = require("../plan");
const {
  getClientIp,
  isPrivateIp,
  rateLimit,
  recordFailedLogin,
  clearFailedLogins,
  isBanned,
} = require("../security");

const router = express.Router();

/* Rate limits de autenticación (por IP):
 * - login: 10 intentos / 15 min (anti fuerza bruta)
 * - signup: 5 / hora (anti cuentas spam)
 * - admin-login: 10 / 15 min */
// Límites razonables por IP real (trust proxy activo tras Render):
// no bloquean a una familia/oficina compartiendo conexión, sí a la fuerza bruta.
const loginLimiter = rateLimit({
  max: 20, windowMs: 15 * 60 * 1000,
  message: "Demasiados intentos de acceso. Espera 15 minutos.",
  keyFn: () => "login",
});
const signupLimiter = rateLimit({
  max: 10, windowMs: 60 * 60 * 1000,
  message: "Demasiados registros desde esta conexión. Espera una hora.",
  keyFn: () => "signup",
});
const adminLoginLimiter = rateLimit({
  max: 10, windowMs: 15 * 60 * 1000,
  message: "Demasiados intentos. Espera 15 minutos.",
  keyFn: () => "admin-login",
});
// La clave se lee EN VIVO del entorno: server.js la resuelve (env var o la
// persistida en Turso) antes de aceptar peticiones.
function JWT_SECRET() { return process.env.JWT_SECRET || "dev-secret-change-me"; }
const TOKEN_TTL = "30d";

function signToken(user, extra) {
  const payload = { uid: user.id, email: user.email, admin: user.is_admin === 1, token_version: user.token_version || 0 };
  // Modo "solo cambiar contraseña": el token solo sirve para eso.
  if (extra && extra.mustChangePassword) payload.must_change_password = true;
  return jwt.sign(payload, JWT_SECRET(), { expiresIn: TOKEN_TTL });
}

function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    programStart: row.program_start,
    subscribed: row.subscribed === 1,
    isAdmin: row.is_admin === 1,
    // Tipo de plan: 'annual' | 'monthly' | 'free' (el admin cuenta como annual).
    planType: getPlanType(row),
    // El admin siempre se considera verificado.
    emailVerified: row.email_verified === 1 || row.is_admin === 1,
    createdAt: row.created_at,
    photo: row.photo || null,
    coverPhoto: row.cover_photo || null,
    // País y último acceso: visibles para el propio usuario.
    // La IP NUNCA se expone aquí (solo el admin la ve en su panel).
    pais: row.country || null,
    codigoPais: row.country_code || null,
    ultimoAcceso: row.last_seen || null,
    gender: row.gender || null,
    bio: row.bio || null,
    // Consentimiento de correos de saludo (para el interruptor en perfil).
    marketingOptIn: row.marketing_opt_in === 1 && !row.email_unsubscribed_at,
    // Idioma preferido (es/en/fr/pt): la app lo usa al entrar y el
    // cliente lo sincroniza desde el idioma del dispositivo vía PATCH /api/auth/language.
    language: languageOrDefault(row.language),
  };
}

/* ---------- Idioma (es/en/fr/pt) ----------
 * Textos de errores/mensajes comunes de auth en los 4 idiomas.
 * Reglas de elección (sin filtrar datos):
 *   - Sin sesión (registro, credenciales incorrectas): manda el
 *     `language` del body; si no viene o es inválido, español. NUNCA
 *     se usa el idioma guardado de una cuenta cuya contraseña no se
 *     comprobó (revelaría que el correo existe).
 *   - Con contraseña comprobada o con sesión: body válido o, si no,
 *     la preferencia guardada del usuario.
 * Los mensajes de rate-limit (security.js) quedan en español. */
const AUTH_TEXT = {
  nameRequired: { es: "El nombre es requerido", en: "Name is required", fr: "Le nom est requis", pt: "O nome é obrigatório" },
  invalidEmail: { es: "Correo inválido", en: "Invalid email", fr: "Adresse e-mail invalide", pt: "E-mail inválido" },
  strongPassword: {
    es: "La contraseña debe tener mínimo 8 caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial",
    en: "Password must be at least 8 characters, with 1 uppercase letter, 1 lowercase letter, 1 number and 1 special character",
    fr: "Le mot de passe doit contenir au moins 8 caractères, 1 majuscule, 1 minuscule, 1 chiffre et 1 caractère spécial",
    pt: "A senha deve ter no mínimo 8 caracteres, 1 letra maiúscula, 1 minúscula, 1 número e 1 caractere especial",
  },
  invalidBirthdate: { es: "Fecha de nacimiento inválida", en: "Invalid date of birth", fr: "Date de naissance invalide", pt: "Data de nascimento inválida" },
  under18: {
    es: "Debes tener al menos 18 años para registrarte.",
    en: "You must be at least 18 years old to sign up.",
    fr: "Tu dois avoir au moins 18 ans pour t'inscrire.",
    pt: "Você deve ter pelo menos 18 anos para se registrar.",
  },
  over90: {
    es: "La edad máxima para registrarse es 90 años.",
    en: "The maximum age to sign up is 90 years old.",
    fr: "L'âge maximum pour s'inscrire est de 90 ans.",
    pt: "A idade máxima para se registrar é 90 anos.",
  },
  gender: { es: "Elige si eres hombre o mujer", en: "Please choose whether you are a man or a woman", fr: "Choisis si tu es un homme ou une femme", pt: "Escolha se você é homem ou mulher" },
  country: { es: "Elige tu país", en: "Please choose your country", fr: "Choisis ton pays", pt: "Escolha o seu país" },
  terms: {
    es: "Debes aceptar los Términos de Servicio y la Política de Privacidad para crear tu cuenta.",
    en: "You must accept the Terms of Service and the Privacy Policy to create your account.",
    fr: "Tu dois accepter les Conditions d'utilisation et la Politique de confidentialité pour créer ton compte.",
    pt: "Você deve aceitar os Termos de Serviço e a Política de Privacidade para criar a sua conta.",
  },
  emailExists: { es: "Ese correo ya está registrado", en: "That email is already registered", fr: "Cette adresse e-mail est déjà enregistrée", pt: "Esse e-mail já está registrado" },
  recaptcha: { es: "Verifica que no eres un robot 🤖", en: "Please verify that you are not a robot 🤖", fr: "Vérifie que tu n'es pas un robot 🤖", pt: "Verifique que você não é um robô 🤖" },
  signupOk: {
    es: "Te enviamos un link de confirmación a tu correo. Haz clic en el link para activar tu cuenta.",
    en: "We sent a confirmation link to your email. Click the link to activate your account.",
    fr: "Nous t'avons envoyé un lien de confirmation par e-mail. Clique sur le lien pour activer ton compte.",
    pt: "Enviamos um link de confirmação para o seu e-mail. Clique no link para ativar a sua conta.",
  },
  invalidCredentials: { es: "Correo o contraseña incorrectos", en: "Incorrect email or password", fr: "E-mail ou mot de passe incorrect", pt: "E-mail ou senha incorretos" },
  locked48: {
    es: "Cuenta desactivada por 48 horas por múltiples intentos fallidos.",
    en: "Account disabled for 48 hours due to multiple failed attempts.",
    fr: "Compte désactivé pendant 48 heures en raison de plusieurs tentatives échouées.",
    pt: "Conta desativada por 48 horas devido a várias tentativas falhadas.",
  },
  banned: { es: "Cuenta suspendida permanentemente.", en: "Account permanently suspended.", fr: "Compte suspendu définitivement.", pt: "Conta suspensa permanentemente." },
  deleted: { es: "Esta cuenta fue eliminada.", en: "This account was deleted.", fr: "Ce compte a été supprimé.", pt: "Esta conta foi excluída." },
  disabled15: {
    es: "Cuenta deshabilitada por 15 días por seguridad. Tu saldo RV se perdió.",
    en: "Account disabled for 15 days for security reasons. Your RV balance was lost.",
    fr: "Compte désactivé pendant 15 jours pour des raisons de sécurité. Ton solde de RV a été perdu.",
    pt: "Conta desativada por 15 dias por segurança. O seu saldo de RV foi perdido.",
  },
  needsVerification: {
    es: "Confirma tu correo antes de entrar. Revisa tu bandeja.",
    en: "Confirm your email before signing in. Check your inbox.",
    fr: "Confirme ton adresse e-mail avant de te connecter. Vérifie ta boîte de réception.",
    pt: "Confirme o seu e-mail antes de entrar. Verifique a sua caixa de entrada.",
  },
  resendGeneric: {
    es: "Si ese correo está registrado, te enviamos un nuevo link.",
    en: "If that email is registered, we sent you a new link.",
    fr: "Si cette adresse e-mail est enregistrée, nous t'avons envoyé un nouveau lien.",
    pt: "Se esse e-mail estiver registrado, enviamos um novo link.",
  },
  resendAlready: {
    es: "Tu cuenta ya está confirmada. Ya puedes entrar.",
    en: "Your account is already confirmed. You can sign in now.",
    fr: "Ton compte est déjà confirmé. Tu peux te connecter.",
    pt: "A sua conta já está confirmada. Você já pode entrar.",
  },
  resendTooMany: {
    es: "Demasiados intentos. Espera una hora e inténtalo de nuevo.",
    en: "Too many attempts. Wait one hour and try again.",
    fr: "Trop de tentatives. Attends une heure et réessaie.",
    pt: "Muitas tentativas. Aguarde uma hora e tente novamente.",
  },
  resendOk: {
    es: "Te enviamos un nuevo link de confirmación. Revisa tu correo.",
    en: "We sent you a new confirmation link. Check your email.",
    fr: "Nous t'avons envoyé un nouveau lien de confirmation. Vérifie ton e-mail.",
    pt: "Enviamos um novo link de confirmação. Verifique o seu e-mail.",
  },
  forgotOk: {
    es: "Si el correo existe, te enviamos un código de 10 segundos.",
    en: "If the email exists, we sent you a 10-second code.",
    fr: "Si l'adresse e-mail existe, nous t'avons envoyé un code de 10 secondes.",
    pt: "Se o e-mail existir, enviamos um código de 10 segundos.",
  },
  codeRequired: { es: "Correo y código requeridos", en: "Email and code are required", fr: "E-mail et code requis", pt: "E-mail e código obrigatórios" },
  codeInvalid: { es: "Código inválido o vencido", en: "Invalid or expired code", fr: "Code invalide ou expiré", pt: "Código inválido ou expirado" },
  codeInvalidClock: { es: "Código inválido o vencido ⏳", en: "Invalid or expired code ⏳", fr: "Code invalide ou expiré ⏳", pt: "Código inválido ou expirado ⏳" },
  codeOk: {
    es: "Entra y cambia tu contraseña ahora 🔑",
    en: "Sign in and change your password now 🔑",
    fr: "Connecte-toi et change ton mot de passe maintenant 🔑",
    pt: "Entre e mude a sua senha agora 🔑",
  },
  currentPasswordWrong: { es: "Tu contraseña actual es incorrecta", en: "Your current password is incorrect", fr: "Ton mot de passe actuel est incorrect", pt: "A sua senha atual está incorreta" },
  passwordUpdated: { es: "Contraseña actualizada ✅", en: "Password updated ✅", fr: "Mot de passe mis à jour ✅", pt: "Senha atualizada ✅" },
  languageInvalid: {
    es: "Idioma no válido. Usa es, en, fr o pt.",
    en: "Invalid language. Use es, en, fr or pt.",
    fr: "Langue invalide. Utilise es, en, fr ou pt.",
    pt: "Idioma inválido. Use es, en, fr ou pt.",
  },
  tokenRequired: { es: "Token requerido", en: "Token required", fr: "Jeton requis", pt: "Token obrigatório" },
  userNotFound: { es: "Usuario no encontrado", en: "User not found", fr: "Utilisateur introuvable", pt: "Usuário não encontrado" },
  sessionRevoked: { es: "Sesión revocada. Vuelve a entrar.", en: "Session revoked. Please sign in again.", fr: "Session révoquée. Reconnecte-toi.", pt: "Sessão revogada. Entre novamente." },
  mustChangePassword: {
    es: "Debes cambiar tu contraseña primero.",
    en: "You must change your password first.",
    fr: "Tu dois d'abord changer ton mot de passe.",
    pt: "Você deve mudar a sua senha primeiro.",
  },
  tokenInvalid: { es: "Token inválido o expirado", en: "Invalid or expired token", fr: "Jeton invalide ou expiré", pt: "Token inválido ou expirado" },
};

function authText(key, language) {
  const entry = AUTH_TEXT[key] || {};
  return entry[languageOrDefault(language)] || entry.es || key;
}

/* Idioma pedido en la petición: body.language válido, o el primer
 * idioma soportado de Accept-Language, o el respaldo dado. */
function requestLanguage(req, fallback) {
  const fromBody = normalizeLanguage(req.body?.language);
  if (fromBody) return fromBody;
  const header = String(req.headers?.["accept-language"] || "");
  for (const part of header.split(",")) {
    const lang = normalizeLanguage(part.split(";")[0]);
    if (lang) return lang;
  }
  return languageOrDefault(fallback);
}

/* Contraseña fuerte: mín 8 caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial. */
function isStrongPassword(pw){
  return typeof pw === "string" &&
    pw.length >= 8 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /[0-9]/.test(pw) &&
    /[^A-Za-z0-9]/.test(pw);
}

/* Verifica un JWT y devuelve {id, subscribed, is_admin} o null.
 * Se usa en el middleware de audios (las etiquetas <audio> no envían
 * headers, así que el token llega como ?token=). */
async function verifyToken(token) {
  try {
    const payload = jwt.verify(token, JWT_SECRET());
    const row = await db.get("SELECT id, subscribed, is_admin, banned, deleted_at, token_version FROM users WHERE id = ?", payload.uid);
    if (!row || row.banned === 1) return null; // baneado: token invalidado
    if (row.deleted_at) return null; // cuenta eliminada: token invalidado
    if ((payload.token_version ?? 0) !== (row.token_version || 0)) return null; // sesión revocada
    return row;
  } catch (e) {
    return null;
  }
}

/* Edad en años cumplidos para "YYYY-MM-DD". -1 si la fecha es inválida. */
function calcAge(bd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(bd || ""));
  if (!m) return -1;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return -1;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return -1;
  const today = new Date();
  let age = today.getFullYear() - y;
  const md = (today.getMonth() + 1) - mo;
  if (md < 0 || (md === 0 && today.getDate() < d)) age--;
  return age;
}

/* Genera un token único para el link de verificación.
 * Los tokens no expiran (documentado): el link funciona hasta que se usa. */
function newVerificationToken() {
  return crypto.randomBytes(32).toString("hex");
}

/* ============================================================
   IP Y PAÍS DEL USUARIO (para saber desde qué país se conectan)
   getClientIp e isPrivateIp vienen de ../security (compartidos).
   ============================================================ */

/* Geo-lookup asíncrono (ip-api.com, gratis, sin API key).
 * NO bloquea la respuesta: se dispara y se olvida. */
function trackGeoAsync(userId, ip) {
  if (!userId || !ip || isPrivateIp(ip)) return;
  setTimeout(() => {
    fetch("http://ip-api.com/json/" + encodeURIComponent(ip) + "?fields=country,countryCode,city,status", { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .then(async (j) => {
        if (j && j.status === "success" && j.country) {
          await db.run("UPDATE users SET country = ?, country_code = ?, city = ? WHERE id = ?", j.country, j.countryCode || null, j.city || null, userId);
        }
      })
      .catch(() => { /* falla silenciosamente: el país queda null */ });
  }, 0);
}

/* Guarda/actualiza la IP del usuario y dispara el lookup de país. */
async function trackUserIp(userId, req) {
  const ip = getClientIp(req);
  if (!userId || !ip) return;
  try {
    await db.run("UPDATE users SET ip = ? WHERE id = ? AND (ip IS NULL OR ip != ?)", ip, userId, ip);
  } catch (e) { /* no bloquea */ }
  trackGeoAsync(userId, ip);
}

/* Describe el dispositivo de forma básica a partir del User-Agent. */
function describeDevice(ua, language) {
  const lang = languageOrDefault(language);
  const s = String(ua || "");
  const mobile = /mobile|android|iphone|ipad/i.test(s);
  let browser = { es: "Navegador desconocido", en: "Unknown browser", fr: "Navigateur inconnu", pt: "Navegador desconhecido" }[lang];
  if (/edg/i.test(s)) browser = "Edge";
  else if (/chrome/i.test(s) && !/edg/i.test(s)) browser = "Chrome";
  else if (/safari/i.test(s) && !/chrome/i.test(s)) browser = "Safari";
  else if (/firefox/i.test(s)) browser = "Firefox";
  else if (/opera|opr/i.test(s)) browser = "Opera";
  let os = "";
  if (/android/i.test(s)) os = "Android";
  else if (/iphone|ipad/i.test(s)) os = "iOS";
  else if (/windows/i.test(s)) os = "Windows";
  else if (/macintosh|mac os/i.test(s)) os = "Mac";
  else if (/linux/i.test(s)) os = "Linux";
  const on = { es: "en", en: "on", fr: "sur", pt: "em" }[lang];
  const fallbackOs = mobile
    ? { es: "móvil", en: "mobile", fr: "mobile", pt: "celular" }[lang]
    : { es: "computadora", en: "computer", fr: "ordinateur", pt: "computador" }[lang];
  return `${browser} ${on} ${os || fallbackOs}`;
}

/* Alerta de nuevo inicio de sesión por correo (background, no bloquea).
 * Solo se envía si la IP es DISTINTA a la del último login registrado,
 * para no spamear al usuario que entra a diario desde su casa. */
function notifyNewLogin(row, req) {
  try {
    const ip = getClientIp(req);
    if (!ip || isPrivateIp(ip)) return;
    // row.ip es la IP del login ANTERIOR (trackUserIp aún no la actualizó o ya lo hizo;
    // comparamos contra lo que había antes de este login).
    const prevIp = row.ip || null;
    if (!prevIp) return; // primer login registrado: sin alerta
    if (prevIp === ip) return; // misma IP: sin alerta
    const ua = req.headers["user-agent"] || "";
    const device = describeDevice(ua, row.language);
    // Geo con ciudad para el correo (timeout corto, no bloquea).
    fetch("http://ip-api.com/json/" + encodeURIComponent(ip) + "?fields=country,city,status",
      { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .then((j) => {
        sendLoginAlertEmail({
          to: row.email,
          name: row.name,
          ip,
          country: j && j.status === "success" ? j.country : null,
          city: j && j.status === "success" ? j.city : null,
          device,
          language: row.language,
        });
      })
      .catch(() => {
        // Sin geo: igual se envía la alerta con la IP.
        sendLoginAlertEmail({ to: row.email, name: row.name, ip, device, language: row.language });
      });
  } catch (e) { /* nunca bloquea el login */ }
}

/* Middleware: require a valid Bearer token. Attaches req.user = full DB row. */
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: authText("tokenRequired", requestLanguage(req)) });
  try {
    const payload = jwt.verify(token, JWT_SECRET());
    const row = await db.get("SELECT * FROM users WHERE id = ?", payload.uid);
    if (!row) return res.status(401).json({ error: authText("userNotFound", requestLanguage(req)) });
    if (row.banned === 1)
      return res.status(401).json({ error: authText("banned", row.language) });
    // Cuenta eliminada (soft-delete 5.1.1(v)): el token viejo ya no vale.
    if (row.deleted_at)
      return res.status(401).json({ error: authText("deleted", row.language) });
    // Sesión revocada (token_version cambió, p. ej. al eliminar la cuenta).
    if ((payload.token_version ?? 0) !== (row.token_version || 0))
      return res.status(401).json({ error: authText("sessionRevoked", row.language) });
    // Vencimiento de planes con fecha (manuales): si plan_expires_at ya
    // pasó y NO hay suscripción de PayPal ACTIVA, el plan termina aquí.
    if (row.subscribed === 1 && row.plan_expires_at) {
      const exp = new Date(String(row.plan_expires_at).replace(" ", "T") + "Z").getTime();
      if (!isNaN(exp) && Date.now() > exp) {
        try {
          const sub = await db.get("SELECT status FROM paypal_subscriptions WHERE email = ?", String(row.email || "").toLowerCase());
          if (!sub || sub.status !== "ACTIVE") {
            await db.run("UPDATE users SET subscribed = 0, plan_type = NULL, plan_expires_at = NULL WHERE id = ?", row.id);
            row.subscribed = 0; row.plan_type = null; row.plan_expires_at = null;
          }
        } catch (e) { /* no bloquea la petición */ }
      }
    }
    req.user = row;
    // Modo "solo cambiar contraseña": el token temporal solo permite
    // cambiar la contraseña. Todo lo demás queda bloqueado.
    if (payload.must_change_password === true) {
      const allowedPaths = ["/change-password", "/me", "/logout"];
      if (!allowedPaths.includes(req.path)) {
        return res.status(403).json({
          error: authText("mustChangePassword", row.language),
          mustChangePassword: true,
        });
      }
      req.mustChangePassword = true;
    }
    // Track activity for the admin "online now" metric (fire and forget).
    try {
      await db.run("UPDATE users SET last_seen = datetime('now') WHERE id = ?", row.id);
    } catch (e) { /* no bloquea la petición */ }
    next();
  } catch (e) {
    return res.status(401).json({ error: authText("tokenInvalid", requestLanguage(req)) });
  }
}

/* Verifica el token de reCAPTCHA v2 contra Google.
 * Si RECAPTCHA_SECRET_KEY no está configurado, o no llegó token,
 * NO bloquea (el registro funciona sin captcha). */
async function verifyRecaptcha(token, ip) {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret || !token) return true;
  try {
    const params = new URLSearchParams({ secret, response: token });
    if (ip) params.append("remoteip", ip);
    const r = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
      signal: AbortSignal.timeout(10000),
    });
    const j = await r.json();
    return j.success === true;
  } catch (e) {
    console.error("[recaptcha] error verificando:", e.message);
    return false;
  }
}

/* POST /api/auth/signup  { name, email, password, language?, recaptchaToken? }
 * Crea la cuenta SIN verificar. Envía el correo de confirmación
 * (asíncrono, no bloquea). NO devuelve token de sesión: el usuario
 * debe confirmar su correo antes de poder entrar.
 * language opcional (es/en/fr/pt, acepta variantes como 'en-US'):
 * se guarda en users.language y el correo sale en ese idioma. Un
 * valor inválido o ausente cae a 'es' (clientes viejos intactos). */
router.post("/signup", signupLimiter, ah(async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const language = normalizeLanguage(req.body?.language) || "es";

  if (!name) return res.status(400).json({ error: authText("nameRequired", language) });
  if (!email || !email.includes("@"))
    return res.status(400).json({ error: authText("invalidEmail", language) });
  if (!isStrongPassword(password))
    return res.status(400).json({ error: authText("strongPassword", language) });

  // Fecha de nacimiento: formato YYYY-MM-DD válido y 18+ años.
  const birthdate = String(req.body?.birthdate || "").trim();
  const age = calcAge(birthdate);
  if (age < 0)
    return res.status(400).json({ error: authText("invalidBirthdate", language) });
  if (age < 18)
    return res.status(400).json({ error: authText("under18", language) });
  if (age > 90)
    return res.status(400).json({ error: authText("over90", language) });

  // Sexo: M o F, requerido para adaptar contenido y voz.
  const gender = String(req.body?.gender || "").trim().toUpperCase();
  if (gender !== "M" && gender !== "F")
    return res.status(400).json({ error: authText("gender", language) });

  // País: seleccionado por el usuario en el registro.
  const country = String(req.body?.country || "").trim().slice(0, 80);
  if (!country)
    return res.status(400).json({ error: authText("country", language) });

  // Plataforma: la app la manda ('android' | 'ios'); la web manda 'web' o nada.
  // Se guarda en users.platform para el reporte de descargas por plataforma.
  const platformRaw = String(req.body?.platform || "").trim().toLowerCase();
  const platform = ["android", "ios", "web"].includes(platformRaw) ? platformRaw : null;

  // Aceptación de términos + privacidad (casilla obligatoria, 23 dic 2026).
  // La web y la app nueva mandan acceptedTerms: true. La app móvil YA
  // instalada (builds anteriores sin casilla) no lo manda: para no
  // romper su registro, a android/ios sin el campo se les registra la
  // aceptación con la versión vigente al crear la cuenta (los términos
  // se le muestran en la tienda y en la app); la web SÍ lo exige siempre.
  const acceptedTerms = req.body?.acceptedTerms === true;
  if (!acceptedTerms && platform !== "android" && platform !== "ios")
    return res.status(400).json({ error: authText("terms", language) });
  // Consentimiento de marketing SEPARADO y opcional (correos de saludo).
  const marketingOptIn = req.body?.marketingOptIn === true ? 1 : 0;

  const exists = await db.get("SELECT id FROM users WHERE email = ?", email);
  if (exists) return res.status(409).json({ error: authText("emailExists", language) });

  // reCAPTCHA v2: si está configurado, en la WEB es obligatorio (omitir el
  // token ya no lo salta). La app móvil no puede mostrar el widget y se
  // exime por platform android/ios — riesgo residual: un bot puede fingir
  // la plataforma; lo mitigan el límite de registro, la verificación de
  // correo obligatoria y el bono de afiliado solo tras verificar.
  const recaptchaToken = String(req.body?.recaptchaToken || "").trim();
  if (process.env.RECAPTCHA_SECRET_KEY && platform !== "android" && platform !== "ios") {
    if (!recaptchaToken)
      return res.status(400).json({ error: authText("recaptcha", language) });
    const human = await verifyRecaptcha(recaptchaToken, getClientIp(req));
    if (!human) return res.status(400).json({ error: authText("recaptcha", language) });
  }

  const hash = bcrypt.hashSync(password, 10);
  const token = newVerificationToken();
  // Referido: ?ref=USERID o ?ref=nombre en el link compartido (opcional).
  // Tope: un usuario SIN plan puede tener máximo 3 referidos; con plan, sin límite.
  let referredBy = null;
  let refUser = null;
  const refRaw = String(req.body?.referred_by || "").trim();
  if (/^\d+$/.test(refRaw)) {
    refUser = await db.get("SELECT id, subscribed, is_admin FROM users WHERE id = ?", Number(refRaw));
  } else if (refRaw.length >= 2 && refRaw.length <= 60) {
    // Buscar por nombre de usuario (insensible a mayúsculas).
    refUser = await db.get("SELECT id, subscribed, is_admin FROM users WHERE LOWER(name) = LOWER(?) LIMIT 1", refRaw);
  }
  if (refUser) {
    const esGratis = refUser.subscribed !== 1 && refUser.is_admin !== 1;
    if (esGratis) {
      const cnt = await db.get("SELECT COUNT(*) AS c FROM users WHERE referred_by = ?", refUser.id);
      if (cnt && cnt.c >= 3) refUser = null; // tope de 3 referidos alcanzado
    }
    if (refUser) referredBy = refUser.id;
  }
  const info = await db.run("INSERT INTO users (email, name, password_hash, email_verified, verification_token, referred_by, birthdate, gender, country, platform, terms_accepted_at, terms_version, marketing_opt_in, marketing_opt_in_at, language) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END, ?)", email, name, hash, token, referredBy, birthdate, gender, country, platform, TERMS_VERSION, marketingOptIn, marketingOptIn, language);
  const row = await db.get("SELECT * FROM users WHERE id = ?", info.lastInsertRowid);
  trackUserIp(row.id, req); // registra IP y país (asíncrono)

  // Afiliado: el bono de 5 RV se paga al VERIFICAR el correo del referido
  // (ver GET /verify), no al registrarse: cuentas falsas sin correo real
  // ya no generan RV.

  // Correo de verificación (fire-and-forget, no bloquea la respuesta).
  sendVerificationEmail({ to: email, name, token, language });

  res.status(201).json({
    ok: true,
    email,
    language,
    message: authText("signupOk", language),
  });
}));

/* GET /api/auth/verify?token=xxx
 * Confirma la cuenta con el link del correo. Devuelve una página HTML
 * bonita (es el destino del link del correo). Al confirmar, envía el
 * SEGUNDO correo: bienvenida/confirmación. */
router.get("/verify", ah(async (req, res) => {
  const token = String(req.query.token || "").trim();
  const page = (title, emoji, text, cta, language) =>
    `<!DOCTYPE html><html lang="${languageOrDefault(language)}"><head><meta charset="UTF-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1.0">` +
    `<title>${title} — Reaviva tu Fe</title>` +
    `<link rel="icon" type="image/png" href="/favicon.png"></head>` +
    `<body style="margin:0;background:#faf6f1;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;">` +
    `<div style="max-width:520px;margin:0 auto;padding:60px 20px;text-align:center;">` +
    `<div style="font-size:1.5rem;font-weight:800;color:#4a3728;">Reaviva tu Fe<span style="color:#c4704f;">.</span></div>` +
    `<div style="font-size:3.5rem;margin:24px 0 12px;">${emoji}</div>` +
    `<h1 style="color:#4a3728;font-size:1.5rem;">${title}</h1>` +
    `<p style="color:#7a6252;line-height:1.6;">${text}</p>` +
    (cta
      ? `<a href="/" style="display:inline-block;margin-top:16px;background:#c4704f;color:#fff;` +
        `text-decoration:none;font-weight:700;padding:14px 34px;border-radius:12px;">${cta}</a>`
      : "") +
    `</div></body></html>`;

  // Sin token válido no se conoce al usuario: la página de error va
  // en el idioma del navegador (Accept-Language) o en español.
  const browserLang = requestLanguage(req);
  const VERIFY_TEXT = {
    invalidTitle: { es: "Link inválido", en: "Invalid link", fr: "Lien invalide", pt: "Link inválido" },
    invalidText: {
      es: "Este link de confirmación no es válido. Vuelve a la página e inicia sesión para reenviar el correo de confirmación.",
      en: "This confirmation link is not valid. Go back to the page and sign in to resend the confirmation email.",
      fr: "Ce lien de confirmation n'est pas valide. Reviens à la page et connecte-toi pour renvoyer l'e-mail de confirmation.",
      pt: "Este link de confirmação não é válido. Volte à página e entre para reenviar o e-mail de confirmação.",
    },
    usedTitle: { es: "Link inválido o ya usado", en: "Invalid or already used link", fr: "Lien invalide ou déjà utilisé", pt: "Link inválido ou já usado" },
    usedText: {
      es: "Este link de confirmación no es válido o ya fue usado. Si ya confirmaste tu cuenta, entra directamente. Si no, inicia sesión para reenviar el correo.",
      en: "This confirmation link is not valid or was already used. If you already confirmed your account, just sign in. If not, sign in to resend the email.",
      fr: "Ce lien de confirmation n'est pas valide ou a déjà été utilisé. Si tu as déjà confirmé ton compte, connecte-toi directement. Sinon, connecte-toi pour renvoyer l'e-mail.",
      pt: "Este link de confirmação não é válido ou já foi usado. Se você já confirmou a sua conta, entre diretamente. Se não, entre para reenviar o e-mail.",
    },
    goCta: { es: "Ir a Reaviva tu Fe", en: "Go to Reaviva tu Fe", fr: "Aller à Reaviva tu Fe", pt: "Ir para o Reaviva tu Fe" },
    okTitle: { es: "¡Cuenta confirmada! 🎉", en: "Account confirmed! 🎉", fr: "Compte confirmé ! 🎉", pt: "Conta confirmada! 🎉" },
    okCta: { es: "Entrar a mi cuenta", en: "Go to my account", fr: "Accéder à mon compte", pt: "Entrar na minha conta" },
  };
  const vt = (key, lang) => VERIFY_TEXT[key][languageOrDefault(lang)] || VERIFY_TEXT[key].es;
  if (!token) {
    return res.status(400).send(page(
      vt("invalidTitle", browserLang), "⚠️",
      vt("invalidText", browserLang),
      vt("goCta", browserLang), browserLang
    ));
  }
  const row = await db.get("SELECT * FROM users WHERE verification_token = ?", token);
  if (!row) {
    return res.status(400).send(page(
      vt("usedTitle", browserLang), "⚠️",
      vt("usedText", browserLang),
      vt("goCta", browserLang), browserLang
    ));
  }
  await db.run("UPDATE users SET email_verified = 1, verification_token = NULL WHERE id = ?", row.id);
  // Bono de afiliado (+5 RV al referente), una sola vez por referido.
  if (row.referred_by && !row.referral_bonus_paid) {
    try {
      const upd = await db.run(
        "UPDATE users SET referral_bonus_paid = 1 WHERE id = ? AND COALESCE(referral_bonus_paid, 0) = 0", row.id);
      if (upd && upd.changes > 0) {
        await db.run("UPDATE users SET credits = COALESCE(credits, 0) + 5 WHERE id = ?", row.referred_by);
        await db.run("INSERT INTO credit_spending (user_id, credits_used, reason) VALUES (?, ?, ?)",
          row.referred_by, -5, "Bono afiliado: referido verificado " + row.id);
        console.log(`[afiliado] +5 RV al usuario ${row.referred_by} por referido verificado ${row.id}`);
      }
    } catch (e) { console.error("[afiliado] error:", e.message); }
  }
  // SEGUNDO correo: bienvenida/confirmación (fire-and-forget), en el
  // idioma guardado del usuario. La página también.
  sendWelcomeEmail({ to: row.email, name: row.name, language: row.language });
  const safeRowName = String(row.name || "").replace(/[<>&"]/g, "");
  const okText = {
    es: `Hola ${safeRowName}: tu correo quedó confirmado y tu cuenta ya está activa. Ya puedes entrar con tu correo y tu contraseña. ¡Bienvenido/a a tus 7 días gratis! 💛`,
    en: `Hello ${safeRowName}: your email is confirmed and your account is now active. You can sign in with your email and password. Welcome to your 7 free days! 💛`,
    fr: `Bonjour ${safeRowName} : ton adresse e-mail est confirmée et ton compte est maintenant actif. Tu peux te connecter avec ton e-mail et ton mot de passe. Bienvenue pour tes 7 jours gratuits ! 💛`,
    pt: `Olá ${safeRowName}: o seu e-mail foi confirmado e a sua conta já está ativa. Você já pode entrar com o seu e-mail e a sua senha. Bem-vindo(a) aos seus 7 dias grátis! 💛`,
  }[languageOrDefault(row.language)];
  res.send(page(
    vt("okTitle", row.language), "🎉",
    okText,
    vt("okCta", row.language), row.language
  ));
}));

/* Límite de reenvíos: máx. 3 por hora por correo (en memoria). */
const resendAttempts = new Map();
function resendAllowed(email) {
  const now = Date.now();
  const key = email.toLowerCase();
  const arr = (resendAttempts.get(key) || []).filter((t) => now - t < 3600000);
  if (arr.length >= 3) return false;
  arr.push(now);
  resendAttempts.set(key, arr);
  // Limpieza ocasional para no crecer sin límite.
  if (resendAttempts.size > 5000) {
    for (const [k, v] of resendAttempts) {
      if (!v.some((t) => now - t < 3600000)) resendAttempts.delete(k);
    }
  }
  return true;
}

/* POST /api/auth/resend-verification  { email, language? }
 * Reenvía el correo de confirmación (nuevo token). El correo sale en
 * el idioma del body si viene válido, o en el guardado del usuario;
 * no se persiste nada sin sesión. */
router.post("/resend-verification", ah(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const language = requestLanguage(req);
  if (!email || !email.includes("@"))
    return res.status(400).json({ error: authText("invalidEmail", language) });
  const row = await db.get("SELECT * FROM users WHERE email = ?", email);
  // No revelar si el correo existe o no (misma respuesta genérica).
  if (!row) {
    return res.json({ ok: true, message: authText("resendGeneric", language) });
  }
  const userLang = normalizeLanguage(req.body?.language) || languageOrDefault(row.language);
  if (row.email_verified === 1 || row.is_admin === 1) {
    return res.json({ ok: true, message: authText("resendAlready", userLang) });
  }
  if (!resendAllowed(email)) {
    return res.status(429).json({ error: authText("resendTooMany", userLang) });
  }
  const token = newVerificationToken();
  await db.run("UPDATE users SET verification_token = ? WHERE id = ?", token, row.id);
  sendVerificationEmail({ to: row.email, name: row.name, token, language: userLang });
  res.json({ ok: true, message: authText("resendOk", userLang) });
}));

/* POST /api/auth/login  { email, password, language? }
 * Solo entran usuarios con el correo confirmado (el admin no necesita).
 * language opcional = idioma del dispositivo: si viene válido y el
 * login tiene éxito, actualiza users.language (sin selector manual;
 * el cliente manda el idioma detectado). Inválido/ausente: se conserva
 * el guardado (clientes viejos intactos). Nunca se actualiza con
 * credenciales incorrectas. */
router.post("/login", loginLimiter, ah(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const ip = getClientIp(req);
  // Idioma para errores SIN sesión: solo el del body (usar el guardado
  // revelaría que el correo existe). Tras comprobar la contraseña se
  // puede usar también el guardado.
  const bodyLang = normalizeLanguage(req.body?.language);
  const errorLang = bodyLang || "es";

  const row = await db.get("SELECT * FROM users WHERE email = ?", email);
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    recordFailedLogin(ip, req); // 10 fallos/15 min desde una IP → bloqueo temporal 24h
    // Bloqueo por contraseña incorrecta: 3 fallos → cuenta desactivada 48h.
    // (Solo si el correo existe, para no revelar qué correos están registrados.)
    let failedAttempts = 0;
    if (row) {
      try { failedAttempts = (row.failed_logins || 0) + 1; } catch(e) { failedAttempts = 1; }
      if (failedAttempts >= 3) {
        await db.run(
          "UPDATE users SET failed_logins = 0, locked_until = datetime('now', '+48 hours') WHERE id = ?"
        , row.id);
        console.warn(`[seguridad] cuenta desactivada 48h por 3 intentos fallidos: ${email}`);
        return res.status(403).json({
          error: authText("locked48", errorLang),
          locked: true,
        });
      }
      await db.run("UPDATE users SET failed_logins = ? WHERE id = ?", failedAttempts, row.id);
    }
    return res.status(401).json({
      error: authText("invalidCredentials", errorLang),
      failedAttempts, // el frontend muestra "¿Olvidaste tu contraseña?" al 2do fallo
    });
  }
  const userLang = bodyLang || languageOrDefault(row.language);
  clearFailedLogins(ip); // login correcto: se limpia el contador de IP
  // Login correcto: se reinicia el contador de fallos del usuario.
  if (row.failed_logins) {
    try { await db.run("UPDATE users SET failed_logins = 0 WHERE id = ?", row.id); } catch (e) {}
  }

  // Cuenta baneada permanentemente: no puede entrar (tokens viejos también invalidados).
  if (row.banned === 1) {
    return res.status(401).json({ error: authText("banned", userLang) });
  }

  // Cuenta eliminada (soft-delete): el correo original ya no existe en
  // users (pasó a deleted_<id>@deleted.reaviva), así que este caso solo
  // se da si alguien intenta entrar con el correo de una cuenta borrada
  // que aún figura en la tabla. En cualquier caso, no entra.
  if (row.deleted_at) {
    return res.status(401).json({ error: authText("deleted", userLang) });
  }

  // Cuenta desactivada por 48h (3 contraseñas incorrectas).
  if (row.locked_until && row.locked_until > new Date().toISOString().slice(0, 19).replace("T", " ")) {
    return res.status(403).json({
      error: authText("locked48", userLang),
      locked: true,
      lockedUntil: row.locked_until,
    });
  }

  // Cuenta deshabilitada por 15 días (3 cambios de contraseña en una semana).
  if (row.disabled_until && row.disabled_until > new Date().toISOString().slice(0, 19).replace("T", " ")) {
    return res.status(403).json({
      error: authText("disabled15", userLang),
      disabled: true,
      disabledUntil: row.disabled_until,
    });
  }

  // Cuenta baneada permanentemente: no puede entrar (tokens viejos también invalidados).
  if (row.banned === 1) {
    return res.status(401).json({ error: authText("banned", userLang) });
  }

  if (row.is_admin !== 1 && row.email_verified !== 1) {
    return res.status(403).json({
      error: authText("needsVerification", userLang),
      needsVerification: true,
    });
  }

  // Idioma del dispositivo: se sincroniza SOLO con login exitoso.
  if (bodyLang) row.language = bodyLang;
  trackUserIp(row.id, req); // actualiza IP y país (asíncrono)
  notifyNewLogin(row, req); // alerta por correo si la IP cambió (background)
  // Plataforma + última conexión real (last_login_at). last_seen se
  // actualiza en CADA petición autenticada; last_login_at SOLO al entrar.
  // La plataforma que manda la app en el login actualiza la del registro.
  const platformRaw = String(req.body?.platform || "").trim().toLowerCase();
  const platform = ["android", "ios", "web"].includes(platformRaw) ? platformRaw : null;
  try {
    await db.run(
      "UPDATE users SET platform = COALESCE(?, platform), language = ?, last_login_at = datetime('now') WHERE id = ?",
      platform, languageOrDefault(row.language), row.id);
  } catch (e) { /* no bloquea el login */ }
  // (Sin aviso público cuando el admin se conecta — decisión de Georges:
  // nadie debe saber cuándo el administrador está conectado.)
  res.json({ token: signToken(row), user: publicUser(row) });
}));

/* ============ SEGURIDAD DE CUENTA: código temporal y cambio de contraseña ============
 * REGLAS (pedido de Georges):
 * 1. 3 contraseñas incorrectas → cuenta desactivada 48h (ver /login arriba).
 * 2. Tras el 2do fallo, el login ofrece "¿Olvidaste tu contraseña?":
 *    envía un código de 10 SEGUNDOS al correo; se entra con usuario + código.
 * 3. Con el código temporal, la ÚNICA opción es cambiar la contraseña
 *    (el token lleva must_change_password; requireAuth bloquea lo demás).
 * 4. 3 cambios de contraseña en 7 días → cuenta deshabilitada 15 días.
 * 5. Al deshabilitar, el RV se pierde (saldo = 0). */

/* Genera un código numérico de 6 dígitos. */
function newResetCode() {
  return String(crypto.randomInt(100000, 1000000));
}

/* POST /api/auth/forgot-password { email, language? }
 * Envía un código temporal de 10 SEGUNDOS al correo del usuario, en
 * el idioma del body si viene válido o en el guardado (sin persistir
 * nada sin sesión). Rate limit: 3 por hora por IP. */
router.post("/forgot-password", rateLimit({
  max: 3, windowMs: 60 * 60 * 1000,
  message: "Demasiadas solicitudes. Espera una hora.",
  keyFn: () => "forgot",
}), ah(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const language = requestLanguage(req);
  if (!email || !email.includes("@"))
    return res.status(400).json({ error: authText("invalidEmail", language) });
  const row = await db.get("SELECT id, name, email, banned, language FROM users WHERE email = ?", email);
  // Respuesta genérica para no revelar qué correos existen... pero necesitamos
  // el código solo si existe. Si no existe, respondemos ok de todos modos.
  if (row && row.banned !== 1) {
    // Invalida códigos anteriores sin usar.
    await db.run("UPDATE password_reset_codes SET used = 1 WHERE user_id = ? AND used = 0", row.id);
    const code = newResetCode();
    await db.run(
      "INSERT INTO password_reset_codes (user_id, code, expires_at) VALUES (?, ?, datetime('now', '+10 seconds'))"
    , row.id, code);
    // Envía el código por correo (background, no bloquea), en el
    // idioma del dispositivo si vino válido, o en el guardado.
    sendPasswordResetCodeEmail({
      to: row.email, name: row.name, code,
      language: normalizeLanguage(req.body?.language) || row.language,
    });
    console.log(`[seguridad] código temporal enviado a ${email}`);
  }
  // Siempre responde ok (no revela si el correo existe).
  res.json({ ok: true, message: authText("forgotOk", language) });
}));

/* POST /api/auth/login-with-code { email, code, language? }
 * Entra con el código temporal de 10 segundos. Devuelve un token en modo
 * "solo cambiar contraseña" (mustChangePassword: true). Como el login,
 * sincroniza el idioma del dispositivo si viene válido. */
router.post("/login-with-code", loginLimiter, ah(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "").trim();
  const bodyLang = normalizeLanguage(req.body?.language);
  const errorLang = bodyLang || "es";
  if (!email || !code) return res.status(400).json({ error: authText("codeRequired", errorLang) });

  const row = await db.get("SELECT * FROM users WHERE email = ?", email);
  if (!row) return res.status(401).json({ error: authText("codeInvalid", errorLang) });
  if (row.banned === 1)
    return res.status(401).json({ error: authText("banned", errorLang) });

  const rec = await db.get(
    `SELECT * FROM password_reset_codes
     WHERE user_id = ? AND code = ? AND used = 0 AND expires_at > datetime('now')
     ORDER BY id DESC LIMIT 1`
  , row.id, code);
  if (!rec) return res.status(401).json({ error: authText("codeInvalidClock", errorLang) });

  await db.run("UPDATE password_reset_codes SET used = 1 WHERE id = ?", rec.id);
  // Limpia el bloqueo de 48h: el usuario demostró ser el dueño del correo.
  if (bodyLang) row.language = bodyLang;
  try {
    await db.run("UPDATE users SET failed_logins = 0, locked_until = NULL, language = ?, last_login_at = datetime('now') WHERE id = ?",
      languageOrDefault(row.language), row.id);
  } catch (e) {}
  clearFailedLogins(getClientIp(req));

  const token = signToken(row, { mustChangePassword: true });
  res.json({
    token,
    user: publicUser(row),
    mustChangePassword: true,
    message: authText("codeOk", bodyLang || row.language),
  });
}));

/* POST /api/auth/change-password { newPassword, currentPassword? }
 * Cambia la contraseña. En modo mustChangePassword no pide la actual
 * (ya se verificó con el código temporal).
 * REGLA: 3 cambios en 7 días → cuenta deshabilitada 15 días + pierde su RV. */
router.post("/change-password", requireAuth, ah(async (req, res) => {
  const lang = languageOrDefault(req.user.language);
  const newPassword = String(req.body?.newPassword || req.body?.new_password || "");
  if (!isStrongPassword(newPassword))
    return res.status(400).json({ error: authText("strongPassword", lang) });

  const userId = req.user.id;
  // Si NO viene del código temporal, debe confirmar la contraseña actual.
  if (!req.mustChangePassword) {
    const current = String(req.body?.currentPassword || req.body?.current_password || "");
    const full = await db.get("SELECT password_hash FROM users WHERE id = ?", userId);
    if (!full || !bcrypt.compareSync(current, full.password_hash))
      return res.status(401).json({ error: authText("currentPasswordWrong", lang) });
  }

  // Límite: 3 cambios en 7 días → deshabilitar 15 días + pierde el RV.
  const recent = (await db.get(
    `SELECT COUNT(*) AS n FROM password_changes
     WHERE user_id = ? AND changed_at > datetime('now', '-7 days')`
  , userId)).n;
  if (recent >= 2) {
    // Este sería el 3er cambio en 7 días: deshabilitar.
    const rvRow = await db.get("SELECT credits FROM users WHERE id = ?", userId);
    const lostRv = rvRow ? rvRow.credits || 0 : 0;
    await db.run(
      `UPDATE users SET disabled_until = datetime('now', '+15 days'),
        credits = 0, failed_logins = 0, locked_until = NULL WHERE id = ?`
    , userId);
    await db.run("INSERT INTO password_changes (user_id) VALUES (?)", userId);
    console.warn(`[seguridad] cuenta deshabilitada 15 días por 3 cambios en 7 días: user ${userId} (perdió ${lostRv} RV)`);
    return res.status(403).json({
      error: authText("disabled15", lang),
      disabled: true,
      lostRv,
    });
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  await db.run("UPDATE users SET password_hash = ? WHERE id = ?", hash, userId);
  await db.run("INSERT INTO password_changes (user_id) VALUES (?)", userId);
  // Al cambiar la contraseña se limpian bloqueos y el modo temporal.
  try {
    await db.run("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?", userId);
  } catch (e) {}
  // Invalida códigos temporales pendientes.
  try {
    await db.run("UPDATE password_reset_codes SET used = 1 WHERE user_id = ? AND used = 0", userId);
  } catch (e) {}
  res.json({ ok: true, message: authText("passwordUpdated", lang) });
}));

/* POST /api/auth/delete-account — eliminar la propia cuenta (App Store 5.1.1(v)).
 *
 *   Body: { password } (contraseña ACTUAL, obligatoria).
 *   SOFT-DELETE (decisión de Georges 30 nov 2026: GUARDAR TODO para el
 *   reporte policial — NADA se borra físicamente de la base):
 *     - users.deleted_at = ahora; deleted_email = correo original.
 *     - email = deleted_<id>@deleted.reaviva (libera el UNIQUE: el
 *       correo original queda libre para registrarse de nuevo y ya no
 *       se puede entrar con él); name = "Usuario eliminado"; bio = NULL.
 *     - subscribed = 0 y token_version + 1 → el JWT actual deja de
 *       valer en el acto (requireAuth y verifyToken lo rechazan).
 *     - TODAS las filas relacionadas quedan intactas: progreso del
 *       programa, diario, mensajes (DM y comunidad), fotos, RV,
 *       compras y suscripciones — el admin las sigue viendo en reportes.
 *   La suscripción de la tienda (Google Play / App Store) NO se cancela
 *   con esto: la respuesta lo advierte y la app lo dice antes de
 *   confirmar; el usuario debe cancelarla en la tienda. */
router.post("/delete-account", requireAuth, ah(async (req, res) => {
  const user = req.user;
  if (user.is_admin === 1)
    return res.status(403).json({ error: "La cuenta de administrador no se puede eliminar desde la app." });
  if (user.deleted_at)
    return res.status(400).json({ error: "Esta cuenta ya fue eliminada." });
  const password = String(req.body?.password || "");
  if (!password)
    return res.status(400).json({ error: "Escribe tu contraseña actual para confirmar." });
  const full = await db.get("SELECT password_hash, email, subscribed FROM users WHERE id = ?", user.id);
  if (!full || !bcrypt.compareSync(password, full.password_hash)) {
    // Contraseña incorrecta: la cuenta sigue intacta.
    return res.status(401).json({ error: "La contraseña es incorrecta. Tu cuenta sigue activa." });
  }
  const emailOriginal = full.email;
  // ¿Tiene suscripción de pago activa? (PayPal web o Play Billing).
  const paypal = await db.get("SELECT status FROM paypal_subscriptions WHERE email = ?", String(emailOriginal || "").toLowerCase());
  const play = await db.get(
    "SELECT 1 AS x FROM play_purchases WHERE user_id = ? AND kind = 'subscription' AND status = 'granted' AND (expiry_ms IS NULL OR expiry_ms > ?)"
  , user.id, Date.now());
  const tieneSuscripcionActiva = full.subscribed === 1
    || (paypal && paypal.status === "ACTIVE")
    || !!play;
  const correoBorrado = `deleted_${user.id}@deleted.reaviva`;
  await db.run(
    `UPDATE users
     SET deleted_at = datetime('now'), deleted_email = ?, email = ?,
         name = 'Usuario eliminado', bio = NULL, subscribed = 0,
         token_version = COALESCE(token_version, 0) + 1
     WHERE id = ?`
  , emailOriginal, correoBorrado, user.id);
  return res.json({
    ok: true,
    deleted: true,
    tieneSuscripcionActiva,
    advertenciaSuscripcion: tieneSuscripcionActiva
      ? "Tu suscripción de la tienda (Google Play o App Store) NO se canceló con esto: debes cancelarla tú en la tienda (Google Play > Pagos y suscripciones, o App Store > Suscripciones), o seguirás pagando. El plan dentro de la app quedó desactivado."
      : null,
  });
}));

/* POST /api/auth/admin-login  { code }
 * Code-based admin access. Requires ADMIN_CODE env var to be set.
 * Creates the admin user on first use (email admin@reavivaapp.com). */
router.post("/admin-login", adminLoginLimiter, ah(async (req, res) => {
  const adminCode = process.env.ADMIN_CODE;
  if (!adminCode)
    return res.status(503).json({ error: "Acceso de administrador no configurado" });

  const code = String(req.body?.code || "").trim();
  const a = Buffer.from(code), b = Buffer.from(adminCode);
  const okCode = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!okCode) {
    recordFailedLogin(getClientIp(req), req);
    return res.status(401).json({ error: "Código incorrecto" });
  }
  clearFailedLogins(getClientIp(req));

  const ADMIN_EMAIL = "admin@reavivaapp.com";
  let row = await db.get("SELECT * FROM users WHERE email = ?", ADMIN_EMAIL);
  if (!row) {
    const hash = bcrypt.hashSync("admin-" + Date.now() + "-" + Math.random(), 10);
    const info = await db.run(
        "INSERT INTO users (email, name, password_hash, subscribed, is_admin) VALUES (?, ?, ?, 1, 1)"
      , ADMIN_EMAIL, "Georges", hash);
    row = await db.get("SELECT * FROM users WHERE id = ?", info.lastInsertRowid);
  } else if (row.is_admin !== 1 || row.subscribed !== 1) {
    await db.run("UPDATE users SET is_admin = 1, subscribed = 1 WHERE id = ?", row.id);
    row = await db.get("SELECT * FROM users WHERE id = ?", row.id);
  }
  // El admin no necesita verificación de correo.
  if (row.email_verified !== 1) {
    await db.run("UPDATE users SET email_verified = 1, verification_token = NULL WHERE id = ?", row.id);
    row = await db.get("SELECT * FROM users WHERE id = ?", row.id);
  }

  trackUserIp(row.id, req); // registra IP y país (asíncrono)
  try { await db.run("UPDATE users SET last_login_at = datetime('now') WHERE id = ?", row.id); } catch (e) {}
  res.json({ token: signToken(row), user: publicUser(row) });
}));

/* GET /api/auth/me → devuelve el usuario actual (valida la sesión) */
router.get("/me", requireAuth, ah(async (req, res) => {
  const bill = await billingAccess(req.user);
  res.json({
    user: publicUser(req.user),
    billing: { blocked: bill.blocked, grace: bill.reason === "grace", graceUntil: bill.graceUntil || null },
  });
}));

/* PATCH /api/auth/language { language } (con sesión).
 * Sincroniza users.language con el idioma del DISPOSITIVO que detecta
 * el cliente (sin selector manual, corrección de Georges 24 dic 2026):
 * la app/web lo llama al entrar o cuando cambia el idioma del sistema,
 * para que los correos del sistema salgan en ese idioma aunque el
 * usuario no vuelva a hacer login. Acepta variantes ('en-US' → 'en').
 * Valor inválido o ausente → 400 (aquí sí se rechaza: es una llamada
 * explícita de sincronización, no un campo opcional de un cliente
 * viejo). Respuesta: { ok, language, user } con el payload completo. */
router.patch("/language", requireAuth, ah(async (req, res) => {
  const language = normalizeLanguage(req.body?.language);
  if (!language) {
    return res.status(400).json({
      error: authText("languageInvalid", req.user.language),
      supportedLanguages: SUPPORTED_LANGUAGES,
    });
  }
  await db.run("UPDATE users SET language = ? WHERE id = ?", language, req.user.id);
  req.user.language = language;
  res.json({ ok: true, language, user: publicUser(req.user) });
}));

/* POST /api/profile/photo  { photo: "data:image/jpeg;base64,..." }
 * Foto de perfil del usuario (máx 2MB). El frontend la redimensiona
 * a 400x400 antes de subirla. Se guarda en users.photo. */
router.post("/profile/photo", requireAuth, ah(async (req, res) => {
  const photo = String(req.body?.photo || "");
  const m = photo.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return res.status(400).json({ error: "Formato de imagen inválido" });
  // ~2.9MB en base64 ≈ 2.1MB binarios
  if (photo.length > 2.9 * 1024 * 1024)
    return res.status(400).json({ error: "La imagen es muy grande (máx 2MB)" });
  /* Magic bytes: el contenido debe ser una imagen real del tipo declarado.
   * JPEG: FF D8 FF · PNG: 89 50 4E 47 · WebP: "RIFF"...."WEBP". */
  try {
    const buf = Buffer.from(m[2].slice(0, 32), "base64");
    const declared = m[1];
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isWebp = buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP";
    const valid = (declared === "jpeg" && isJpeg) || (declared === "png" && isPng) || (declared === "webp" && isWebp);
    if (!valid) return res.status(400).json({ error: "El archivo no es una imagen válida" });
  } catch (e) {
    return res.status(400).json({ error: "No se pudo verificar la imagen" });
  }
  await db.run("UPDATE users SET photo = ? WHERE id = ?", photo, req.user.id);
  res.json({ ok: true });
}));

/* POST /api/profile/cover  { cover: "data:image/jpeg;base64,..." }
 * Foto de portada del usuario (máx 3MB). Se guarda en users.cover_photo. */
router.post("/profile/cover", requireAuth, ah(async (req, res) => {
  const cover = String(req.body?.cover || "");
  const m = cover.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return res.status(400).json({ error: "Formato de imagen inválido" });
  if (cover.length > 4 * 1024 * 1024)
    return res.status(400).json({ error: "La imagen es muy grande (máx 3MB)" });
  try {
    const buf = Buffer.from(m[2].slice(0, 32), "base64");
    const declared = m[1];
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isWebp = buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP";
    const valid = (declared === "jpeg" && isJpeg) || (declared === "png" && isPng) || (declared === "webp" && isWebp);
    if (!valid) return res.status(400).json({ error: "El archivo no es una imagen válida" });
  } catch (e) {
    return res.status(400).json({ error: "No se pudo verificar la imagen" });
  }
  await db.run("UPDATE users SET cover_photo = ? WHERE id = ?", cover, req.user.id);
  res.json({ ok: true });
}));

/* Actualizar descripción/bio del perfil (mín 10, máx 100 caracteres). */
router.post("/profile/bio", requireAuth, ah(async (req, res) => {
  const bio = String(req.body?.bio || "").trim().slice(0, 100);
  if (bio.length < 10)
    return res.status(400).json({ error: "La descripción debe tener mínimo 10 caracteres" });
  await db.run("UPDATE users SET bio = ? WHERE id = ?", bio, req.user.id);
  res.json({ ok: true, bio });
}));

/* ---------- Cumplimiento legal (23 dic 2026) ---------- */

function legalPage(title, emoji, text, extraHtml, language) {
  const lang = languageOrDefault(language);
  const goText = { es: "Ir a Reaviva tu Fe", en: "Go to Reaviva tu Fe", fr: "Aller à Reaviva tu Fe", pt: "Ir para o Reaviva tu Fe" }[lang];
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="UTF-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1.0">` +
    `<title>${title} — Reaviva tu Fe</title>` +
    `<link rel="icon" type="image/png" href="/favicon.png"></head>` +
    `<body style="margin:0;background:#faf6f1;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;">` +
    `<div style="max-width:520px;margin:0 auto;padding:60px 20px;text-align:center;">` +
    `<div style="font-size:1.5rem;font-weight:800;color:#4a3728;">Reaviva tu Fe<span style="color:#c4704f;">.</span></div>` +
    `<div style="font-size:3.5rem;margin:24px 0 12px;">${emoji}</div>` +
    `<h1 style="color:#4a3728;font-size:1.5rem;">${title}</h1>` +
    `<p style="color:#7a6252;line-height:1.6;">${text}</p>` +
    (extraHtml || "") +
    `<p style="margin-top:24px;"><a href="/" style="color:#c4704f;">${goText}</a></p>` +
    `</div></body></html>`;
}

/* Baja de correos masivos. GET muestra confirmación (los escáneres de
 * correo que precargan enlaces NO dan de baja a nadie); POST confirma
 * (también es el one-click de List-Unsubscribe-Post). Token firmado
 * HMAC por usuario+correo: no se puede dar de baja a otro. */
async function unsubscribeUser(req) {
  const uid = Number(req.query.u || req.body?.u || 0);
  const token = String(req.query.t || req.body?.t || "");
  if (!uid || !token) return null;
  const row = await db.get("SELECT id, email, deleted_at, language FROM users WHERE id = ?", uid);
  if (!row || row.deleted_at) return null;
  if (!verifyUnsubscribeToken(row.id, row.email, token)) return null;
  return row;
}
/* Textos de la baja en los 4 idiomas (la página va en el idioma
 * guardado del usuario; enlace inválido: idioma del navegador). */
const UNSUB_TEXT = {
  invalidTitle: { es: "Enlace no válido", en: "Invalid link", fr: "Lien invalide", pt: "Link inválido" },
  invalidText: {
    es: "Este enlace de baja no es válido. Si quieres dejar de recibir correos de saludo, escríbenos desde la página de contacto.",
    en: "This unsubscribe link is not valid. If you'd like to stop receiving greeting emails, write to us from the contact page.",
    fr: "Ce lien de désinscription n'est pas valide. Si tu veux arrêter de recevoir les e-mails de salutation, écris-nous depuis la page de contact.",
    pt: "Este link de cancelamento não é válido. Se quiser deixar de receber e-mails de saudação, escreva-nos a partir da página de contato.",
  },
  invalidShort: {
    es: "Este enlace de baja no es válido.",
    en: "This unsubscribe link is not valid.",
    fr: "Ce lien de désinscription n'est pas valide.",
    pt: "Este link de cancelamento não é válido.",
  },
  confirmTitle: {
    es: "¿Dejar de recibir correos de saludo?",
    en: "Stop receiving greeting emails?",
    fr: "Arrêter de recevoir les e-mails de salutation ?",
    pt: "Deixar de receber e-mails de saudação?",
  },
  confirmText: {
    es: "Ya no recibirás los correos de saludo y fechas especiales de Reaviva tu Fe. Los correos necesarios de tu cuenta (confirmación, seguridad y avisos de tu plan) seguirán llegando.",
    en: "You will no longer receive Reaviva tu Fe greeting and special-date emails. The emails your account needs (confirmation, security and plan notices) will keep arriving.",
    fr: "Tu ne recevras plus les e-mails de salutation et de dates spéciales de Reaviva tu Fe. Les e-mails nécessaires à ton compte (confirmation, sécurité et avis sur ton plan) continueront d'arriver.",
    pt: "Você não receberá mais os e-mails de saudação e datas especiais do Reaviva tu Fe. Os e-mails necessários da sua conta (confirmação, segurança e avisos do seu plano) continuarão chegando.",
  },
  confirmButton: { es: "Sí, darme de baja", en: "Yes, unsubscribe me", fr: "Oui, me désinscrire", pt: "Sim, cancelar a inscrição" },
  doneTitle: { es: "Listo, te diste de baja 💛", en: "Done, you're unsubscribed 💛", fr: "C'est fait, tu es désinscrit(e) 💛", pt: "Pronto, inscrição cancelada 💛" },
  doneText: {
    es: "Ya no recibirás correos de saludo de Reaviva tu Fe. Tu cuenta y tu progreso siguen igual; puedes volver a activar los correos cuando quieras desde tu perfil.",
    en: "You will no longer receive Reaviva tu Fe greeting emails. Your account and progress stay the same; you can turn the emails back on whenever you like from your profile.",
    fr: "Tu ne recevras plus les e-mails de salutation de Reaviva tu Fe. Ton compte et ta progression restent les mêmes ; tu peux réactiver les e-mails quand tu veux depuis ton profil.",
    pt: "Você não receberá mais e-mails de saudação do Reaviva tu Fe. A sua conta e o seu progresso continuam iguais; você pode reativar os e-mails quando quiser a partir do seu perfil.",
  },
};
const ut = (key, lang) => UNSUB_TEXT[key][languageOrDefault(lang)] || UNSUB_TEXT[key].es;

router.get("/unsubscribe", ah(async (req, res) => {
  const row = await unsubscribeUser(req);
  if (!row) {
    const lang = requestLanguage(req);
    return res.status(400).send(legalPage(ut("invalidTitle", lang), "⚠️",
      ut("invalidText", lang), null, lang));
  }
  const action = "/api/auth/unsubscribe?u=" + row.id + "&t=" + encodeURIComponent(String(req.query.t || ""));
  return res.send(legalPage(ut("confirmTitle", row.language), "💌",
    ut("confirmText", row.language),
    `<form method="POST" action="${action}"><button type="submit" style="display:inline-block;margin-top:16px;background:#c4704f;color:#fff;border:0;cursor:pointer;font-weight:700;padding:14px 34px;border-radius:12px;font-size:1rem;">${ut("confirmButton", row.language)}</button></form>`,
    row.language));
}));
router.post("/unsubscribe", ah(async (req, res) => {
  const row = await unsubscribeUser(req);
  if (!row) {
    const lang = requestLanguage(req);
    return res.status(400).send(legalPage(ut("invalidTitle", lang), "⚠️",
      ut("invalidShort", lang), null, lang));
  }
  await db.run(
    "UPDATE users SET email_unsubscribed_at = datetime('now'), marketing_opt_in = 0 WHERE id = ?",
    row.id);
  return res.send(legalPage(ut("doneTitle", row.language), "✅",
    ut("doneText", row.language), null, row.language));
}));

/* POST /api/auth/marketing-consent { optIn: true|false } (con sesión):
 * activa o desactiva el consentimiento de correos de saludo. */
router.post("/marketing-consent", requireAuth, ah(async (req, res) => {
  const optIn = req.body?.optIn === true ? 1 : 0;
  await db.run(
    `UPDATE users SET marketing_opt_in = ?,
       marketing_opt_in_at = CASE WHEN ? = 1 THEN datetime('now') ELSE marketing_opt_in_at END,
       email_unsubscribed_at = CASE WHEN ? = 1 THEN NULL ELSE datetime('now') END
     WHERE id = ?`, optIn, optIn, optIn, req.user.id);
  res.json({ ok: true, marketingOptIn: optIn === 1 });
}));

/* GET /api/auth/export-data (con sesión): descarga JSON con los datos
 * básicos del PROPIO usuario (perfil, progreso, diario, plan, RV).
 * Nunca incluye contraseña, tokens ni datos de otros usuarios. */
router.get("/export-data", requireAuth, ah(async (req, res) => {
  const u = await db.get(
    `SELECT id, email, name, birthdate, gender, country, country_code, bio,
            platform, created_at, email_verified, subscribed, plan_type,
            plan_expires_at, credits, terms_accepted_at, terms_version,
            marketing_opt_in, email_unsubscribed_at, program_start, last_login_at,
            language
     FROM users WHERE id = ?`, req.user.id);
  if (!u) return res.status(404).json({ error: "Usuario no encontrado" });
  const progress = await db.all(
    "SELECT day, done_at FROM progress WHERE user_id = ? ORDER BY day", u.id);
  const journal = await db.all(
    "SELECT date, mood, text, updated_at FROM journal WHERE user_id = ? ORDER BY date", u.id);
  const data = {
    exportadoEl: new Date().toISOString(),
    perfil: {
      id: u.id, nombre: u.name, correo: u.email,
      fechaNacimiento: u.birthdate, sexo: u.gender, pais: u.country,
      codigoPais: u.country_code, bio: u.bio, plataforma: u.platform,
      registradoEl: u.created_at, correoVerificado: u.email_verified === 1,
      inicioPrograma: u.program_start, ultimoAcceso: u.last_login_at,
      idioma: languageOrDefault(u.language),
    },
    plan: {
      suscrito: u.subscribed === 1, tipo: u.plan_type,
      venceEl: u.plan_expires_at, saldoRV: u.credits || 0,
    },
    consentimientos: {
      terminosAceptadosEl: u.terms_accepted_at,
      versionTerminos: u.terms_version,
      correosDeSaludo: u.marketing_opt_in === 1 && !u.email_unsubscribed_at,
    },
    progreso: progress.map((p) => ({ dia: p.day, completadoEl: p.done_at })),
    diario: journal.map((j) => ({ fecha: j.date, animo: j.mood, texto: j.text, actualizadoEl: j.updated_at })),
  };
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="mis-datos-reaviva-tu-fe.json"');
  return res.send(JSON.stringify(data, null, 2));
}));

/* GET /api/auth/subscription (con sesión): origen del plan y cómo
 * gestionarlo/cancelarlo según dónde se compró (PayPal web, Google
 * Play o App Store). La app/web muestran el botón con esta info. */
router.get("/subscription", requireAuth, ah(async (req, res) => {
  const u = req.user;
  const planType = getPlanType(u);
  let source = "none", manageUrl = null, instructions = null;
  if (u.is_admin === 1) {
    source = "admin";
  } else if (u.subscribed === 1) {
    const paypal = await db.get(
      "SELECT status FROM paypal_subscriptions WHERE email = ?",
      String(u.email || "").toLowerCase()).catch(() => null);
    const play = await db.get(
      "SELECT 1 AS x FROM play_purchases WHERE user_id = ? AND kind = 'subscription' AND status = 'granted' AND (expiry_ms IS NULL OR expiry_ms > ?)",
      u.id, Date.now()).catch(() => null);
    if (play) {
      source = "google_play";
      manageUrl = "https://play.google.com/store/account/subscriptions?package=com.reaviva.app";
      instructions = "Tu suscripción es de Google Play: gestiónala o cancélala en Google Play > Pagos y suscripciones > Suscripciones. Tu acceso sigue hasta el final del período pagado.";
    } else if (paypal && paypal.status === "ACTIVE") {
      source = "paypal";
      manageUrl = "https://www.paypal.com/myaccount/autopay/";
      instructions = "Tu suscripción es de PayPal (web): gestiónala o cancélala en PayPal > Configuración > Pagos > Pagos automáticos. Tu acceso sigue hasta el final del período pagado.";
    } else if (u.platform === "ios") {
      source = "app_store";
      manageUrl = "https://apps.apple.com/account/subscriptions";
      instructions = "Tu suscripción es del App Store: gestiónala o cancélala en Ajustes > tu nombre > Suscripciones (o en el enlace). Tu acceso sigue hasta el final del período pagado.";
    } else {
      source = "manual";
      instructions = "Tu plan fue activado por el equipo de Reaviva tu Fe y no se renueva automáticamente. Si tienes dudas, escríbenos desde Contacto.";
    }
  }
  res.json({
    subscribed: u.subscribed === 1,
    planType,
    source,
    planExpiresAt: u.plan_expires_at || null,
    autoRenews: source === "paypal" || source === "google_play" || source === "app_store",
    manageUrl,
    instructions,
  });
}));

/* POST /api/auth/cancel-subscription { reason? } (con sesión).
 * Botón de cancelación visible y fácil (pedido de Georges):
 *   - PayPal: cancela DE VERDAD vía API; acceso hasta fin del período.
 *   - Google Play / App Store: no se puede cancelar por el usuario;
 *     se registra como pending_store y se devuelve enlace+instrucciones
 *     para completarla en la tienda.
 *   - Plan manual: se desactiva de inmediato.
 * Toda cancelación queda registrada (panel admin) y arranca la ventana
 * de mensajes de regreso de 90 días (ver api/winback.js). */
router.post("/cancel-subscription", requireAuth, ah(async (req, res) => {
  const u = req.user;
  if (u.is_admin === 1)
    return res.status(403).json({ error: "La cuenta de administrador no tiene suscripción que cancelar." });
  if (u.subscribed !== 1)
    return res.status(400).json({ error: "No tienes una suscripción activa." });
  const reason = String(req.body?.reason || "").trim().slice(0, 300) || null;
  const planType = getPlanType(u);

  // Origen del plan (misma lógica que GET /subscription).
  const paypal = await db.get(
    "SELECT status, next_billing_date FROM paypal_subscriptions WHERE email = ?",
    String(u.email || "").toLowerCase()).catch(() => null);
  const play = await db.get(
    "SELECT expiry_ms FROM play_purchases WHERE user_id = ? AND kind = 'subscription' AND status = 'granted' AND (expiry_ms IS NULL OR expiry_ms > ?) ORDER BY expiry_ms DESC LIMIT 1",
    u.id, Date.now()).catch(() => null);

  let source, status = "cancelled", effectiveUntil = u.plan_expires_at || null;
  let manageUrl = null, message;

  if (play) {
    source = "google_play";
    status = "pending_store";
    effectiveUntil = play.expiry_ms ? new Date(Number(play.expiry_ms)).toISOString().slice(0, 10) : effectiveUntil;
    manageUrl = "https://play.google.com/store/account/subscriptions?package=com.reaviva.app";
    message = "Tu suscripción es de Google Play y solo tú puedes cancelarla en la tienda: abre el enlace, elige Reaviva tu Fe y toca Cancelar. Tu acceso sigue hasta el final del período pagado. Registramos tu cancelación 💛";
  } else if (paypal && paypal.status === "ACTIVE") {
    source = "paypal";
    // Require perezoso: billing.js requiere auth.js (evita el ciclo).
    const { cancelPaypalSubscription } = require("./billing");
    const r = await cancelPaypalSubscription(u.email, reason || undefined);
    if (!r.ok) {
      await db.run(
        `INSERT INTO subscription_cancellations (user_id, email, name, plan_type, source, reason, status, effective_until, winback_until)
         VALUES (?, ?, ?, ?, 'paypal', ?, 'failed', ?, NULL)`,
        u.id, u.email, u.name || null, planType, reason, effectiveUntil).catch(() => {});
      return res.status(502).json({
        error: "No pudimos cancelar tu suscripción de PayPal automáticamente. Puedes cancelarla en PayPal > Pagos automáticos, o escríbenos desde Contacto y te ayudamos.",
        manageUrl: "https://www.paypal.com/myaccount/autopay/",
      });
    }
    effectiveUntil = r.nextBillingDate || effectiveUntil;
    if (effectiveUntil)
      await db.run("UPDATE users SET plan_expires_at = ? WHERE id = ?", String(effectiveUntil).slice(0, 10), u.id);
    message = "Tu suscripción de PayPal quedó cancelada ✅ No se te cobrará de nuevo. Tu acceso sigue activo hasta el final del período ya pagado, y tu progreso y tus RV se conservan 💛";
  } else if (u.platform === "ios") {
    source = "app_store";
    status = "pending_store";
    manageUrl = "https://apps.apple.com/account/subscriptions";
    message = "Tu suscripción es del App Store y solo tú puedes cancelarla en tu iPhone: Ajustes > tu nombre > Suscripciones > Reaviva tu Fe > Cancelar. Tu acceso sigue hasta el final del período pagado. Registramos tu cancelación 💛";
  } else {
    source = "manual";
    await db.run("UPDATE users SET subscribed = 0, plan_type = NULL, plan_expires_at = NULL WHERE id = ?", u.id);
    effectiveUntil = null;
    message = "Tu plan quedó cancelado ✅ Tu cuenta sigue activa en modo gratuito y tu progreso y tus RV se conservan 💛";
  }

  const info = await db.run(
    `INSERT INTO subscription_cancellations
       (user_id, email, name, plan_type, source, reason, status, effective_until, winback_until)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+90 days'))`,
    u.id, u.email, u.name || null, planType, source, reason, status,
    effectiveUntil ? String(effectiveUntil).slice(0, 10) : null);
  return res.json({
    ok: true,
    cancellationId: Number(info.lastInsertRowid),
    source, status, planType,
    effectiveUntil: effectiveUntil ? String(effectiveUntil).slice(0, 10) : null,
    manageUrl, message,
  });
}));

module.exports = { router, requireAuth, verifyToken, TERMS_VERSION };
