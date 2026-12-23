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

function esc(s) {
  return String(s || "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
}

function winbackHtml({ name, msg, unsubUrl }) {
  const first = esc(String(name || "amigo/a").split(" ")[0]);
  return (
    `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1.0"></head>` +
    `<body style="margin:0;padding:0;background:#faf6f1;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;">` +
    `<div style="max-width:560px;margin:0 auto;padding:32px 20px;">` +
    `<div style="text-align:center;margin-bottom:24px;">` +
    `<div style="font-size:1.6rem;font-weight:800;color:#4a3728;">Reaviva tu Fe<span style="color:#c4704f;">.</span></div>` +
    `<div style="font-size:.8rem;color:#7a6252;">30 días para soltar el dolor y recuperar tu paz</div></div>` +
    `<div style="background:#ffffff;border-radius:20px;padding:32px 28px;box-shadow:0 4px 20px rgba(74,55,40,.08);">` +
    `<h1 style="color:#4a3728;font-size:1.35rem;margin:0 0 16px;">Hola ${first} 💛</h1>` +
    `<p style="color:#4a3728;line-height:1.65;">La palabra de hoy para ti es <b>${esc(msg.palabra)}</b>.</p>` +
    `<p style="color:#4a3728;line-height:1.65;">${esc(msg.consejo)}</p>` +
    `<p style="color:#4a3728;line-height:1.65;">Tu cuenta y tu progreso siguen guardados. Cuando quieras retomar tu proceso, la puerta está abierta, sin prisa y sin compromiso.</p>` +
    `<div style="text-align:center;margin:26px 0;"><a href="${SITE_URL}/" style="display:inline-block;background:#c4704f;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 34px;border-radius:12px;font-size:1rem;">Volver a Reaviva tu Fe</a></div>` +
    `<p style="font-size:.85rem;color:#7a6252;">Un día a la vez 💛</p></div>` +
    `<p style="text-align:center;font-size:.75rem;color:#7a6252;margin-top:20px;">` +
    `Recibes este correo porque tuviste un plan en Reaviva tu Fe. ` +
    `<a href="${unsubUrl}" style="color:#7a6252;text-decoration:underline;">No quiero recibir más correos</a></p>` +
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
            u.email_unsubscribed_at,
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
      const msg = MESSAGES[idx];
      if (opts.dryRun) { summary.sent++; continue; }
      const unsub = unsubscribeUrl(r.user_id, r.email);
      const sent = await sender({
        to: r.email,
        subject: msg.subject,
        html: winbackHtml({ name: r.name, msg, unsubUrl: unsub }),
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

module.exports = { MESSAGES, winbackHtml, sendWinbackEmails };
