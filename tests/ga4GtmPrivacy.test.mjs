/**
 * GA4/GTM: single container, sanitizer strips PII, SPA page_view once.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GTM_CONTAINER_ID, GA4_MEASUREMENT_ID } from "../client/src/analytics/gtmConfig.js";
import { sanitizeAnalyticsPayload } from "../client/src/analytics/sanitizeAnalyticsPayload.js";
import { pushAnalyticsEvent, trackAppDownloadClick } from "../client/src/analytics/dataLayer.js";
import {
  recordSpaPageView,
  resetSpaPageViewForTests,
  shouldRecordSpaPageView,
} from "../client/src/analytics/spaPageViews.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const indexHtml = readFileSync(join(root, "client/index.html"), "utf8");
const spaSrc = readFileSync(join(root, "client/src/analytics/SpaAnalytics.jsx"), "utf8");
const appSrc = readFileSync(join(root, "client/src/App.jsx"), "utf8");
const wizardSrc = readFileSync(join(root, "client/src/pages/BookingWizard.jsx"), "utf8");
const signupSrc = readFileSync(join(root, "client/src/pages/SignupBusiness.jsx"), "utf8");
const onboardSrc = readFileSync(join(root, "client/src/pages/BarberOnboarding.jsx"), "utf8");
const websitesSrc = readFileSync(join(root, "client/src/websites/WebsitePages.jsx"), "utf8");

const gtagJsHits = indexHtml.match(/src=["']https:\/\/www\.googletagmanager\.com\/gtag\/js/g) || [];
const gtmJsHits = indexHtml.match(/googletagmanager\.com\/gtm\.js/g) || [];
const gtmNoscriptHits = indexHtml.match(/googletagmanager\.com\/ns\.html\?id=GTM-KQRMQ6JT/g) || [];
const gtagConfigHits = indexHtml.match(/gtag\(\s*['"]config['"]\s*,\s*['"]G-1E87FMX4B7['"]/g) || [];

assert.equal(gtagJsHits.length, 0, "must not load gtag.js for GA4 when GTM is the container");
assert.equal(gtagConfigHits.length, 0, "must not gtag(config, G-1E87FMX4B7) beside GTM");
assert.equal(gtmJsHits.length, 1, "GTM js loader once");
assert.equal(gtmNoscriptHits.length, 1, "GTM noscript iframe once");
assert.match(indexHtml, /["']GTM-KQRMQ6JT["']/);
assert.match(indexHtml, /ad_storage:\s*['"]denied['"]/);
assert.doesNotMatch(indexHtml, /ad_storage:\s*['"]granted['"]/);
assert.doesNotMatch(indexHtml, /facebook\.net|fbevents|fbq\s*\(/);
assert.doesNotMatch(indexHtml, /googleadservices|googleads|AW-\d+/);
assert.equal(GTM_CONTAINER_ID, "GTM-KQRMQ6JT");
assert.equal(GA4_MEASUREMENT_ID, "G-1E87FMX4B7");
assert.match(spaSrc, /recordSpaPageView/);
assert.match(appSrc, /<SpaAnalytics/);
assert.match(wizardSrc, /trackBookingCompleted/);
assert.match(signupSrc, /trackBusinessRegistrationCompleted/);
assert.match(onboardSrc, /trackBusinessRegistrationCompleted/);
assert.match(websitesSrc, /trackAppDownloadClick/);

assert.equal(sanitizeAnalyticsPayload("purchase", { value: 1 }), null);

const dirty = sanitizeAnalyticsPayload("booking_completed", {
  email: "ada@example.com",
  paypalOrderId: "8AB12345CD6789012",
  orderId: "8AB12345CD6789012",
  name: "Ada Lovelace",
  page_path: "/booking",
});
assert.equal(dirty.event, "booking_completed");
assert.equal(dirty.email, undefined);
assert.equal(dirty.paypalOrderId, undefined);
assert.equal(dirty.orderId, undefined);
assert.equal(dirty.name, undefined);
assert.equal(dirty.page_path, undefined, "page_path is not a booking_completed param");

const strippedValue = sanitizeAnalyticsPayload("app_download_click", {
  store: "user@ifcdc.org",
});
assert.equal(strippedValue.store, undefined);

const paypalInValue = sanitizeAnalyticsPayload("booking_completed", {
  store: "PayPal 8AB12345CD6789012",
});
assert.equal(paypalInValue.store, undefined);

const dl = [];
pushAnalyticsEvent("booking_completed", { email: "a@b.co", paypal_order_id: "x" }, { dataLayer: dl });
assert.equal(dl.length, 1);
assert.deepEqual(dl[0], { event: "booking_completed" });

trackAppDownloadClick("app_store", { dataLayer: dl });
assert.equal(dl[1].event, "app_download_click");
assert.equal(dl[1].store, "app_store");

assert.equal(shouldRecordSpaPageView("/booking", "/booking"), false);
assert.equal(shouldRecordSpaPageView("/booking", "/privacy"), true);

resetSpaPageViewForTests();
const spaDl = [];
assert.equal(recordSpaPageView("/booking", { dataLayer: spaDl }), true);
assert.equal(recordSpaPageView("/booking", { dataLayer: spaDl }), false);
assert.equal(recordSpaPageView("/booking", { dataLayer: spaDl }), false);
assert.equal(recordSpaPageView("/privacy", { dataLayer: spaDl }), true);
assert.equal(spaDl.length, 2);
assert.deepEqual(
  spaDl.map((e) => e.event),
  ["ifcdc_page_view", "ifcdc_page_view"],
);
assert.deepEqual(
  spaDl.map((e) => e.page_path),
  ["/booking", "/privacy"],
);

console.log("ga4GtmPrivacy tests: OK");
