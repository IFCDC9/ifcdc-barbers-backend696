import { pushAnalyticsEvent } from "./dataLayer.js";

/** Module-level so React remounts of the hook do not double-fire the same path. */
let lastRecordedPath = null;

export function spaPageViewKey(pathname) {
  return String(pathname || "");
}

export function shouldRecordSpaPageView(previousKey, nextKey) {
  return Boolean(nextKey) && previousKey !== nextKey;
}

/**
 * History-based page_view once per distinct pathname.
 * Query strings are omitted (PayPal tokens, emails, order IDs).
 */
export function recordSpaPageView(pathname, opts = {}) {
  const nextKey = spaPageViewKey(pathname);
  if (!shouldRecordSpaPageView(lastRecordedPath, nextKey)) return false;
  lastRecordedPath = nextKey;
  pushAnalyticsEvent("ifcdc_page_view", { page_path: nextKey }, opts);
  return true;
}

export function resetSpaPageViewForTests() {
  lastRecordedPath = null;
}

export function peekLastSpaPageViewForTests() {
  return lastRecordedPath;
}
