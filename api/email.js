/* Reaviva — envío de correos del sistema.
 *
 * Proveedor: Resend (https://resend.com) vía su API REST — sin dependencias
 * extra, solo fetch. La API key se lee de RESEND_API_KEY.
 *
 * Si RESEND_API_KEY no está configurada, NO se crashea: el correo se
 * registra en el log del servidor y el panel de administrador muestra el
 * link de verificación manualmente (ver /api/admin/users).
 *
 * IDIOMAS (24 dic 2026): cada correo del sistema acepta `language`
 * ('es'|'en'|'fr'|'pt', ver api/language.js) y se construye en ese
 * idioma; sin idioma o con uno inválido sale en español, como siempre.
 * Los constructores build*Email devuelven { subject, html } sin enviar
 * nada (las pruebas los inspeccionan; nunca se manda correo real en
 * test). Los send* conservan su comportamiento anterior
 * (fire-and-forget salvo diario/renovación, que devuelven la promesa).
 * Los correos a admin/reportes NO pasan por aquí y quedan en español.
 */
"use strict";

const crypto = require("crypto");
const { languageOrDefault, localeFor, pick } = require("./language");

const SITE_URL = (process.env.SITE_URL || "https://www.reavivaapp.com").replace(/\/$/, "");
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const FROM = "Reaviva tu Fe <noreply@reavivaapp.com>";

function isEmailConfigured() {
  return !!RESEND_API_KEY;
}

function verificationUrl(token) {
  return SITE_URL + "/api/auth/verify?token=" + encodeURIComponent(token);
}

/* ---- Baja de correos masivos (unsubscribe firmado) ----
 * Token HMAC-SHA256 sobre "userId:email" con el secreto del servidor
 * (JWT_SECRET ya resuelto por server.js en producción). Sin el secreto
 * no se puede falsificar la baja de otro usuario. El enlace lleva a
 * GET /api/auth/unsubscribe (página de confirmación) y acepta POST
 * directo para el one-click de List-Unsubscribe-Post (Gmail/Yahoo). */
function unsubscribeSecret() {
  return process.env.JWT_SECRET || process.env.ADMIN_CODE || "dev-secret-change-me";
}
function unsubscribeToken(userId, email) {
  return crypto.createHmac("sha256", unsubscribeSecret())
    .update(String(userId) + ":" + String(email || "").toLowerCase())
    .digest("hex");
}
function verifyUnsubscribeToken(userId, email, token) {
  const expected = unsubscribeToken(userId, email);
  const a = Buffer.from(String(token || "")), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function unsubscribeUrl(userId, email) {
  return SITE_URL + "/api/auth/unsubscribe?u=" + encodeURIComponent(userId) +
    "&t=" + unsubscribeToken(userId, email);
}

const esc = (s) => String(s || "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));

/* Nombre seguro para saludar, con respaldo según idioma. */
function safeName(name, language) {
  const fallback = pick({ es: "amigo/a", en: "friend", fr: "ami(e)", pt: "amigo(a)" }, language);
  return esc(name || fallback);
}

const SHELL_TEXT = {
  tagline: {
    es: "30 días para soltar el dolor y recuperar tu paz",
    en: "30 days to let go of the pain and recover your peace",
    fr: "30 jours pour lâcher la douleur et retrouver ta paix",
    pt: "30 dias para soltar a dor e recuperar a sua paz",
  },
  footer: {
    es: "Reaviva tu Fe — tu proceso de sanación, un día a la vez 💛",
    en: "Reaviva tu Fe — your healing journey, one day at a time 💛",
    fr: "Reaviva tu Fe — ton chemin de guérison, un jour à la fois 💛",
    pt: "Reaviva tu Fe — o seu processo de cura, um dia de cada vez 💛",
  },
};

/* Plantilla base del correo: cálida, con la marca Reaviva. */
function emailShell(title, bodyHtml, language) {
  const lang = languageOrDefault(language);
  return (
    `<!DOCTYPE html><html lang="${lang}"><head><meta charset="UTF-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1.0"></head>` +
    `<body style="margin:0;padding:0;background:#faf6f1;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;">` +
    `<div style="max-width:560px;margin:0 auto;padding:32px 20px;">` +
    `<div style="text-align:center;margin-bottom:24px;">` +
    `<div style="font-size:1.6rem;font-weight:800;color:#4a3728;">Reaviva tu Fe<span style="color:#c4704f;">.</span></div>` +
    `<div style="font-size:.8rem;color:#7a6252;">${pick(SHELL_TEXT.tagline, lang)}</div>` +
    `</div>` +
    `<div style="background:#ffffff;border-radius:20px;padding:32px 28px;box-shadow:0 4px 20px rgba(74,55,40,.08);">` +
    `<h1 style="color:#4a3728;font-size:1.35rem;margin:0 0 16px;">${title}</h1>` +
    bodyHtml +
    `</div>` +
    `<p style="text-align:center;font-size:.75rem;color:#7a6252;margin-top:20px;">` +
    `${pick(SHELL_TEXT.footer, lang)}</p>` +
    `</div></body></html>`
  );
}

function buttonHtml(url, label) {
  return (
    `<div style="text-align:center;margin:26px 0;">` +
    `<a href="${url}" style="display:inline-block;background:#c4704f;color:#ffffff;` +
    `text-decoration:none;font-weight:700;padding:14px 34px;border-radius:12px;font-size:1rem;">${label}</a>` +
    `</div>`
  );
}

const P = `style="color:#4a3728;line-height:1.6;"`;
const SMALL = `style="font-size:.85rem;color:#7a6252;"`;
const SMALL_LH = `style="font-size:.85rem;color:#7a6252;line-height:1.6;"`;

/* Envía un correo vía Resend. No bloquea: devuelve una promesa que
 * nunca rechaza de forma fatal (los errores se registran en el log). */
async function sendEmail({ to, subject, html, headers, attachments }) {
  if (!isEmailConfigured()) {
    console.log(`[email] RESEND_API_KEY no configurada — correo NO enviado a ${to} (asunto: "${subject}")`);
    return { sent: false, reason: "no-api-key" };
  }
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: FROM, to, subject, html, ...(headers ? { headers } : {}), ...(attachments && attachments.length ? { attachments } : {}) }),
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      console.error(`[email] Resend devolvió ${r.status}: ${t.slice(0, 200)}`);
      return { sent: false, reason: "resend-" + r.status };
    }
    const j = await r.json().catch(() => ({}));
    console.log(`[email] enviado a ${to} (id: ${j.id || "?"})`);
    return { sent: true, id: j.id };
  } catch (e) {
    console.error(`[email] error enviando a ${to}: ${e.message}`);
    return { sent: false, reason: e.message };
  }
}

