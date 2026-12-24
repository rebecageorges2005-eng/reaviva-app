/* Reaviva — mensajes de regreso tras cancelar (pedido de Georges, 23 dic 2026).
 *
 * Cada 48 horas, durante 90 días desde la cancelación, quien canceló
 * recibe un correo cálido: una palabra, un consejo breve y la
 * invitación a volver a la app. Sin presión ni culpa.
 *
 * Reglas duras:
 *   - Respeta la baja de correos (email_unsubscribed_at detiene todo).
 *   - Se detiene si la persona vuelve a suscribirse/reactiva su plan.
 *   - Nunca a cuentas eliminadas ni baneadas.
 *   - Cada envío queda en winback_email_log (panel admin: a quién,
 *     cuándo y cuántos van).
 *   - Primer mensaje a las 48h de cancelar; luego cada ≥48h.
 *
 * Disparo: lo llama generateDailyNotifications (el cron externo diario
 * de las 8am que ya existe), así que en la práctica sale cada 48-72h.
 * También hay POST /api/admin/winback/run para dispararlo a mano.
 * El remitente es inyectable para pruebas (nunca correos reales en test).
 */
"use strict";

const db = require("./db");
const { sendEmail, unsubscribeUrl, SITE_URL } = require("./email");
const { languageOrDefault } = require("./language");

/* Banco de mensajes rotando (palabra + consejo). Cálidos, sin culpa. */
const MESSAGES = [
  { subject: "Tu paz sigue aquí cuando quieras volver 💛", palabra: "Constancia",
    consejo: "Sanar no es una línea recta: hay días de avance y días de pausa, y ambos cuentan. Lo importante no es la velocidad, es no soltar tu propio proceso." },
  { subject: "Un paso pequeño hoy vale más que ninguno 🌿", palabra: "Paciencia",
    consejo: "No necesitas resolverlo todo hoy. Un ejercicio, una página de diario, diez minutos para ti: eso ya es cuidarte." },
  { subject: "Lo que aprendiste de ti no se borra ✨", palabra: "Memoria",
    consejo: "Cada día que completaste te enseñó algo de ti que ya nadie te quita. Cuando quieras, tu progreso sigue guardado esperándote." },
  { subject: "Respira: tu proceso no tiene prisa 🌅", palabra: "Calma",
    consejo: "La prisa por «estar bien» a veces duele más que el duelo. Date el tiempo que tu corazón necesita, sin compararte con nadie." },
  { subject: "Poner límites también es amor propio 🛡️", palabra: "Límites",
    consejo: "Decir «hasta aquí» no te hace mala persona: te hace una persona que se cuida. Tus límites protegen tu paz." },
  { subject: "Tu diario te extraña (y te ayuda) ✍️", palabra: "Escritura",
    consejo: "Escribir lo que sientes ordena lo que la mente enreda. Cinco líneas honestas hoy pueden aliviar más de lo que imaginas." },
  { subject: "No caminas este proceso en soledad 💬", palabra: "Comunidad",
    consejo: "Hay personas viviendo algo parecido a lo tuyo, apoyándose cada día. A veces leer a otro es justo lo que necesitamos para seguir." },
  { subject: "Tu valor no depende de quien se fue 💎", palabra: "Dignidad",
    consejo: "Que alguien no supo quedarse no define tu valor. Tu dignidad sigue intacta, y tu nuevo comienzo también." },
  { subject: "Hoy puede ser un buen día para retomar ☀️", palabra: "Comienzo",
    consejo: "Retomar no significa empezar de cero: significa continuar desde lo que ya avanzaste. Tu día siguiente te espera tal como lo dejaste." },
  { subject: "Cuida tu sueño, cuida tu corazón 🌙", palabra: "Descanso",
    consejo: "Dormir bien es parte de sanar. Esta noche, deja el teléfono lejos un rato antes de dormir y regálate descanso de verdad." },
  { subject: "Perdonar es soltar, no volver 🕊️", palabra: "Perdón",
    consejo: "Perdonar no es justificar lo que pasó ni abrir la puerta otra vez: es soltar el peso para caminar más ligero/a." },
  { subject: "Tu paz es tu mejor proyecto 💛", palabra: "Paz",
    consejo: "Invertir en tu paz nunca es gasto perdido: es la base de todo lo bueno que viene. Aquí seguimos, un día a la vez." },
];

/* Traducciones del banco (mismo orden e índice que MESSAGES: el
 * message_index del log sigue significando lo mismo en todo idioma).
 * El asunto guardado en winback_email_log es el realmente enviado. */
