import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { recordSpaPageView } from "./spaPageViews.js";

/**
 * Fires one ifcdc_page_view per route pathname (not per remount).
 * GTM maps this Custom Event to GA4 page_view with send_page_view false on Config.
 */
export default function SpaAnalytics() {
  const { pathname } = useLocation();
  useEffect(() => {
    recordSpaPageView(pathname);
  }, [pathname]);
  return null;
}
