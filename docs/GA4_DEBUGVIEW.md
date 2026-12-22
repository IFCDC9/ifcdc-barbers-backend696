# IFCDC Barbers GA4 / GTM — Realtime and DebugView (no production deploy)

**Do not merge this as a production deploy instruction.**  
**Do not enable HQ flags. Do not spend. Do not touch HQ PR #107, AT-30, or HQ PR #93.**

Founder already created:

| Field | Value |
| --- | --- |
| Account | IFCDC |
| Property | IFCDC Barbers |
| Stream | IFCDC Barbers Web |
| Website | https://ifcdcbarbersapp.com |
| Measurement ID | `G-1E87FMX4B7` |
| Stream ID | `16490971165` (docs only — not in JS) |
| GTM container | `GTM-KQRMQ6JT` |

## Tag choice (do not dual-load)

**GTM-KQRMQ6JT is the only snippet in `client/index.html`.**  
GA4 `G-1E87FMX4B7` must be a **tag inside that container**, not a second `gtag.js?id=G-1E87FMX4B7` on the page.

This PR does **not** add Universal Analytics, Google Ads remarketing, Facebook Pixel, or a PayPal tracking pixel. PayPal Checkout SDK remains payment-only.

## GTM container setup (Founder, preview — not a Render deploy)

In [tagmanager.google.com](https://tagmanager.google.com) → `GTM-KQRMQ6JT`:

1. **GA4 Configuration** tag → Measurement ID `G-1E87FMX4B7`
   - `send_page_view` = **false** (SPA fires `ifcdc_page_view`)
   - Do **not** enable Google signals / ads personalization
   - IP is anonymized by GA4; do not add Ads remarketing tags
2. **Triggers (Custom Event)** bound to dataLayer `event` names:
   - `ifcdc_page_view` → GA4 event `page_view` (param `page_path` only)
   - `booking_completed`
   - `business_registration_completed`
   - `app_download_click` (param `store` = `app_store` or `play_store`)
3. Do **not** also enable GTM “History Change” + Config `send_page_view` true — that duplicates SPA hits.
4. **Consent:** this site has **no cookie banner**. `client/index.html` sets Consent Mode defaults: **ads storage denied**, analytics storage granted with privacy-safe config. Do not auto-enable `ad_storage`.
5. Publish the GTM **workspace** only when Founder is ready. App code can land first; hits appear after the container maps the events.

## Privacy / consent gap

- SMS consent pages are **not** a web-analytics cookie banner.
- Privacy Policy (`/privacy`) does not yet describe a granular analytics opt-in UI.
- Until a banner exists, ads/remarketing stay **denied**; we do not invent ads tags.
- dataLayer sanitizer allowlists events/params and strips email, phone, names, PayPal order IDs, cards, tokens.

## Local / preview validation (Founder)

Do **not** deploy Render to “test” this. Use one of:

### A. GTM Preview

1. Tag Manager → Preview → enter `https://ifcdcbarbersapp.com` **or** a local Vite URL (`npm run dev:client`) if the container’s domain allowlist includes it.
2. Confirm **one** `GTM-KQRMQ6JT` load and **no** `gtag/js?id=G-1E87FMX4B7`.
3. Navigate `/` → `/booking` → `/privacy`. Expect **one** `ifcdc_page_view` per path, not two on remount.
4. Click App Store / Play badges → `app_download_click`.
5. Do not complete a live PayPal charge to test `booking_completed`. Prefer GTM’s “Preview” dataLayer push:

```js
dataLayer.push({ event: "booking_completed" });
dataLayer.push({ event: "business_registration_completed" });
```

### B. GA4 DebugView

1. Chrome: [Google Analytics Debugger](https://chromewebstore.google.com/detail/google-analytics-debugger) **or** append `?gtm_debug=x` via GTM Preview (preferred).
2. GA4 → **IFCDC Barbers** → Admin → DebugView.
3. Confirm `page_view` / custom events **without** email, phone, PayPal order IDs.
4. Realtime can also show traffic; DebugView is the source of truth for param hygiene.

## App events wired in this PR

| Event | Where |
| --- | --- |
| `ifcdc_page_view` | `SpaAnalytics` (pathname only) |
| `booking_completed` | `BookingWizard` after successful finalize (no booking id / PayPal id) |
| `business_registration_completed` | `SignupBusiness` new success; `BarberOnboarding` complete |
| `app_download_click` | `AppDownloadSection` store badges |

## Out of scope

- No HQ #107 / AT-30 / HQ #93
- No booking/payment/storefront pricing or checkout enablement changes
- No merge, no Render deploy, no spend