/* Correo 1: verificación de cuenta tras el registro. */
function buildVerificationEmail({ name, token, language }) {
  const lang = languageOrDefault(language);
  const url = verificationUrl(token);
  const t = {
    es: {
      subject: "Confirma tu cuenta en Reaviva tu Fe 💛",
      hello: `Hola ${safeName(name, lang)} 💛`,
      p1: `Gracias por crear tu cuenta en <b>Reaviva tu Fe</b>. Estás a un clic de empezar tu programa de 30 días para soltar el dolor y recuperar tu paz.`,
      p2: `Confirma tu correo para activar tu cuenta:`,
      button: "Confirmar mi cuenta",
      fallback: `Si el botón no funciona, copia y pega este link en tu navegador:<br>`,
      ignore: `Si no creaste esta cuenta, ignora este correo.`,
    },
    en: {
      subject: "Confirm your Reaviva tu Fe account 💛",
      hello: `Hello ${safeName(name, lang)} 💛`,
      p1: `Thank you for creating your account on <b>Reaviva tu Fe</b>. You are one click away from starting your 30-day program to let go of the pain and recover your peace.`,
      p2: `Confirm your email to activate your account:`,
      button: "Confirm my account",
      fallback: `If the button doesn't work, copy and paste this link into your browser:<br>`,
      ignore: `If you didn't create this account, please ignore this email.`,
    },
    fr: {
      subject: "Confirme ton compte Reaviva tu Fe 💛",
      hello: `Bonjour ${safeName(name, lang)} 💛`,
      p1: `Merci d'avoir créé ton compte sur <b>Reaviva tu Fe</b>. Tu es à un clic de commencer ton programme de 30 jours pour lâcher la douleur et retrouver ta paix.`,
      p2: `Confirme ton adresse e-mail pour activer ton compte :`,
      button: "Confirmer mon compte",
      fallback: `Si le bouton ne fonctionne pas, copie et colle ce lien dans ton navigateur :<br>`,
      ignore: `Si tu n'as pas créé ce compte, ignore cet e-mail.`,
    },
    pt: {
      subject: "Confirme a sua conta no Reaviva tu Fe 💛",
      hello: `Olá ${safeName(name, lang)} 💛`,
      p1: `Obrigado por criar a sua conta no <b>Reaviva tu Fe</b>. Você está a um clique de começar o seu programa de 30 dias para soltar a dor e recuperar a sua paz.`,
      p2: `Confirme o seu e-mail para ativar a sua conta:`,
      button: "Confirmar a minha conta",
      fallback: `Se o botão não funcionar, copie e cole este link no seu navegador:<br>`,
      ignore: `Se você não criou esta conta, ignore este e-mail.`,
    },
  }[lang];
  const html = emailShell(
    t.hello,
    `<p ${P}>${t.p1}</p>` +
    `<p ${P}>${t.p2}</p>` +
    buttonHtml(url, t.button) +
    `<p ${SMALL_LH}>${t.fallback}` +
    `<a href="${url}" style="color:#c4704f;word-break:break-all;">${url}</a></p>` +
    `<p ${SMALL}>${t.ignore}</p>`,
    lang
  );
  return { subject: t.subject, html };
}

function sendVerificationEmail({ to, name, token, language }) {
  if (!isEmailConfigured()) {
    console.log(`[email] link de verificación para ${to}: ${verificationUrl(token)}`);
  }
  const { subject, html } = buildVerificationEmail({ name, token, language });
  // Fire-and-forget: el registro no debe esperar al correo.
  sendEmail({ to, subject, html }).catch(() => {});
}

/* Correo 2: bienvenida tras confirmar la cuenta. */
function buildWelcomeEmail({ name, language }) {
  const lang = languageOrDefault(language);
  const loginUrl = SITE_URL + "/";
  const t = {
    es: {
      subject: "¡Tu cuenta Reaviva tu Fe está activa! 🎉",
      hello: `Hola ${safeName(name, lang)},`,
      p1: `Tu correo quedó confirmado y tu cuenta ya está <b>activa</b>. Ya puedes entrar con tu correo y tu contraseña cuando quieras.`,
      p2: `Esto es lo que te espera:`,
      items: [
        `🎁 <b>7 días gratis</b> para empezar sin compromiso`,
        `📅 Un <b>programa guiado de 30 días</b>, un paso a la vez`,
        `📓 Tu diario emocional y tu progreso personal`,
      ],
      button: "Entrar a mi cuenta",
      closing: `Nos alegra que estés aquí. Un día a la vez 💛`,
    },
    en: {
      subject: "Your Reaviva tu Fe account is active! 🎉",
      hello: `Hello ${safeName(name, lang)},`,
      p1: `Your email is confirmed and your account is now <b>active</b>. You can sign in with your email and password whenever you like.`,
      p2: `Here is what awaits you:`,
      items: [
        `🎁 <b>7 free days</b> to get started with no commitment`,
        `📅 A <b>guided 30-day program</b>, one step at a time`,
        `📓 Your emotional journal and your personal progress`,
      ],
      button: "Go to my account",
      closing: `We're glad you're here. One day at a time 💛`,
    },
    fr: {
      subject: "Ton compte Reaviva tu Fe est actif ! 🎉",
      hello: `Bonjour ${safeName(name, lang)},`,
      p1: `Ton adresse e-mail est confirmée et ton compte est maintenant <b>actif</b>. Tu peux te connecter avec ton e-mail et ton mot de passe quand tu veux.`,
      p2: `Voici ce qui t'attend :`,
      items: [
        `🎁 <b>7 jours gratuits</b> pour commencer sans engagement`,
        `📅 Un <b>programme guidé de 30 jours</b>, un pas à la fois`,
        `📓 Ton journal émotionnel et ta progression personnelle`,
      ],
      button: "Accéder à mon compte",
      closing: `Nous sommes heureux que tu sois là. Un jour à la fois 💛`,
    },
    pt: {
      subject: "A sua conta do Reaviva tu Fe está ativa! 🎉",
      hello: `Olá ${safeName(name, lang)},`,
      p1: `O seu e-mail foi confirmado e a sua conta já está <b>ativa</b>. Você já pode entrar com o seu e-mail e a sua senha quando quiser.`,
      p2: `Isto é o que espera por você:`,
      items: [
        `🎁 <b>7 dias grátis</b> para começar sem compromisso`,
        `📅 Um <b>programa guiado de 30 dias</b>, um passo de cada vez`,
        `📓 O seu diário emocional e o seu progresso pessoal`,
      ],
      button: "Entrar na minha conta",
      closing: `Ficamos felizes por você estar aqui. Um dia de cada vez 💛`,
    },
  }[lang];
  const html = emailShell(
    t.subject,
    `<p ${P}>${t.hello}</p>` +
    `<p ${P}>${t.p1}</p>` +
    `<p ${P}>${t.p2}</p>` +
    `<ul style="color:#4a3728;line-height:1.8;">` +
    t.items.map((i) => `<li>${i}</li>`).join("") +
    `</ul>` +
    buttonHtml(loginUrl, t.button) +
    `<p ${SMALL}>${t.closing}</p>`,
    lang
  );
  return { subject: t.subject, html };
}

