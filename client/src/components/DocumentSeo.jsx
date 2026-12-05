import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { PUBLIC_OG_IMAGE, seoForPath } from "../lib/publicSeo.js";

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
 * Per-route document head for the SPA. Does not change booking, payment, or
 * storefront behavior — metadata only.
 */
export default function DocumentSeo() {
  const { pathname } = useLocation();
  const seo = seoForPath(pathname);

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
