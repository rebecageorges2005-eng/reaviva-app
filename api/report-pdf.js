/* Reaviva — generador de reportes de actividad en PDF (panel de admin).
 *
 * Cada hoja lleva:
 *   - Encabezado: logo de la app + "Reaviva".
 *   - Pie de página: "ING Georges Myson Jean Baptiste" (en TODAS las hojas).
 * Se usa doc.bufferPages + bufferedPageRange para estampar encabezado y
 * pie en cada página DESPUÉS de escribir el contenido (así ninguna hoja
 * queda sin ellos, aunque el contenido crezca).
 *
 * Las fuentes estándar de PDFKit son WinAnsi (Latin-1): los emojis y
 * caracteres fuera de Latin-1 se eliminan con sanitizePdfText (los
 * mensajes de los usuarios pueden traer emojis).
 */
"use strict";

const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");

const FOOTER_TEXT = "ING Georges Myson Jean Baptiste";
const BRAND = "Reaviva tu Fe";

/* Ruta del logo: web/logo-reporte.png (128x128, derivado de favicon.png
 * para que el PDF no pese 500KB). Si FRONTEND_DIR está configurado se
 * usa ese directorio; si el archivo no existe, se usa favicon.png y si
 * tampoco existe, el encabezado queda solo con el nombre (sin romper
 * el reporte). */
function logoPath() {
  const dir = process.env.FRONTEND_DIR
    ? path.resolve(process.env.FRONTEND_DIR)
    : path.join(__dirname, "..", "web");
  for (const name of ["logo-reporte.png", "favicon.png"]) {
    const p = path.join(dir, name);
    try { if (fs.existsSync(p)) return p; } catch (e) { /* sigue */ }
  }
  return null;
}

/* Solo caracteres WinAnsi (Latin-1) + saltos de línea. */
function sanitizePdfText(s) {
  return String(s == null ? "" : s)
    .replace(/\r\n?/g, "\n")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");
}

/* "12/11/2026 20:45" en America/La_Paz. */
function fmtFechaAbs(iso) {
  if (!iso) return "—";
  const s = String(iso);
  const d = new Date(s.length <= 10 ? s + "T12:00:00" : s.replace(" ", "T") + "Z");
  if (isNaN(d)) return "—";
  return d.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/La_Paz" }) +
    " " + d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "America/La_Paz" });
}

function fmtFecha(iso) {
  if (!iso) return "—";
  const s = String(iso);
  const d = new Date(s.length <= 10 ? s + "T12:00:00" : s.replace(" ", "T") + "Z");
  if (isNaN(d)) return "—";
  return d.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/La_Paz" });
}

function drawHeader(doc) {
  const top = 24;
  const logo = logoPath();
  let x = 50;
  if (logo) {
    try {
      doc.image(logo, 50, top, { width: 30, height: 30 });
      x = 88;
    } catch (e) { /* sin logo: solo el nombre */ }
  }
  doc.fillColor("#4a3728").font("Helvetica-Bold").fontSize(16)
    .text(BRAND, x, top + 6);
  doc.fillColor("#7a6252").font("Helvetica").fontSize(9)
    .text("30 días para soltar el dolor y recuperar tu paz", x, top + 26);
  doc.strokeColor("#e8ddd2").lineWidth(1)
    .moveTo(50, 62).lineTo(545, 62).stroke();
}

/* Incrusta la foto de un evento (data URL JPEG/PNG) debajo de su línea,
 * a ancho máx 280pt (y alto máx 480pt). Si no cabe en la página actual,
 * salta a una nueva. Si la imagen es inválida o corrupta, no se dibuja
 * nada (queda solo el texto "Foto") y el reporte no se rompe. */
function drawEventPhoto(doc, dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return;
  const m = dataUrl.match(/^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) return;
  try {
    const img = doc.openImage(Buffer.from(m[2], "base64"));
    if (!img || !img.width || !img.height) return;
    let w = Math.min(280, img.width);
    let h = img.height * (w / img.width);
    if (h > 480) { h = 480; w = img.width * (h / img.height); }
    /* Pie en y=782: el contenido debe terminar antes (margen 770). */
    if (doc.y + h > 770) doc.addPage();
    doc.image(img, { width: w });
    doc.moveDown(0.3);
  } catch (e) { /* imagen corrupta: solo el texto */ }
}