function sendWelcomeEmail({ to, name, language }) {
  const { subject, html } = buildWelcomeEmail({ name, language });
  // Fire-and-forget.
  sendEmail({ to, subject, html }).catch(() => {});
}

/* Correo: el administrador asignó/cambió/quitó el plan manualmente.
 * El usuario recibe TODOS los beneficios del plan (acceso vía
 * users.plan_type) + el bono RV (+50 mensual / +200 anual) y este aviso. */
function buildPlanChangedEmail({ name, plan, bonus, language }) {
  const lang = languageOrDefault(language);
  const loginUrl = SITE_URL + "/";
  const hello = {
    es: `Hola ${safeName(name, lang)},`,
    en: `Hello ${safeName(name, lang)},`,
    fr: `Bonjour ${safeName(name, lang)},`,
    pt: `Olá ${safeName(name, lang)},`,
  }[lang];
  const button = pick({
    es: "Entrar a mi cuenta", en: "Go to my account",
    fr: "Accéder à mon compte", pt: "Entrar na minha conta",
  }, lang);
  if (plan === "monthly" || plan === "annual") {
    const esAnual = plan === "annual";
    const t = {
      es: {
        subject: esAnual ? "¡Tu plan Anual está activo! ⭐" : "¡Tu plan Mensual está activo! 🎉",
        intro: `¡Buenas noticias! Tu cuenta ahora tiene el <b>plan ${esAnual ? "Anual" : "Mensual"}</b> de Reaviva tu Fe activo, con todos sus beneficios:`,
        beneficios: esAnual
          ? [`⭐ <b>Todo el programa de 30 días</b> sin límites`,
             `💬 Comunidad y <b>mensajes privados</b> con videollamada 📹 y archivos`,
             `🔗 Enlaces promocionales a solo 2 RV`,
             `⏰ Tus mensajes duran 24 horas`]
          : [`💳 <b>Todo el programa de 30 días</b> sin límites`,
             `💬 Comunidad y <b>mensajes privados</b>`,
             `🔗 Enlaces promocionales a solo 2 RV`,
             `⏰ Tus mensajes duran 5 horas`],
        bonus: `🎁 Además te regalamos <b>${bonus} RV</b>, que ya están en tu cuenta.`,
        closing: `Aprovéchalo al máximo. Un día a la vez 💛`,
      },
      en: {
        subject: esAnual ? "Your Annual plan is active! ⭐" : "Your Monthly plan is active! 🎉",
        intro: `Good news! Your account now has the Reaviva tu Fe <b>${esAnual ? "Annual" : "Monthly"} plan</b> active, with all its benefits:`,
        beneficios: esAnual
          ? [`⭐ <b>The full 30-day program</b> with no limits`,
             `💬 Community and <b>private messages</b> with video calls 📹 and files`,
             `🔗 Promotional links for just 2 RV`,
             `⏰ Your messages last 24 hours`]
          : [`💳 <b>The full 30-day program</b> with no limits`,
             `💬 Community and <b>private messages</b>`,
             `🔗 Promotional links for just 2 RV`,
             `⏰ Your messages last 5 hours`],
        bonus: `🎁 We also gave you <b>${bonus} RV</b>, already in your account.`,
        closing: `Make the most of it. One day at a time 💛`,
      },
      fr: {
        subject: esAnual ? "Ton plan Annuel est actif ! ⭐" : "Ton plan Mensuel est actif ! 🎉",
        intro: `Bonne nouvelle ! Ton compte a maintenant le <b>plan ${esAnual ? "Annuel" : "Mensuel"}</b> de Reaviva tu Fe actif, avec tous ses avantages :`,
        beneficios: esAnual
          ? [`⭐ <b>Tout le programme de 30 jours</b> sans limites`,
             `💬 Communauté et <b>messages privés</b> avec appels vidéo 📹 et fichiers`,
             `🔗 Liens promotionnels à seulement 2 RV`,
             `⏰ Tes messages durent 24 heures`]
          : [`💳 <b>Tout le programme de 30 jours</b> sans limites`,
             `💬 Communauté et <b>messages privés</b>`,
             `🔗 Liens promotionnels à seulement 2 RV`,
             `⏰ Tes messages durent 5 heures`],
        bonus: `🎁 Nous t'offrons aussi <b>${bonus} RV</b>, déjà sur ton compte.`,
        closing: `Profites-en au maximum. Un jour à la fois 💛`,
      },
      pt: {
        subject: esAnual ? "O seu plano Anual está ativo! ⭐" : "O seu plano Mensal está ativo! 🎉",
        intro: `Boas notícias! A sua conta agora tem o <b>plano ${esAnual ? "Anual" : "Mensal"}</b> do Reaviva tu Fe ativo, com todos os seus benefícios:`,
        beneficios: esAnual
          ? [`⭐ <b>Todo o programa de 30 dias</b> sem limites`,
             `💬 Comunidade e <b>mensagens privadas</b> com videochamada 📹 e arquivos`,
             `🔗 Links promocionais por apenas 2 RV`,
             `⏰ As suas mensagens duram 24 horas`]
          : [`💳 <b>Todo o programa de 30 dias</b> sem limites`,
             `💬 Comunidade e <b>mensagens privadas</b>`,
             `🔗 Links promocionais por apenas 2 RV`,
             `⏰ As suas mensagens duram 5 horas`],
        bonus: `🎁 Também lhe demos <b>${bonus} RV</b>, que já estão na sua conta.`,
        closing: `Aproveite ao máximo. Um dia de cada vez 💛`,
      },
    }[lang];
    const html = emailShell(
      t.subject,
      `<p ${P}>${hello}</p>` +
      `<p ${P}>${t.intro}</p>` +
      `<ul style="color:#4a3728;line-height:1.8;">${t.beneficios.map((b) => `<li>${b}</li>`).join("")}</ul>` +
      (bonus ? `<p ${P}>${t.bonus}</p>` : "") +
      buttonHtml(loginUrl, button) +
      `<p ${SMALL}>${t.closing}</p>`,
      lang
    );
    return { subject: t.subject, html };
  }
  const t = {
    es: {
      subject: "Tu plan de Reaviva tu Fe fue actualizado",
      title: "Tu plan fue actualizado",
      p1: `Te informamos que tu plan de pago en <b>Reaviva tu Fe</b> fue retirado y tu cuenta volvió al <b>plan gratuito</b>. Tu saldo de RV se conserva.`,
      p2: `Cuando quieras, puedes volver a activar un plan desde la app.`,
      closing: `Gracias por estar aquí 💛`,
    },
    en: {
      subject: "Your Reaviva tu Fe plan was updated",
      title: "Your plan was updated",
      p1: `Your paid plan on <b>Reaviva tu Fe</b> has been removed and your account is back on the <b>free plan</b>. Your RV balance is kept.`,
      p2: `Whenever you like, you can activate a plan again from the app.`,
      closing: `Thank you for being here 💛`,
    },
    fr: {
      subject: "Ton plan Reaviva tu Fe a été mis à jour",
      title: "Ton plan a été mis à jour",
      p1: `Ton plan payant sur <b>Reaviva tu Fe</b> a été retiré et ton compte est revenu au <b>plan gratuit</b>. Ton solde de RV est conservé.`,
      p2: `Quand tu veux, tu peux réactiver un plan depuis l'application.`,
      closing: `Merci d'être là 💛`,
    },
    pt: {
      subject: "O seu plano do Reaviva tu Fe foi atualizado",
      title: "O seu plano foi atualizado",
      p1: `O seu plano pago no <b>Reaviva tu Fe</b> foi retirado e a sua conta voltou ao <b>plano gratuito</b>. O seu saldo de RV é mantido.`,
      p2: `Quando quiser, pode voltar a ativar um plano a partir do aplicativo.`,
      closing: `Obrigado por estar aqui 💛`,
    },
  }[lang];
  const html = emailShell(
    t.title,
    `<p ${P}>${hello}</p>` +
    `<p ${P}>${t.p1}</p>` +
    `<p ${P}>${t.p2}</p>` +
    buttonHtml(loginUrl, button) +
    `<p ${SMALL}>${t.closing}</p>`,
    lang
  );
  return { subject: t.subject, html };
}

