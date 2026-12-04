/* Reaviva — recordatorios al admin de los mensajes preescritos.
 *
 * Georges (30 nov 2026): 3 días antes de cada fecha importante, avisar
 * al admin (correo a cashkissy@gmail.com + aviso en el panel) de que el
 * mensaje preescrito está listo para validar/editar/enviar.
 *
 * - upcomingTemplates(db, daysAhead, refDate): ocasiones en los próximos
 *   N días (por defecto 3), para el aviso EN VIVO del panel
 *   (GET /api/admin/message-templates/upcoming).
 * - sendAdminReminders(): manda el correo al admin por cada ocasión
 *   próxima que aún no se le avisó (dedupe en la tabla settings:
 *   bulk_reminder_sent:<occasion_key>:<YYYY-MM-DD>). NO crea cron:
 *   lo llama el agente principal / un cron externo.
 *
 * Fechas: calendario de America/La_Paz (UTC-4 fijo, sin horario de
 * verano). Las fechas móviles (Día de la Madre, etc.) se calculan con
 * day_rule: 'second-sunday-may', 'third-sunday-june',
 * 'third-saturday-september', 'third-sunday-october'.
 */
"use strict";

const db = require("./db");
const { sendEmail } = require("./email");

const ADMIN_NOTIFY_EMAIL = process.env.ADMIN_NOTIFY_EMAIL || "cashkissy@gmail.com";
const REMINDER_DAYS = 3;

const MONTHS = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};
const WEEKDAYS = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};
const NTH = { first: 1, second: 2, third: 3, fourth: 4 };

/* Fecha de hoy en America/La_Paz como "YYYY-MM-DD". */
function todayLaPaz(date) {
  const d = date ? new Date(date) : new Date();
  const lp = new Date(d.getTime() - 4 * 3600 * 1000);
  return lp.toISOString().slice(0, 10);
}

/* Día del mes (1-31) del n-ésimo día de semana de un mes/año.
 * Ej: nthWeekdayOfMonth(2027, 4, 0, 2) = 2do domingo de mayo 2027. */
function nthWeekdayOfMonth(year, monthIdx, weekday, nth) {
  const first = new Date(Date.UTC(year, monthIdx, 1));
  const shift = (weekday - first.getUTCDay() + 7) % 7;
  return 1 + shift + (nth - 1) * 7;
}

/* Próxima fecha "YYYY-MM-DD" de una plantilla, en/after refDate (La Paz).
 * tpl: {month, day, day_rule}. Devuelve null si no tiene fecha. */
function nextOccurrence(tpl, refDate) {
  const ref = refDate || todayLaPaz();
  const [ry, rm, rd] = ref.split("-").map(Number);
  let y = ry, m, d;
  if (tpl.day_rule) {
    const parts = String(tpl.day_rule).split("-");
    if (parts.length !== 3) return null;
    const nth = NTH[parts[0]];
    const wd = WEEKDAYS[parts[1]];
    m = MONTHS[parts[2]];
    if (!nth || wd == null || m == null) return null;
    d = nthWeekdayOfMonth(y, m, wd, nth);
    let cand = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (cand < ref) {
      y = ry + 1;
      d = nthWeekdayOfMonth(y, m, wd, nth);
      cand = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    return cand;
  }
  if (!tpl.month || !tpl.day) return null;
  m = tpl.month;
  d = tpl.day;
  let cand = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (cand < ref) {
    y = ry + 1;
    cand = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  return cand;
}

function daysBetween(a, b) {
  const da = new Date(a + "T12:00:00Z").getTime();
  const dbt = new Date(b + "T12:00:00Z").getTime();
  return Math.round((dbt - da) / 86400000);
}

/* Ocasiones en los próximos daysAhead días (incluye hoy, días 0..N).
 * Devuelve [{ template, date, daysUntil }] ordenado por fecha. */
async function upcomingTemplates(daysAhead, refDate) {
  const days = daysAhead == null ? REMINDER_DAYS : Math.max(0, Math.min(30, Number(daysAhead) || 0));
  const ref = refDate || todayLaPaz();
  const rows = await db.all(
    "SELECT id, occasion_key, occasion, country, month, day, day_rule, subject, body FROM admin_message_templates ORDER BY country ASC, month ASC, day ASC"
  );
  const out = [];
  for (const t of rows) {
    const date = nextOccurrence(t, ref);
    if (!date) continue;
    const n = daysBetween(ref, date);
    if (n >= 0 && n <= days) out.push({ template: t, date, daysUntil: n });
  }
  out.sort((a, b) => (a.daysUntil - b.daysUntil) || String(a.template.occasion).localeCompare(String(b.template.occasion)));
  return out;
}

/* Correo de recordatorio al admin (una ocasión). Dedupe por settings:
 * bulk_reminder_sent:<occasion_key>:<fecha> = '1'. */
async function sendAdminReminders() {
  const upcoming = await upcomingTemplates(REMINDER_DAYS);
  const sent = [];
  const skipped = [];
  for (const item of upcoming) {
    const key = `bulk_reminder_sent:${item.template.occasion_key}:${item.date}`;
    const already = await db.get("SELECT value FROM settings WHERE key = ?", key);
    if (already) { skipped.push(item); continue; }
    const when = item.daysUntil === 0 ? "hoy" : (item.daysUntil === 1 ? "mañana" : `en ${item.daysUntil} días`);
    const subject = `📬 Recordatorio Reaviva tu Fe: ${item.template.occasion} (${item.date})`;
    const html =
      `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;">` +
      `<h2 style="color:#4a3728;">${item.template.occasion} — ${item.date}</h2>` +
      `<p style="color:#4a3728;line-height:1.6;">Hola Georges,</p>` +
      `<p style="color:#4a3728;line-height:1.6;">El mensaje preescrito de <b>${item.template.occasion}</b>` +
      (item.template.country ? ` (${item.template.country})` : "") +
      ` está listo para enviarse ${when}. Revísalo en tu panel de administrador: ` +
      `puedes validarlo tal cual, cambiarlo un poco, o escribir un mensaje propio.</p>` +
      `<p style="color:#4a3728;line-height:1.6;"><b>Asunto:</b> ${item.template.subject}</p>` +
      `<p style="color:#7a6252;line-height:1.6;">Entra a tu panel → sección "Correo masivo" para enviarlo.</p>` +
      `<p style="color:#7a6252;">Reaviva tu Fe — un día a la vez 💛</p></div>`;
    const r = await sendEmail({ to: ADMIN_NOTIFY_EMAIL, subject, html });
    if (r.sent) {
      await db.run("INSERT OR REPLACE INTO settings (key, value) VALUES (?, '1')", key);
      sent.push({ occasion: item.template.occasion, date: item.date });
    } else {
      skipped.push(item); // sin API key o error: no se marca, se reintenta la próxima vez
    }
  }
  return { sent, skipped: skipped.length, upcoming: upcoming.length };
}

module.exports = {
  upcomingTemplates,
  sendAdminReminders,
  nextOccurrence,
  todayLaPaz,
  ADMIN_NOTIFY_EMAIL,
  REMINDER_DAYS,
};
