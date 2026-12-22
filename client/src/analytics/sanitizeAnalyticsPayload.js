import { ALLOWED_ANALYTICS_EVENTS, ALLOWED_EVENT_PARAMS } from "./gtmConfig.js";

const BLOCKED_KEY =
  /email|e-?mail|phone|mobile|tel|name|first|last|full.?name|password|passwd|secret|token|credential|card|cvv|cvc|pan|iban|ssn|paypal|order.?id|capture.?id|payer|address|zip|postal|birth|dob/i;

const EMAIL_VALUE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_VALUE = /(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}/;
const PAYPAL_ORDER_VALUE = /\b[A-Z0-9]{17}\b/;

function isBlockedValue(value) {
  if (value == null) return false;
  const text = String(value);
  if (EMAIL_VALUE.test(text)) return true;
  if (PHONE_VALUE.test(text) && /\d{7,}/.test(text.replace(/\D/g, ""))) return true;
  if (/paypal/i.test(text) && PAYPAL_ORDER_VALUE.test(text)) return true;
  return false;
}

/**
 * Drop PII / payment identifiers. Unknown events and keys are discarded.
 * @param {string} eventName
 * @param {Record<string, unknown>} [params]
 */
export function sanitizeAnalyticsPayload(eventName, params = {}) {
  const event = String(eventName || "").trim();
  if (!ALLOWED_ANALYTICS_EVENTS.includes(event)) return null;

  const out = { event };
  if (!params || typeof params !== "object") return out;
  const allowedKeys = ALLOWED_EVENT_PARAMS[event] || [];

  for (const [rawKey, rawValue] of Object.entries(params)) {
    if (rawKey === "event") continue;
    if (!allowedKeys.includes(rawKey)) continue;
    if (BLOCKED_KEY.test(rawKey)) continue;
    if (rawValue == null || rawValue === "") continue;
    if (typeof rawValue === "object") continue;
    if (isBlockedValue(rawValue)) continue;
    out[rawKey] = typeof rawValue === "string" ? rawValue.slice(0, 200) : rawValue;
  }
  return out;
}