function sendPlanChangedEmail({ to, name, plan, bonus, language }) {
  const { subject, html } = buildPlanChangedEmail({ name, plan, bonus, language });
  sendEmail({ to, subject, html }).catch(() => {});
}

/* Correo: el pago de renovación falló (PayPal no pudo cobrar).
 * Avisa de las 48 horas de gracia con acceso total y de qué pasa si
 * no se completa el pago: todo se pausa, pero el progreso y los RV
 * se conservan. Fire-and-forget como los demás. */
function buildPaymentFailedEmail({ name, graceUntil, language }) {
  const lang = languageOrDefault(language);
  let fecha = "";
  if (graceUntil) {
    const d = new Date(String(graceUntil).replace(" ", "T") + "Z");
    if (!isNaN(d)) {
      const locale = localeFor(lang);
      const date = d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "America/La_Paz" });
      const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: "America/La_Paz" });
      fecha = pick({
        es: `${date} a las ${time}`,
        en: `${date} at ${time}`,
        fr: `${date} à ${time}`,
        pt: `${date} às ${time}`,
      }, lang);
    }
  }
  const t = {
    es: {
      subject: "⚠️ Tu pago de renovación de Reaviva tu Fe no pudo procesarse",
      hello: `Hola ${safeName(name, lang)},`,
      p1: `Intentamos renovar tu plan de <b>Reaviva tu Fe</b>, pero <b>el pago no pudo procesarse</b> (suele pasar por fondos insuficientes o una tarjeta vencida).`,
      p2: `No te preocupes: tienes <b>48 horas de gracia con acceso total</b>${fecha ? `, hasta el <b>${fecha}</b>` : ""}, para actualizar tu método de pago en PayPal o renovar tu plan desde la app.`,
      p3: `Si el pago no se completa en ese plazo, tu acceso se pausará hasta que renueves. <b>Tu progreso y tu saldo de RV se conservan</b>, no pierdes nada.`,
      button: "Renovar mi plan",
      closing: `Estamos contigo, un día a la vez 💛`,
    },
    en: {
      subject: "⚠️ Your Reaviva tu Fe renewal payment couldn't be processed",
      hello: `Hello ${safeName(name, lang)},`,
      p1: `We tried to renew your <b>Reaviva tu Fe</b> plan, but <b>the payment couldn't be processed</b> (this usually happens due to insufficient funds or an expired card).`,
      p2: `Don't worry: you have <b>48 hours of grace with full access</b>${fecha ? `, until <b>${fecha}</b>` : ""}, to update your payment method in PayPal or renew your plan from the app.`,
      p3: `If the payment isn't completed within that time, your access will pause until you renew. <b>Your progress and your RV balance are kept</b> — you lose nothing.`,
      button: "Renew my plan",
      closing: `We're with you, one day at a time 💛`,
    },
    fr: {
      subject: "⚠️ Le paiement de renouvellement de Reaviva tu Fe n'a pas pu être traité",
      hello: `Bonjour ${safeName(name, lang)},`,
      p1: `Nous avons essayé de renouveler ton plan <b>Reaviva tu Fe</b>, mais <b>le paiement n'a pas pu être traité</b> (cela arrive souvent à cause de fonds insuffisants ou d'une carte expirée).`,
      p2: `Ne t'inquiète pas : tu as <b>48 heures de grâce avec un accès total</b>${fecha ? `, jusqu'au <b>${fecha}</b>` : ""}, pour mettre à jour ton moyen de paiement dans PayPal ou renouveler ton plan depuis l'application.`,
      p3: `Si le paiement n'est pas effectué dans ce délai, ton accès sera mis en pause jusqu'au renouvellement. <b>Ta progression et ton solde de RV sont conservés</b>, tu ne perds rien.`,
      button: "Renouveler mon plan",
      closing: `Nous sommes avec toi, un jour à la fois 💛`,
    },
    pt: {
      subject: "⚠️ O pagamento de renovação do Reaviva tu Fe não pôde ser processado",
      hello: `Olá ${safeName(name, lang)},`,
      p1: `Tentamos renovar o seu plano do <b>Reaviva tu Fe</b>, mas <b>o pagamento não pôde ser processado</b> (geralmente acontece por fundos insuficientes ou um cartão vencido).`,
      p2: `Não se preocupe: você tem <b>48 horas de carência com acesso total</b>${fecha ? `, até <b>${fecha}</b>` : ""}, para atualizar o seu método de pagamento no PayPal ou renovar o seu plano a partir do aplicativo.`,
      p3: `Se o pagamento não for concluído nesse prazo, o seu acesso será pausado até você renovar. <b>O seu progresso e o seu saldo de RV são mantidos</b>, você não perde nada.`,
      button: "Renovar o meu plano",
      closing: `Estamos com você, um dia de cada vez 💛`,
    },
  }[lang];
  const html = emailShell(
    t.subject,
    `<p ${P}>${t.hello}</p>` +
    `<p ${P}>${t.p1}</p>` +
    `<p ${P}>${t.p2}</p>` +
    `<p ${P}>${t.p3}</p>` +
    buttonHtml(SITE_URL + "/", t.button) +
    `<p ${SMALL}>${t.closing}</p>`,
    lang
  );
  return { subject: t.subject, html };
}

function sendPaymentFailedEmail({ to, name, graceUntil, language }) {
  const { subject, html } = buildPaymentFailedEmail({ name, graceUntil, language });
  sendEmail({ to, subject, html }).catch(() => {});
}

/* Correo de celebración (cumpleaños / aniversario semestral).
 * Lo dispara el motor de celebrations.js. Fire-and-forget.
 * NOTA idioma: asunto/título/párrafos vienen de las 60 plantillas de
 * celebrations.js, que siguen en español (traducirlas todas queda
 * fuera de esta tanda); la plantilla base, el botón y el pie sí van
 * en el idioma del usuario. */
function buildCelebrationEmail({ asunto, titulo, parrafos, language }) {
  const lang = languageOrDefault(language);
  const body = (parrafos || []).map(p =>
    `<p style="font-size:1rem;line-height:1.65;color:#4a3728;margin:0 0 14px">${esc(p)}</p>`).join("");
  const button = pick({
    es: "Abrir Reaviva tu Fe 💛", en: "Open Reaviva tu Fe 💛",
    fr: "Ouvrir Reaviva tu Fe 💛", pt: "Abrir o Reaviva tu Fe 💛",
  }, lang);
  const closing = pick({
    es: "Con cariño, el equipo de Reaviva tu Fe. Un paso a la vez. 💛",
    en: "With love, the Reaviva tu Fe team. One step at a time. 💛",
    fr: "Avec affection, l'équipe de Reaviva tu Fe. Un pas à la fois. 💛",
    pt: "Com carinho, a equipe do Reaviva tu Fe. Um passo de cada vez. 💛",
  }, lang);
  const html = emailShell(
    esc(titulo),
    body + buttonHtml(SITE_URL + "/", button) +
    `<p style="font-size:.82rem;color:#7a6252;margin-top:18px">${closing}</p>`,
    lang);
  return { subject: asunto, html };
}

function sendCelebrationEmail({ to, nombre, asunto, titulo, parrafos, language }) {
  const { subject, html } = buildCelebrationEmail({ asunto, titulo, parrafos, language });
  sendEmail({ to, subject, html });
}

/* Correo diario de progreso (notificación diaria del programa).
 * Lo dispara generateDailyNotifications (api/daily-notifications.js).
 * A diferencia de los demás send* (fire-and-forget), ESTE devuelve la
 * promesa de sendEmail para que el generador pueda contar enviados
 * y fallidos. Contenido 100% secular, tono cálido.
 * NOTA idioma: el título de la tarea y el nombre del tema vienen del
 * contenido del programa (en español, como los audios); el resto del
 * correo va en el idioma del usuario. */
function buildDailyProgressEmail({ name, programDay, phase, part, taskTitle, completedCount, streak, pending, language }) {
  const lang = languageOrDefault(language);
  const safeTask = esc(taskTitle || "");
  const safePart = esc(part || "");
  const t = {
    es: {
      subject: pending ? `Tienes pendiente el día ${programDay} en Reaviva tu Fe 💛` : `Tu día ${programDay} en Reaviva tu Fe 💛`,
      title: pending ? `Tienes pendiente el día ${programDay} 💛` : `Tu día ${programDay} te espera 💛`,
      hello: `Hola ${safeName(name, lang)},`,
      dia: pending
        ? `Tienes pendiente el día <b>${programDay}</b> en Reaviva tu Fe.`
        : (phase === 2
          ? `Hoy es tu día <b>${programDay}</b> en Reaviva tu Fe (${safePart}).`
          : `Hoy es tu día <b>${programDay} de 30</b> en Reaviva tu Fe.`),
      progreso: `Llevas <b>${completedCount} día${completedCount === 1 ? "" : "s"} completado${completedCount === 1 ? "" : "s"}</b>` +
        (streak > 0 ? ` y una racha de <b>${streak} día${streak === 1 ? "" : "s"}</b> 🔥.` : "."),
      tarea: pending ? "La tarea pendiente" : "La tarea de hoy",
      button: `Continuar mi día ${programDay}`,
      closing: `Un día a la vez 💛`,
    },
    en: {
      subject: pending ? `Day ${programDay} is still pending in Reaviva tu Fe 💛` : `Your day ${programDay} in Reaviva tu Fe 💛`,
      title: pending ? `Day ${programDay} is still pending 💛` : `Your day ${programDay} is waiting for you 💛`,
      hello: `Hello ${safeName(name, lang)},`,
      dia: pending
        ? `Day <b>${programDay}</b> is still pending in Reaviva tu Fe.`
        : (phase === 2
          ? `Today is your day <b>${programDay}</b> in Reaviva tu Fe (${safePart}).`
          : `Today is your day <b>${programDay} of 30</b> in Reaviva tu Fe.`),
      progreso: `You have completed <b>${completedCount} day${completedCount === 1 ? "" : "s"}</b>` +
        (streak > 0 ? ` with a streak of <b>${streak} day${streak === 1 ? "" : "s"}</b> 🔥.` : "."),
      tarea: pending ? "The pending task" : "Today's task",
      button: `Continue my day ${programDay}`,
      closing: `One day at a time 💛`,
    },
    fr: {
      subject: pending ? `Le jour ${programDay} t'attend encore dans Reaviva tu Fe 💛` : `Ton jour ${programDay} dans Reaviva tu Fe 💛`,
      title: pending ? `Le jour ${programDay} t'attend encore 💛` : `Ton jour ${programDay} t'attend 💛`,
      hello: `Bonjour ${safeName(name, lang)},`,
      dia: pending
        ? `Le jour <b>${programDay}</b> t'attend encore dans Reaviva tu Fe.`
        : (phase === 2
          ? `Aujourd'hui, c'est ton jour <b>${programDay}</b> dans Reaviva tu Fe (${safePart}).`
          : `Aujourd'hui, c'est ton jour <b>${programDay} sur 30</b> dans Reaviva tu Fe.`),
      progreso: `Tu as terminé <b>${completedCount} jour${completedCount === 1 ? "" : "s"}</b>` +
        (streak > 0 ? ` avec une série de <b>${streak} jour${streak === 1 ? "" : "s"}</b> 🔥.` : "."),
      tarea: pending ? "La tâche en attente" : "La tâche du jour",
      button: `Continuer mon jour ${programDay}`,
      closing: `Un jour à la fois 💛`,
    },
    pt: {
      subject: pending ? `O dia ${programDay} está pendente no Reaviva tu Fe 💛` : `O seu dia ${programDay} no Reaviva tu Fe 💛`,
      title: pending ? `O dia ${programDay} está pendente 💛` : `O seu dia ${programDay} espera por você 💛`,
      hello: `Olá ${safeName(name, lang)},`,
      dia: pending
        ? `O dia <b>${programDay}</b> está pendente no Reaviva tu Fe.`
        : (phase === 2
          ? `Hoje é o seu dia <b>${programDay}</b> no Reaviva tu Fe (${safePart}).`
          : `Hoje é o seu dia <b>${programDay} de 30</b> no Reaviva tu Fe.`),
      progreso: `Você já completou <b>${completedCount} dia${completedCount === 1 ? "" : "s"}</b>` +
        (streak > 0 ? ` com uma sequência de <b>${streak} dia${streak === 1 ? "" : "s"}</b> 🔥.` : "."),
      tarea: pending ? "A tarefa pendente" : "A tarefa de hoje",
      button: `Continuar o meu dia ${programDay}`,
      closing: `Um dia de cada vez 💛`,
    },
  }[lang];
  const html = emailShell(
    t.title,
    `<p ${P}>${t.hello}</p>` +
    `<p ${P}>${t.dia}</p>` +
    `<p ${P}>${t.progreso}</p>` +
    (safeTask ? `<p ${P}>${t.tarea}: <b>“${safeTask}”</b>.</p>` : "") +
    buttonHtml(SITE_URL + "/", t.button) +
    `<p ${SMALL}>${t.closing}</p>`,
    lang
  );
  return { subject: t.subject, html };
}