function drawFooter(doc, pageNum) {
  doc.strokeColor("#e8ddd2").lineWidth(1)
    .moveTo(50, 782).lineTo(545, 782).stroke();
  doc.fillColor("#4a3728").font("Helvetica-Bold").fontSize(9)
    .text(FOOTER_TEXT, 50, 790, { align: "center", width: 495 });
  doc.fillColor("#7a6252").font("Helvetica").fontSize(8)
    .text("Página " + pageNum, 50, 802, { align: "right", width: 495 });
}

/* buildActivityPdf({ title, subtitle, generatedAt, summary, users, compress })
 *   summary: [{etiqueta, valor}] — totales del período.
 *   users: [{ nombre, email, plan, planDetalle, ultimaConexion, pais,
 *             plataforma, resumen: {registros, dias, pagos, rv, mensajes, trivia, menciones},
 *             eventos: [{fecha, tipo, detalle}] }] — eventos cronológicos.
 * Devuelve Promise<Buffer> con el PDF completo.
 */
function buildActivityPdf(opts) {
  const o = opts || {};
  const compress = o.compress !== false;
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 72, bottom: 66, left: 50, right: 50 },
      bufferPages: true,
      compress,
      info: { Title: sanitizePdfText(o.title || "Reporte de actividad — Reaviva tu Fe"), Author: "Reaviva tu Fe" },
    });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    /* Título */
    doc.fillColor("#4a3728").font("Helvetica-Bold").fontSize(18)
      .text(sanitizePdfText(o.title || "Reporte de actividad"), { width: 495 });
    if (o.subtitle) {
      doc.moveDown(0.3);
      doc.fillColor("#7a6252").font("Helvetica").fontSize(11)
        .text(sanitizePdfText(o.subtitle), { width: 495 });
    }
    doc.moveDown(0.3);
    doc.fillColor("#7a6252").font("Helvetica").fontSize(9)
      .text("Generado: " + fmtFechaAbs(o.generatedAt || new Date().toISOString().slice(0, 19).replace("T", " ")), { width: 495 });
    doc.moveDown(0.8);

    /* Resumen */
    if (Array.isArray(o.summary) && o.summary.length) {
      doc.fillColor("#4a3728").font("Helvetica-Bold").fontSize(12).text("Resumen");
      doc.moveDown(0.3);
      for (const row of o.summary) {
        doc.fillColor("#4a3728").font("Helvetica").fontSize(10)
          .text(sanitizePdfText(row.etiqueta) + ": ", { continued: true })
          .font("Helvetica-Bold").text(String(row.valor));
      }
      doc.moveDown(0.8);
    }

    /* Usuarios */
    const users = Array.isArray(o.users) ? o.users : [];
    if (!users.length) {
      doc.fillColor("#7a6252").font("Helvetica").fontSize(11)
        .text("Sin usuarios en este período.", { width: 495 });
    }
    for (const u of users) {
      doc.fillColor("#c4704f").font("Helvetica-Bold").fontSize(12)
        .text(sanitizePdfText(u.nombre || "—"), { width: 495 });
      doc.fillColor("#4a3728").font("Helvetica").fontSize(10)
        .text(sanitizePdfText(u.email || "—"), { width: 495 });
      doc.moveDown(0.2);
      const kv = (label, value) => {
        doc.fillColor("#4a3728").font("Helvetica-Bold").fontSize(10)
          .text(sanitizePdfText(label) + ": ", { continued: true })
          .font("Helvetica").text(sanitizePdfText(value));
      };
      kv("Plan", (u.plan || "SIN PLAN") + (u.planDetalle ? " (" + u.planDetalle + ")" : ""));
      kv("Última conexión", u.ultimaConexion ? fmtFechaAbs(u.ultimaConexion) : "Nunca");
      kv("País", u.pais || "—");
      kv("Plataforma", u.plataforma || "Sin datos");
      if (u.resumen) {
        const r = u.resumen;
        doc.moveDown(0.2);
        doc.fillColor("#4a3728").font("Helvetica").fontSize(10)
          .text("Actividad: " +
            "registro " + (r.registro ? fmtFecha(r.registro) : "—") +
            " · días completados " + (r.dias || 0) +
            " · pagos " + (r.pagos || 0) +
            " · movimientos RV " + (r.rv || 0) +
            " · mensajes " + (r.mensajes || 0) +
            " · trivia " + (r.trivia || 0) +
            " · menciones " + (r.menciones || 0), { width: 495 });
      }
      const eventos = Array.isArray(u.eventos) ? u.eventos : [];
      if (eventos.length) {
        doc.moveDown(0.3);
        doc.fillColor("#4a3728").font("Helvetica-Bold").fontSize(10).text("Eventos:");
        doc.fillColor("#4a3728").font("Helvetica").fontSize(9);
        for (const ev of eventos) {
          const line = fmtFechaAbs(ev.fecha) + " — " + (ev.tipo || "") + ": " + (ev.detalle || "");
          doc.text(sanitizePdfText(line).slice(0, 400), { width: 495 });
          if (ev.foto) drawEventPhoto(doc, ev.foto);
        }
      }
      doc.moveDown(0.8);
    }

    /* Estampar encabezado + pie en TODAS las páginas (incluida la primera).
     * El pie va en y=790/802, por debajo del margen inferior (maxY=775.89):
     * doc.text() ahí dispara un salto de página y el pie cae en una página
     * nueva al final (cada text() agregaba una página: el PDF salía con
     * el triple de hojas y el pie solo en las impares del final). Por eso
     * se pone margins.bottom=0 mientras se estampa cada página. */
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const oldBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      drawHeader(doc);
      drawFooter(doc, i + 1);
      doc.page.margins.bottom = oldBottom;
    }
    doc.end();
  });
}

