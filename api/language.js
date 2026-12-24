/* Reaviva — idioma de la interfaz y de los correos del sistema.
 *
 * Decisión de Georges (24 dic 2026): el texto de la app sigue el
 * idioma del dispositivo (es/en/fr/pt) sin selector manual; los
 * audios quedan en español. El idioma detectado se guarda en
 * users.language y el backend la usa para los correos del sistema y
 * los errores comunes de auth.
 *
 * Contrato:
 *   - Valores guardados: SOLO 'es' | 'en' | 'fr' | 'pt' (default 'es').
 *   - Entrada tolerante: se aceptan variantes regionales del
 *     dispositivo ('en-US', 'fr_FR', 'PT-br') y se normalizan al
 *     código base. Todo lo demás es inválido (null).
 *   - En registro/login un valor inválido o ausente NO rompe nada:
 *     registro cae a 'es' y login conserva la preferencia guardada
 *     (clientes viejos que no mandan el campo siguen igual).
 *   - PATCH /api/auth/language SÍ rechaza valores inválidos (400):
 *     es la sincronización explícita del cliente y debe fallar en voz alta.
 */
"use strict";

const SUPPORTED_LANGUAGES = ["es", "en", "fr", "pt"];
const DEFAULT_LANGUAGE = "es";

/* Locale BCP-47 para formatear fechas en cada idioma. */
const LOCALES = { es: "es-ES", en: "en-US", fr: "fr-FR", pt: "pt-BR" };

/* 'en-US' / 'fr_FR' / ' PT ' -> 'en'/'fr'/'pt'. Inválido -> null. */
function normalizeLanguage(value) {
  if (typeof value !== "string") return null;
  const base = value.trim().toLowerCase().split(/[-_]/)[0];
  return SUPPORTED_LANGUAGES.includes(base) ? base : null;
}

/* Idioma válido o el default (para valores ya guardados/legados). */
function languageOrDefault(value) {
  return normalizeLanguage(value) || DEFAULT_LANGUAGE;
}

function localeFor(language) {
  return LOCALES[languageOrDefault(language)];
}

/* Elige el texto de un diccionario {es, en, fr, pt} según el idioma,
 * con caída a español si falta alguna traducción. */
function pick(dict, language) {
  if (!dict) return "";
  return dict[languageOrDefault(language)] || dict.es || "";
}

module.exports = {
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE,
  normalizeLanguage,
  languageOrDefault,
  localeFor,
  pick,
};