async function sendDailyProgressEmail({ to, name, programDay, phase, part, taskTitle, completedCount, streak, pending, language }) {
  const { subject, html } = buildDailyProgressEmail({ name, programDay, phase, part, taskTitle, completedCount, streak, pending, language });
  return sendEmail({ to, subject, html });
}

/* Correo: aviso previo a la renovación automática del plan ANUAL.
 * Lo dispara generateDailyNotifications cuando plan_expires_at está a
 * 7 días o menos (una sola vez por vencimiento). Transaccional: no
 * lleva baja de marketing, pero sí cómo cancelar según el origen. */
function buildRenewalReminderEmail({ name, expiresAt, language }) {
  const lang = languageOrDefault(language);
  let fecha = "";
  if (expiresAt) {
    const d = new Date(String(expiresAt).replace(" ", "T") + "Z");
    if (!isNaN(d)) fecha = d.toLocaleDateString(localeFor(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "America/La_Paz" });
  }
  const t = {
    es: {
      subject: "Tu plan Anual de Reaviva tu Fe se renueva pronto 💛",
      hello: `Hola ${safeName(name, lang)},`,
      p1: `Te avisamos con tiempo: tu <b>plan Anual</b> de Reaviva tu Fe se <b>renueva automáticamente</b>${fecha ? ` el <b>${fecha}</b>` : " en los próximos días"}, con el mismo precio, salvo que lo canceles antes.`,
      p2: `Si quieres seguir, no tienes que hacer nada. Si prefieres cancelar, puedes hacerlo en cualquier momento desde donde lo compraste: <b>Google Play</b> (Pagos y suscripciones), <b>App Store</b> (Suscripciones) o <b>PayPal</b> (Pagos automáticos). Tu acceso sigue activo hasta el final del período ya pagado y tu progreso y tus RV se conservan.`,
      button: "Entrar a mi cuenta",
      closing: `Gracias por caminar este proceso con nosotros, un día a la vez 💛`,
    },
    en: {
      subject: "Your Reaviva tu Fe Annual plan renews soon 💛",
      hello: `Hello ${safeName(name, lang)},`,
      p1: `A heads-up in advance: your Reaviva tu Fe <b>Annual plan</b> <b>renews automatically</b>${fecha ? ` on <b>${fecha}</b>` : " in the next few days"}, at the same price, unless you cancel before then.`,
      p2: `If you'd like to continue, you don't need to do anything. If you prefer to cancel, you can do so at any time from where you bought it: <b>Google Play</b> (Payments and subscriptions), <b>App Store</b> (Subscriptions) or <b>PayPal</b> (Automatic payments). Your access stays active until the end of the period already paid, and your progress and RV are kept.`,
      button: "Go to my account",
      closing: `Thank you for walking this journey with us, one day at a time 💛`,
    },
    fr: {
      subject: "Ton plan Annuel Reaviva tu Fe se renouvelle bientôt 💛",
      hello: `Bonjour ${safeName(name, lang)},`,
      p1: `Nous te prévenons à l'avance : ton <b>plan Annuel</b> de Reaviva tu Fe se <b>renouvelle automatiquement</b>${fecha ? ` le <b>${fecha}</b>` : " dans les prochains jours"}, au même prix, sauf si tu l'annules avant.`,
      p2: `Si tu veux continuer, tu n'as rien à faire. Si tu préfères annuler, tu peux le faire à tout moment depuis l'endroit où tu l'as acheté : <b>Google Play</b> (Paiements et abonnements), <b>App Store</b> (Abonnements) ou <b>PayPal</b> (Paiements automatiques). Ton accès reste actif jusqu'à la fin de la période déjà payée, et ta progression et tes RV sont conservés.`,
      button: "Accéder à mon compte",
      closing: `Merci de cheminer avec nous, un jour à la fois 💛`,
    },
    pt: {
      subject: "O seu plano Anual do Reaviva tu Fe renova em breve 💛",
      hello: `Olá ${safeName(name, lang)},`,
      p1: `Avisamos com antecedência: o seu <b>plano Anual</b> do Reaviva tu Fe <b>renova automaticamente</b>${fecha ? ` em <b>${fecha}</b>` : " nos próximos dias"}, pelo mesmo preço, a menos que você cancele antes.`,
      p2: `Se quiser continuar, não precisa fazer nada. Se preferir cancelar, pode fazê-lo a qualquer momento no lugar onde comprou: <b>Google Play</b> (Pagamentos e assinaturas), <b>App Store</b> (Assinaturas) ou <b>PayPal</b> (Pagamentos automáticos). O seu acesso continua ativo até o fim do período já pago e o seu progresso e os seus RV são mantidos.`,
      button: "Entrar na minha conta",
      closing: `Obrigado por caminhar neste processo conosco, um dia de cada vez 💛`,
    },
  }[lang];
  const html = emailShell(
    t.subject,
    `<p ${P}>${t.hello}</p>` +
    `<p ${P}>${t.p1}</p>` +
    `<p ${P}>${t.p2}</p>` +
    buttonHtml(SITE_URL + "/", t.button) +
    `<p ${SMALL}>${t.closing}</p>`,
    lang
  );
  return { subject: t.subject, html };
}