module.exports = { buildActivityPdf, FOOTER_TEXT, sanitizePdfText, fmtFechaAbs, fmtFecha };

/* PDF genérico por secciones (reporte mensual automático y PDF previo
 * a borrado, 23 dic 2026). Reutiliza el mismo encabezado con logo +
 * "Reaviva tu Fe" y el pie "ING Georges Myson Jean Baptiste" en TODAS
 * las hojas, estampados al final igual que buildActivityPdf.
 * sections: [{ titulo, lineas: [string] }] */
function buildSectionsPdf(opts) {
  const o = opts || {};
  const compress = o.compress !== false;
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 72, bottom: 66, left: 50, right: 50 },
      bufferPages: true,
      compress,
      info: { Title: sanitizePdfText(o.title || "Reporte — Reaviva tu Fe"), Author: "Reaviva tu Fe" },
    });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    doc.fillColor("#4a3728").font("Helvetica-Bold").fontSize(18)
      .text(sanitizePdfText(o.title || "Reporte"), { width: 495 });
    if (o.subtitle) {
      doc.moveDown(0.3);
      doc.fillColor("#7a6252").font("Helvetica").fontSize(11)
        .text(sanitizePdfText(o.subtitle), { width: 495 });
    }
    doc.moveDown(0.3);
    doc.fillColor("#7a6252").font("Helvetica").fontSize(9)
      .text("Generado: " + fmtFechaAbs(o.generatedAt || new Date().toISOString().slice(0, 19).replace("T", " ")), { width: 495 });
    doc.moveDown(0.8);

    if (Array.isArray(o.summary) && o.summary.length) {
      doc.fillColor("#4a3728").font("Helvetica-Bold").fontSize(12).text("Resumen");
      doc.moveDown(0.3);
      for (const row of o.summary) {
        doc.fillColor("#4a3728").font("Helvetica").fontSize(10)
          .text(sanitizePdfText(row.etiqueta) + ": ", { continued: true })
          .font("Helvetica-Bold").text(sanitizePdfText(String(row.valor)));
      }
      doc.moveDown(0.8);
    }

    for (const sec of (Array.isArray(o.sections) ? o.sections : [])) {
      doc.fillColor("#c4704f").font("Helvetica-Bold").fontSize(13)
        .text(sanitizePdfText(sec.titulo || ""), { width: 495 });
      doc.moveDown(0.25);
      const lineas = Array.isArray(sec.lineas) ? sec.lineas : [];
      if (!lineas.length) {
        doc.fillColor("#7a6252").font("Helvetica").fontSize(10)
          .text("Sin registros en este período.", { width: 495 });
      }
      doc.fillColor("#4a3728").font("Helvetica").fontSize(9.5);
      for (const linea of lineas) {
        doc.text(sanitizePdfText(linea), { width: 495 });
      }
      doc.moveDown(0.8);
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const oldBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      drawHeader(doc);
      drawFooter(doc, i + 1);
      doc.page.margins.bottom = oldBottom;
    }
    doc.end();
  });
}

module.exports.buildSectionsPdf = buildSectionsPdf;