const MESSAGES_I18N = {
  es: MESSAGES,
  en: [
    { subject: "Your peace is still here whenever you want to come back 💛", palabra: "Consistency",
      consejo: "Healing is not a straight line: there are days of progress and days of pause, and both count. What matters is not the speed, it's not letting go of your own process." },
    { subject: "One small step today is worth more than none 🌿", palabra: "Patience",
      consejo: "You don't need to solve everything today. One exercise, one journal page, ten minutes for yourself: that is already taking care of you." },
    { subject: "What you learned about yourself doesn't get erased ✨", palabra: "Memory",
      consejo: "Every day you completed taught you something about yourself that no one can take away. Whenever you want, your progress is still saved, waiting for you." },
    { subject: "Breathe: your process is in no hurry 🌅", palabra: "Calm",
      consejo: "The hurry to 'be okay' sometimes hurts more than the grief itself. Give yourself the time your heart needs, without comparing yourself to anyone." },
    { subject: "Setting boundaries is also self-love 🛡️", palabra: "Boundaries",
      consejo: "Saying 'this far' doesn't make you a bad person: it makes you a person who takes care of themselves. Your boundaries protect your peace." },
    { subject: "Your journal misses you (and it helps you) ✍️", palabra: "Writing",
      consejo: "Writing what you feel puts in order what the mind tangles up. Five honest lines today can bring more relief than you imagine." },
    { subject: "You don't walk this process alone 💬", palabra: "Community",
      consejo: "There are people going through something similar to yours, supporting each other every day. Sometimes reading someone else is exactly what we need to keep going." },
    { subject: "Your worth doesn't depend on who left 💎", palabra: "Dignity",
      consejo: "That someone didn't know how to stay doesn't define your worth. Your dignity is still intact, and so is your new beginning." },
    { subject: "Today can be a good day to pick it back up ☀️", palabra: "Beginning",
      consejo: "Picking it back up doesn't mean starting from zero: it means continuing from what you already advanced. Your next day is waiting for you just as you left it." },
    { subject: "Take care of your sleep, take care of your heart 🌙", palabra: "Rest",
      consejo: "Sleeping well is part of healing. Tonight, leave your phone far away for a while before bed and give yourself real rest." },
    { subject: "Forgiving is letting go, not going back 🕊️", palabra: "Forgiveness",
      consejo: "Forgiving is not justifying what happened or opening the door again: it is letting go of the weight so you can walk lighter." },
    { subject: "Your peace is your best project 💛", palabra: "Peace",
      consejo: "Investing in your peace is never wasted: it is the foundation of everything good to come. We're still here, one day at a time." },
  ],
  fr: [
    { subject: "Ta paix est toujours là quand tu voudras revenir 💛", palabra: "Constance",
      consejo: "Guérir n'est pas une ligne droite : il y a des jours d'avancée et des jours de pause, et les deux comptent. L'important n'est pas la vitesse, c'est de ne pas lâcher ton propre chemin." },
    { subject: "Un petit pas aujourd'hui vaut mieux qu'aucun 🌿", palabra: "Patience",
      consejo: "Tu n'as pas besoin de tout résoudre aujourd'hui. Un exercice, une page de journal, dix minutes pour toi : c'est déjà prendre soin de toi." },
    { subject: "Ce que tu as appris sur toi ne s'efface pas ✨", palabra: "Mémoire",
      consejo: "Chaque jour que tu as terminé t'a appris quelque chose sur toi que personne ne peut te retirer. Quand tu voudras, ta progression est toujours gardée, elle t'attend." },
    { subject: "Respire : ton chemin n'est pas pressé 🌅", palabra: "Calme",
      consejo: "La hâte d'« aller bien » fait parfois plus mal que le deuil lui-même. Donne-toi le temps dont ton cœur a besoin, sans te comparer à personne." },
    { subject: "Poser des limites, c'est aussi de l'amour de soi 🛡️", palabra: "Limites",
      consejo: "Dire « jusqu'ici » ne fait pas de toi une mauvaise personne : cela fait de toi une personne qui prend soin d'elle. Tes limites protègent ta paix." },
    { subject: "Ton journal te regrette (et il t'aide) ✍️", palabra: "Écriture",
      consejo: "Écrire ce que tu ressens met de l'ordre dans ce que l'esprit embrouille. Cinq lignes honnêtes aujourd'hui peuvent soulager plus que tu ne l'imagines." },
    { subject: "Tu ne marches pas seul(e) dans ce chemin 💬", palabra: "Communauté",
      consejo: "Il y a des personnes qui vivent quelque chose de semblable à toi et qui se soutiennent chaque jour. Parfois, lire quelqu'un d'autre est exactement ce qu'il nous faut pour continuer." },
    { subject: "Ta valeur ne dépend pas de qui est parti 💎", palabra: "Dignité",
      consejo: "Que quelqu'un n'ait pas su rester ne définit pas ta valeur. Ta dignité est toujours intacte, et ton nouveau départ aussi." },
    { subject: "Aujourd'hui peut être un bon jour pour reprendre ☀️", palabra: "Commencement",
      consejo: "Reprendre ne veut pas dire repartir de zéro : cela veut dire continuer depuis ce que tu as déjà avancé. Ton jour suivant t'attend tel que tu l'as laissé." },
    { subject: "Prends soin de ton sommeil, prends soin de ton cœur 🌙", palabra: "Repos",
      consejo: "Bien dormir fait partie de la guérison. Ce soir, laisse ton téléphone loin un moment avant de dormir et offre-toi un vrai repos." },
    { subject: "Pardonner, c'est lâcher, pas revenir 🕊️", palabra: "Pardon",
      consejo: "Pardonner, ce n'est pas justifier ce qui s'est passé ni rouvrir la porte : c'est lâcher le poids pour marcher plus léger(ère)." },
    { subject: "Ta paix est ton meilleur projet 💛", palabra: "Paix",
      consejo: "Investir dans ta paix n'est jamais une dépense perdue : c'est la base de tout ce qui vient de bon. Nous sommes toujours là, un jour à la fois." },
  ],
  pt: [
    { subject: "A sua paz continua aqui quando quiser voltar 💛", palabra: "Constância",
      consejo: "Curar não é uma linha reta: há dias de avanço e dias de pausa, e ambos contam. O importante não é a velocidade, é não soltar o seu próprio processo." },
    { subject: "Um passo pequeno hoje vale mais do que nenhum 🌿", palabra: "Paciência",
      consejo: "Você não precisa resolver tudo hoje. Um exercício, uma página de diário, dez minutos para você: isso já é cuidar de si." },
    { subject: "O que você aprendeu sobre si não se apaga ✨", palabra: "Memória",
      consejo: "Cada dia que você completou lhe ensinou algo sobre si que ninguém lhe tira. Quando quiser, o seu progresso continua guardado esperando por você." },
    { subject: "Respire: o seu processo não tem pressa 🌅", palabra: "Calma",
      consejo: "A pressa de «estar bem» às vezes dói mais do que o luto. Dê a si o tempo de que o seu coração precisa, sem se comparar com ninguém." },
    { subject: "Colocar limites também é amor-próprio 🛡️", palabra: "Limites",
      consejo: "Dizer «até aqui» não faz de você uma má pessoa: faz de você uma pessoa que se cuida. Os seus limites protegem a sua paz." },
    { subject: "O seu diário sente a sua falta (e ajuda você) ✍️", palabra: "Escrita",
      consejo: "Escrever o que você sente organiza o que a mente embaralha. Cinco linhas honestas hoje podem aliviar mais do que você imagina." },
    { subject: "Você não caminha neste processo em solidão 💬", palabra: "Comunidade",
      consejo: "Há pessoas vivendo algo parecido com o seu, apoiando-se a cada dia. Às vezes, ler outra pessoa é exatamente o que precisamos para continuar." },
    { subject: "O seu valor não depende de quem foi embora 💎", palabra: "Dignidade",
      consejo: "Que alguém não soube ficar não define o seu valor. A sua dignidade continua intacta, e o seu novo começo também." },
    { subject: "Hoje pode ser um bom dia para retomar ☀️", palabra: "Começo",
      consejo: "Retomar não significa começar do zero: significa continuar a partir do que você já avançou. O seu dia seguinte espera por você tal como você o deixou." },
    { subject: "Cuide do seu sono, cuide do seu coração 🌙", palabra: "Descanso",
      consejo: "Dormir bem faz parte de curar. Esta noite, deixe o telefone longe por um tempo antes de dormir e dê a si um descanso de verdade." },
    { subject: "Perdoar é soltar, não voltar 🕊️", palabra: "Perdão",
      consejo: "Perdoar não é justificar o que aconteceu nem abrir a porta outra vez: é soltar o peso para caminhar mais leve." },
    { subject: "A sua paz é o seu melhor projeto 💛", palabra: "Paz",
      consejo: "Investir na sua paz nunca é gasto perdido: é a base de tudo de bom que vem. Continuamos aqui, um dia de cada vez." },
  ],
};

