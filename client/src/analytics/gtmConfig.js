/**
 * IFCDC Barbers web analytics — public IDs only (not secrets).
 *
 * Choice: Google Tag Manager GTM-KQRMQ6JT is the single loader.
 * GA4 measurement ID G-1E87FMX4B7 is configured inside that GTM container
 * (Founder property "IFCDC Barbers" / stream "IFCDC Barbers Web").
 * Do not inject googletagmanager.com/gtag/js?id=G-1E87FMX4B7 — that doubles hits.
 * Stream ID 16490971165 lives in docs only, not in runtime JS.
 */
export const GTM_CONTAINER_ID = "GTM-KQRMQ6JT";
export const GA4_MEASUREMENT_ID = "G-1E87FMX4B7";
export const GA4_STREAM_ID_DOCS_ONLY = "16490971165";

export const ALLOWED_ANALYTICS_EVENTS = Object.freeze([
  "ifcdc_page_view",
  "booking_completed",
  "business_registration_completed",
  "app_download_click",
]);

export const ALLOWED_EVENT_PARAMS = Object.freeze({
  ifcdc_page_view: ["page_path", "page_title"],
  booking_completed: [],
  business_registration_completed: [],
  app_download_click: ["store"],
});
