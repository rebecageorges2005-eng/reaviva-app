/* Reaviva — envío de notificaciones push vía Expo Push Service.
 *
 * Orden de Georges (26 dic 2026): la tarea diaria debe subir como
 * notificación en el dispositivo Android/iOS.
 *
 * Cómo funciona: la app móvil registra su token de Expo
 * (ExponentPushToken[...]) en POST /api/notifications/push-token y
 * este módulo envía a https://exp.host/--/api/v2/push/send; Expo
 * entrega vía FCM (Android, proyecto Firebase «reaviva-tu-fe») y
 * APNs (iOS). Las credenciales de entrega viven en EAS, NO aquí:
 *   - Android: clave de cuenta de servicio FCM V1 (Firebase Console
 *     → Configuración del proyecto → Cuentas de servicio → Generar
 *     nueva clave privada) subida a EAS.
 *   - iOS: clave APNs .p8 de Apple Developer subida a EAS.
 * Sin esas credenciales Expo responde error por ticket (p. ej.
 * InvalidCredentials) y aquí se cuenta como fallo, sin romper el
 * resto del aviso diario (correo + banner en app).
 *
 * EXPO_ACCESS_TOKEN (opcional): solo si en EAS se activa la
 * seguridad mejorada de Expo Push; si existe, se manda como Bearer.
 * Nunca registrar tokens completos en logs.
 */
"use strict";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK = 100; // máximo de mensajes por petición según Expo

function isExpoPushToken(token) {
  return /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/.test(String(token || ""));
}

/* Envía mensajes [{ to, title, body, data }] y devuelve
 * { sent, failed, deadTokens, errors }.
 *   sent: tickets aceptados por Expo.
 *   deadTokens: tokens DeviceNotRegistered (borrarlos de la base).
 *   errors: [{ code, message }] sin tokens, para diagnóstico.
 * opts.fetchImpl permite inyectar fetch en pruebas. */
async function sendExpoPush(messages, opts = {}) {
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const result = { sent: 0, failed: 0, deadTokens: [], errors: [] };
  const valid = (messages || []).filter((m) => m && isExpoPushToken(m.to));
  result.failed += (messages || []).length - valid.length;

  for (let i = 0; i < valid.length; i += CHUNK) {
    const chunk = valid.slice(i, i + CHUNK);
    const payload = chunk.map((m) => ({
      to: m.to,
      title: m.title,
      body: m.body,
      data: m.data || {},
      sound: "default",
      channelId: "default",
      priority: "high",
    }));
    let tickets = null;
    try {
      const headers = {
        "Content-Type": "application/json",
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
      };
      if (process.env.EXPO_ACCESS_TOKEN) {
        headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
      }
      const res = await fetchImpl(EXPO_PUSH_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json || !Array.isArray(json.data)) {
        result.failed += chunk.length;
        result.errors.push({
          code: "http_" + res.status,
          message: (json && json.errors && json.errors[0] && json.errors[0].message) || "Expo Push no aceptó el lote",
        });
        continue;
      }
      tickets = json.data;
    } catch (e) {
      result.failed += chunk.length;
      result.errors.push({ code: "network", message: e.message });
      continue;
    }
    tickets.forEach((ticket, idx) => {
      if (ticket && ticket.status === "ok") {
        result.sent++;
      } else {
        result.failed++;
        const code = (ticket && ticket.details && ticket.details.error) || "unknown";
        if (code === "DeviceNotRegistered") result.deadTokens.push(chunk[idx].to);
        result.errors.push({ code, message: (ticket && ticket.message) || code });
      }
    });
  }
  return result;
}

module.exports = { sendExpoPush, isExpoPushToken, EXPO_PUSH_URL };