function esc(s) {
  return String(s || "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
}

function winbackHtml({ name, msg, unsubUrl, language }) {
  const lang = languageOrDefault(language);
  const fallback = { es: "amigo/a", en: "friend", fr: "ami(e)", pt: "amigo(a)" }[lang];
  const first = esc(String(name || fallback).split(" ")[0]);
  const t = {
    es: {
      tagline: "30 días para soltar el dolor y recuperar tu paz",
      hello: `Hola ${first} 💛`,
      palabra: `La palabra de hoy para ti es <b>${esc(msg.palabra)}</b>.`,
      puerta: "Tu cuenta y tu progreso siguen guardados. Cuando quieras retomar tu proceso, la puerta está abierta, sin prisa y sin compromiso.",
      button: "Volver a Reaviva tu Fe",
      closing: "Un día a la vez 💛",
      footer: "Recibes este correo porque tuviste un plan en Reaviva tu Fe. ",
      unsub: "No quiero recibir más correos",
    },
    en: {
      tagline: "30 days to let go of the pain and recover your peace",
      hello: `Hello ${first} 💛`,
      palabra: `Today's word for you is <b>${esc(msg.palabra)}</b>.`,
      puerta: "Your account and your progress are still saved. Whenever you want to pick your process back up, the door is open, with no hurry and no commitment.",
      button: "Back to Reaviva tu Fe",
      closing: "One day at a time 💛",
      footer: "You're receiving this email because you had a plan on Reaviva tu Fe. ",
      unsub: "I don't want to receive more emails",
    },
    fr: {
      tagline: "30 jours pour lâcher la douleur et retrouver ta paix",
      hello: `Bonjour ${first} 💛`,
      palabra: `Le mot du jour pour toi est <b>${esc(msg.palabra)}</b>.`,
      puerta: "Ton compte et ta progression sont toujours gardés. Quand tu voudras reprendre ton chemin, la porte est ouverte, sans hâte et sans engagement.",
      button: "Revenir à Reaviva tu Fe",
      closing: "Un jour à la fois 💛",
      footer: "Tu reçois cet e-mail parce que tu as eu un plan sur Reaviva tu Fe. ",
      unsub: "Je ne veux plus recevoir d'e-mails",
    },
    pt: {
      tagline: "30 dias para soltar a dor e recuperar a sua paz",
      hello: `Olá ${first} 💛`,
      palabra: `A palavra de hoje para você é <b>${esc(msg.palabra)}</b>.`,
      puerta: "A sua conta e o seu progresso continuam guardados. Quando quiser retomar o seu processo, a porta está aberta, sem pressa e sem compromisso.",
      button: "Voltar ao Reaviva tu Fe",
      closing: "Um dia de cada vez 💛",
      footer: "Você recebe este e-mail porque teve um plano no Reaviva tu Fe. ",
      unsub: "Não quero receber mais e-mails",
    },
  }[lang];
  return (
    `<!DOCTYPE html><html lang="${lang}"><head><meta charset="UTF-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1.0"></head>` +
    `<body style="margin:0;padding:0;background:#faf6f1;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;">` +
    `<div style="max-width:560px;margin:0 auto;padding:32px 20px;">` +
    `<div style="text-align:center;margin-bottom:24px;">` +
    `<div style="font-size:1.6rem;font-weight:800;color:#4a3728;">Reaviva tu Fe<span style="color:#c4704f;">.</span></div>` +
    `<div style="font-size:.8rem;color:#7a6252;">${t.tagline}</div></div>` +
    `<div style="background:#ffffff;border-radius:20px;padding:32px 28px;box-shadow:0 4px 20px rgba(74,55,40,.08);">` +
    `<h1 style="color:#4a3728;font-size:1.35rem;margin:0 0 16px;">${t.hello}</h1>` +
    `<p style="color:#4a3728;line-height:1.65;">${t.palabra}</p>` +
    `<p style="color:#4a3728;line-height:1.65;">${esc(msg.consejo)}</p>` +
    `<p style="color:#4a3728;line-height:1.65;">${t.puerta}</p>` +
    `<div style="text-align:center;margin:26px 0;"><a href="${SITE_URL}/" style="display:inline-block;background:#c4704f;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 34px;border-radius:12px;font-size:1rem;">${t.button}</a></div>` +
    `<p style="font-size:.85rem;color:#7a6252;">${t.closing}</p></div>` +
    `<p style="text-align:center;font-size:.75rem;color:#7a6252;margin-top:20px;">` +
    t.footer +
    `<a href="${unsubUrl}" style="color:#7a6252;text-decoration:underline;">${t.unsub}</a></p>` +
    `</div></body></html>`
  );
}

/* Envía los mensajes de regreso que tocan ahora.
 * opts: { dryRun, sender, now } — sender inyectable en pruebas.
 * Devuelve { candidates, sent, skipped, stopped, failures }. */
async function sendWinbackEmails(opts = {}) {
  const sender = opts.sender || sendEmail;
  const summary = { candidates: 0, sent: 0, skipped: 0, stopped: 0, failures: [] };
  const rows = await db.all(
    `SELECT c.id AS cancellation_id, c.user_id, c.email, c.name, c.created_at,
            c.winback_until, u.subscribed, u.deleted_at, u.banned,
            u.email_unsubscribed_at, u.language,
            (SELECT COUNT(*) FROM winback_email_log w WHERE w.cancellation_id = c.id AND w.status = 'sent') AS sent_count,
            (SELECT MAX(w.sent_at) FROM winback_email_log w WHERE w.cancellation_id = c.id AND w.status = 'sent') AS last_sent_at
     FROM subscription_cancellations c
     JOIN users u ON u.id = c.user_id
     WHERE c.status IN ('cancelled', 'pending_store')
       AND c.winback_stopped_at IS NULL
       AND c.winback_until IS NOT NULL
       AND c.winback_until > datetime('now')
     ORDER BY c.id ASC`);
  summary.candidates = rows.length;
  for (const r of rows) {
    try {
      // Paradas definitivas: volvió a suscribirse, cuenta eliminada,
      // baneada o se dio de baja de correos.
      let stopReason = null;
      if (r.deleted_at) stopReason = "cuenta_eliminada";
      else if (r.banned === 1) stopReason = "baneado";
      else if (r.email_unsubscribed_at) stopReason = "baja_correos";
      else if (r.subscribed === 1) {
        // pending_store aún suscrito = todavía no canceló en la tienda:
        // no enviar aún, pero tampoco cerrar (puede cancelar después).
        const c = await db.get("SELECT status FROM subscription_cancellations WHERE id = ?", r.cancellation_id);
        if (c && c.status === "pending_store") { summary.skipped++; continue; }
        stopReason = "volvio_a_suscribirse";
      }
      if (stopReason) {
        if (!opts.dryRun) {
          await db.run(
            "UPDATE subscription_cancellations SET winback_stopped_at = datetime('now'), winback_stop_reason = ? WHERE id = ?",
            stopReason, r.cancellation_id);
        }
        summary.stopped++;
        continue;
      }
      // Cadencia 48h: desde la cancelación o desde el último envío.
      const base = r.last_sent_at || r.created_at;
      const baseMs = new Date(String(base).replace(" ", "T") + "Z").getTime();
      if (isNaN(baseMs) || Date.now() - baseMs < 48 * 60 * 60 * 1000) {
        summary.skipped++;
        continue;
      }
      const idx = Number(r.sent_count || 0) % MESSAGES.length;
      const lang = languageOrDefault(r.language);
      const msg = (MESSAGES_I18N[lang] || MESSAGES)[idx];
      if (opts.dryRun) { summary.sent++; continue; }
      const unsub = unsubscribeUrl(r.user_id, r.email);
      const sent = await sender({
        to: r.email,
        subject: msg.subject,
        html: winbackHtml({ name: r.name, msg, unsubUrl: unsub, language: lang }),
        headers: {
          "List-Unsubscribe": `<${unsub}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
      await db.run(
        `INSERT INTO winback_email_log (cancellation_id, user_id, email, message_index, subject, status)
         VALUES (?, ?, ?, ?, ?, ?)`,
        r.cancellation_id, r.user_id, r.email, idx, msg.subject,
        sent && sent.sent ? "sent" : "failed");
      if (sent && sent.sent) summary.sent++;
      else summary.failures.push({ userId: r.user_id, reason: "email:" + (sent ? sent.reason : "desconocido") });
    } catch (e) {
      summary.failures.push({ userId: r.user_id, reason: e.message });
    }
  }
  return summary;
}

module.exports = { MESSAGES, MESSAGES_I18N, winbackHtml, sendWinbackEmails };