async function sendRenewalReminderEmail({ to, name, expiresAt, language }) {
  const { subject, html } = buildRenewalReminderEmail({ name, expiresAt, language });
  return sendEmail({ to, subject, html });
}

/* Correo: código temporal de recuperación de contraseña (10 segundos).
 * Lo dispara POST /api/auth/forgot-password. Fire-and-forget. */
function buildPasswordResetCodeEmail({ name, code, language }) {
  const lang = languageOrDefault(language);
  const t = {
    es: {
      subject: "🔑 Tu código temporal Reaviva tu Fe (10 segundos)",
      title: "🔑 Tu código temporal",
      hello: `Hola ${esc(String(name || "").replace(/[<>&"]/g, ""))},`,
      p1: "Tu código para entrar es:",
      expires: "<b>⏳ Vence en 10 segundos.</b> Úsalo rápido.",
      ignore: "Si no fuiste tú, ignora este correo y cambia tu contraseña.",
    },
    en: {
      subject: "🔑 Your temporary Reaviva tu Fe code (10 seconds)",
      title: "🔑 Your temporary code",
      hello: `Hello ${esc(String(name || "").replace(/[<>&"]/g, ""))},`,
      p1: "Your sign-in code is:",
      expires: "<b>⏳ It expires in 10 seconds.</b> Use it quickly.",
      ignore: "If this wasn't you, ignore this email and change your password.",
    },
    fr: {
      subject: "🔑 Ton code temporaire Reaviva tu Fe (10 secondes)",
      title: "🔑 Ton code temporaire",
      hello: `Bonjour ${esc(String(name || "").replace(/[<>&"]/g, ""))},`,
      p1: "Ton code de connexion est :",
      expires: "<b>⏳ Il expire dans 10 secondes.</b> Utilise-le vite.",
      ignore: "Si ce n'était pas toi, ignore cet e-mail et change ton mot de passe.",
    },
    pt: {
      subject: "🔑 O seu código temporário do Reaviva tu Fe (10 segundos)",
      title: "🔑 O seu código temporário",
      hello: `Olá ${esc(String(name || "").replace(/[<>&"]/g, ""))},`,
      p1: "O seu código para entrar é:",
      expires: "<b>⏳ Expira em 10 segundos.</b> Use-o rapidamente.",
      ignore: "Se não foi você, ignore este e-mail e mude a sua senha.",
    },
  }[lang];
  const html =
    `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;">` +
    `<h2>${t.title}</h2>` +
    `<p>${t.hello}</p>` +
    `<p>${t.p1}</p>` +
    `<div style="font-size:2.5rem;font-weight:800;letter-spacing:8px;text-align:center;` +
    `background:#faf6f1;border-radius:12px;padding:20px;margin:16px 0;">${esc(code)}</div>` +
    `<p>${t.expires}</p>` +
    `<p style="color:#a33;">${t.ignore}</p></div>`;
  return { subject: t.subject, html };
}

