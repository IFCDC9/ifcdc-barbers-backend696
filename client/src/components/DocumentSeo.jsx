import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { PUBLIC_OG_IMAGE, seoForPath, tenantSiteKey } from "../lib/publicSeo.js";
import { websiteApi } from "../websites/websiteApi.js";

function upsertMeta(attr, key, content) {
  if (!content) return;
  const selector = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

/**
 * Single source of truth for title, description, canonical, and robots.
 * index.html must not also declare homepage canonical/title/description.
 * Tenant sites stay noindex until GET /api/websites/public/:key succeeds
 * (published snapshot). Unpublished or missing sites stay noindex.
 * Does not change booking, payment, or RequireRole.
 */
export default function DocumentSeo() {
  const { pathname } = useLocation();
  const siteKey = tenantSiteKey(pathname);
  const [publishedTenant, setPublishedTenant] = useState(null);
  const seo = seoForPath(pathname, { publishedTenant });

  useEffect(() => {
    if (!siteKey) {
      setPublishedTenant(null);
      return undefined;
    }
    const controller = new AbortController();
    websiteApi(`/public/${encodeURIComponent(siteKey)}`, { signal: controller.signal })
      .then((site) => {
        if (site?.document && (site.key || site.site_key)) {
          setPublishedTenant({ key: site.key || site.site_key, document: site.document });
        } else {
          setPublishedTenant(null);
        }
      })
      .catch(() => setPublishedTenant(null));
    return () => controller.abort();
  }, [siteKey]);

  useEffect(() => {
    if (seo.setTitle) document.title = seo.title;
    upsertMeta("name", "description", seo.description);
    upsertMeta("name", "robots", seo.robots);
    upsertCanonical(seo.canonical);
    upsertMeta("property", "og:site_name", "IFCDC Barbers");
    upsertMeta("property", "og:title", seo.title);
    upsertMeta("property", "og:description", seo.description);
    upsertMeta("property", "og:type", "website");
    upsertMeta("property", "og:url", seo.canonical);
    upsertMeta("property", "og:image", PUBLIC_OG_IMAGE);
    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", seo.title);
    upsertMeta("name", "twitter:description", seo.description);
    upsertMeta("name", "twitter:image", PUBLIC_OG_IMAGE);
  }, [seo.canonical, seo.description, seo.robots, seo.setTitle, seo.title]);

  return null;
}
