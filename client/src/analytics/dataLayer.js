import { sanitizeAnalyticsPayload } from "./sanitizeAnalyticsPayload.js";

function resolveDataLayer(explicit) {
  if (explicit) return explicit;
  if (typeof window === "undefined") return null;
  window.dataLayer = window.dataLayer || [];
  return window.dataLayer;
}

/**
 * Push an allowlisted, sanitized event. Never sends PII.
 * @returns {object|null} the pushed object, or null if dropped
 */
export function pushAnalyticsEvent(eventName, params = {}, { dataLayer } = {}) {
  const payload = sanitizeAnalyticsPayload(eventName, params);
  if (!payload) return null;
  const dl = resolveDataLayer(dataLayer);
  if (!dl || typeof dl.push !== "function") return payload;
  dl.push(payload);
  return payload;
}

export function trackBookingCompleted(extra = {}, opts) {
  return pushAnalyticsEvent("booking_completed", extra, opts);
}

export function trackBusinessRegistrationCompleted(extra = {}, opts) {
  return pushAnalyticsEvent("business_registration_completed", extra, opts);
}

export function trackAppDownloadClick(store, opts) {
  const allowed = store === "play_store" ? "play_store" : "app_store";
  return pushAnalyticsEvent("app_download_click", { store: allowed }, opts);
}