function sendPasswordResetCodeEmail({ to, name, code, language }) {
  const { subject, html } = buildPasswordResetCodeEmail({ name, code, language });
  sendEmail({ to, subject, html }).catch(() => {});
}

/* Correo 3: alerta de nuevo inicio de sesión.
 * Se envía SOLO si la IP es distinta a la del último login registrado
 * (para no spamear al usuario que entra todos los días desde su casa).
 * Fire-and-forget: nunca bloquea el login. */
function buildLoginAlertEmail({ name, ip, country, city, device, language }) {
  const lang = languageOrDefault(language);
  const safeIp = String(ip || "").replace(/[<>&"]/g, "") ||
    pick({ es: "desconocida", en: "unknown", fr: "inconnue", pt: "desconhecido" }, lang);
  const safeLoc = [city, country].filter(Boolean).join(", ") ||
    pick({ es: "Ubicación desconocida", en: "Unknown location", fr: "Lieu inconnu", pt: "Localização desconhecida" }, lang);
  const safeDevice = String(device || "").replace(/[<>&"]/g, "") ||
    pick({ es: "desconocido", en: "unknown", fr: "inconnu", pt: "desconhecido" }, lang);
  const fecha = new Date().toLocaleString(localeFor(lang), {
    day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
  const t = {
    es: {
      subject: "🔐 Nuevo inicio de sesión en tu cuenta Reaviva tu Fe",
      title: "🔐 Nuevo inicio de sesión en tu cuenta",
      hello: `Hola ${safeName(name, lang)},`,
      intro: `Detectamos un inicio de sesión en tu cuenta de <b>Reaviva tu Fe</b> desde un lugar o dispositivo diferente al habitual:`,
      fecha: "Fecha", ubicacion: "Ubicación", ip: "Dirección IP", dispositivo: "Dispositivo",
      wasYou: `<b>¿Fuiste tú?</b> Si reconoces este acceso, no necesitas hacer nada.`,
      wasntYou: `<b>¿No fuiste tú?</b> Cambia tu contraseña inmediatamente desde tu perfil y avísanos.`,
    },
    en: {
      subject: "🔐 New sign-in to your Reaviva tu Fe account",
      title: "🔐 New sign-in to your account",
      hello: `Hello ${safeName(name, lang)},`,
      intro: `We detected a sign-in to your <b>Reaviva tu Fe</b> account from a different place or device than usual:`,
      fecha: "Date", ubicacion: "Location", ip: "IP address", dispositivo: "Device",
      wasYou: `<b>Was this you?</b> If you recognize this sign-in, you don't need to do anything.`,
      wasntYou: `<b>Wasn't this you?</b> Change your password right away from your profile and let us know.`,
    },
    fr: {
      subject: "🔐 Nouvelle connexion à ton compte Reaviva tu Fe",
      title: "🔐 Nouvelle connexion à ton compte",
      hello: `Bonjour ${safeName(name, lang)},`,
      intro: `Nous avons détecté une connexion à ton compte <b>Reaviva tu Fe</b> depuis un lieu ou un appareil différent de d'habitude :`,
      fecha: "Date", ubicacion: "Lieu", ip: "Adresse IP", dispositivo: "Appareil",
      wasYou: `<b>C'était toi ?</b> Si tu reconnais cette connexion, tu n'as rien à faire.`,
      wasntYou: `<b>Ce n'était pas toi ?</b> Change ton mot de passe immédiatement depuis ton profil et préviens-nous.`,
    },
    pt: {
      subject: "🔐 Novo início de sessão na sua conta do Reaviva tu Fe",
      title: "🔐 Novo início de sessão na sua conta",
      hello: `Olá ${safeName(name, lang)},`,
      intro: `Detectamos um início de sessão na sua conta do <b>Reaviva tu Fe</b> a partir de um lugar ou dispositivo diferente do habitual:`,
      fecha: "Data", ubicacion: "Localização", ip: "Endereço IP", dispositivo: "Dispositivo",
      wasYou: `<b>Foi você?</b> Se reconhecer este acesso, não precisa fazer nada.`,
      wasntYou: `<b>Não foi você?</b> Mude a sua senha imediatamente a partir do seu perfil e avise-nos.`,
    },
  }[lang];
  const html = emailShell(
    t.title,
    `<p ${P}>${t.hello}</p>` +
    `<p ${P}>${t.intro}</p>` +
    `<div style="background:#faf6f1;border-radius:12px;padding:16px 20px;margin:16px 0;line-height:2;">` +
    `<div>📅 <b>${t.fecha}:</b> ${fecha}</div>` +
    `<div>📍 <b>${t.ubicacion}:</b> ${safeLoc.replace(/[<>&"]/g, "")}</div>` +
    `<div>🌐 <b>${t.ip}:</b> ${safeIp}</div>` +
    `<div>📱 <b>${t.dispositivo}:</b> ${safeDevice}</div>` +
    `</div>` +
    `<p ${P}>${t.wasYou}</p>` +
    `<p style="color:#a33;line-height:1.6;">${t.wasntYou}</p>`,
    lang
  );
  return { subject: t.subject, html };
}

function sendLoginAlertEmail({ to, name, ip, country, city, device, language }) {
  const { subject, html } = buildLoginAlertEmail({ name, ip, country, city, device, language });
  sendEmail({ to, subject, html }).catch(() => {});
}

module.exports = {
  isEmailConfigured,
  verificationUrl,
  unsubscribeToken,
  verifyUnsubscribeToken,
  unsubscribeUrl,
  emailShell,
  sendEmail,
  buildVerificationEmail,
  sendVerificationEmail,
  buildWelcomeEmail,
  sendWelcomeEmail,
  buildPlanChangedEmail,
  sendPlanChangedEmail,
  buildPaymentFailedEmail,
  sendPaymentFailedEmail,
  buildCelebrationEmail,
  sendCelebrationEmail,
  buildDailyProgressEmail,
  sendDailyProgressEmail,
  buildRenewalReminderEmail,
  sendRenewalReminderEmail,
  buildPasswordResetCodeEmail,
  sendPasswordResetCodeEmail,
  buildLoginAlertEmail,
  sendLoginAlertEmail,
  SITE_URL,
};
