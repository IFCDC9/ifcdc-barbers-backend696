import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  INDEXABLE_PUBLIC_PAGES,
  canonicalUrlForPath,
  seoForPath,
  sitemapPaths,
} from "../client/src/lib/publicSeo.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "client/index.html"), "utf8");
const app = readFileSync(join(root, "client/src/App.jsx"), "utf8");
const requireRole = readFileSync(join(root, "client/src/components/RequireRole.jsx"), "utf8");

const PAGE_SOURCES = {
  "/": "client/src/pages/Home.jsx",
  "/find-a-barber": "client/src/websites/WebsitePages.jsx",
  "/signup-business": "client/src/pages/SignupBusiness.jsx",
  "/about": "client/src/pages/About.jsx",
  "/styles": "client/src/pages/StylesBrowse.jsx",
  "/discover": "client/src/pages/StyleDiscoverPage.jsx",
  "/privacy": "client/src/content/legalPublic.js",
  "/terms": "client/src/content/legalPublic.js",
};

test("public index is a generic first-paint shell without homepage canonical or description", () => {
  assert.match(html, /<title>IFCDC Barbers<\/title>/);
  assert.doesNotMatch(html, /rel="canonical"/);
  assert.doesNotMatch(html, /name="description"/);
  assert.doesNotMatch(html, /property="og:url"/);
  assert.doesNotMatch(html, /Find barbers, shops, and your next look/);
  assert.match(html, /property="og:image" content="https:\/\/ifcdcbarbersapp\.com\/images\/ifcdc-gold-ring-artwork\.jpg"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.doesNotMatch(html, /noindex/i);
  assert.doesNotMatch(html, /application\/ld\+json/);
});

test("each indexable public route has a unique title, description, and canonical", () => {
  const titles = new Set();
  const descriptions = new Set();
  const canonicals = new Set();
  for (const page of INDEXABLE_PUBLIC_PAGES) {
    const seo = seoForPath(page.path);
    assert.equal(seo.indexable, true);
    assert.equal(seo.robots, "index,follow");
    assert.equal(seo.canonical, canonicalUrlForPath(page.path));
    if (page.path === "/") {
      assert.equal(seo.canonical, "https://ifcdcbarbersapp.com/");
    } else {
      assert.equal(seo.canonical, `https://ifcdcbarbersapp.com${page.path}`);
      assert.notEqual(seo.canonical, "https://ifcdcbarbersapp.com/");
    }
    assert.ok(seo.title.length > 8);
    assert.ok(seo.description.length > 40);
    titles.add(seo.title);
    descriptions.add(seo.description);
    canonicals.add(seo.canonical);
  }
  assert.equal(titles.size, INDEXABLE_PUBLIC_PAGES.length);
  assert.equal(descriptions.size, INDEXABLE_PUBLIC_PAGES.length);
  assert.equal(canonicals.size, INDEXABLE_PUBLIC_PAGES.length);
});

test("sitemap URLs match indexable routes, unique headings, and App routes", () => {
  const sitemap = readFileSync(join(root, "client/public/sitemap.xml"), "utf8");
  for (const path of sitemapPaths()) {
    const loc = canonicalUrlForPath(path);
    assert.equal(sitemap.includes(`<loc>${loc}</loc>`), true, loc);
    const page = INDEXABLE_PUBLIC_PAGES.find((p) => p.path === path);
    const sourcePath = PAGE_SOURCES[path];
    assert.ok(sourcePath, `missing source map for ${path}`);
    const source = readFileSync(join(root, sourcePath), "utf8");
    assert.ok(source.includes(page.heading), `${path} missing unique heading "${page.heading}" in ${sourcePath}`);
    if (path === "/") {
      assert.match(app, /path="\/"/);
    } else {
      assert.match(app, new RegExp(`path="${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
    }
  }
  assert.doesNotMatch(sitemap, /\/booking/);
  assert.doesNotMatch(sitemap, /\/checkout/);
  assert.doesNotMatch(sitemap, /\/profile/);
  assert.doesNotMatch(sitemap, /<loc>[^<]*\/sites\//);
});

test("tenant websites are indexable only with a published public snapshot", () => {
  const missing = seoForPath("/sites/does-not-exist");
  assert.equal(missing.indexable, false);
  assert.equal(missing.robots, "noindex,nofollow");
  const unpublished = seoForPath("/sites/shop-1", { publishedTenant: null });
  assert.equal(unpublished.indexable, false);
  const published = seoForPath("/sites/shop-1", {
    publishedTenant: { key: "shop-1", document: { name: "Live Shop", intro: "Published chair." } },
  });
  assert.equal(published.indexable, true);
  assert.equal(published.robots, "index,follow");
  assert.equal(published.canonical, "https://ifcdcbarbersapp.com/sites/shop-1");
  assert.match(published.title, /Live Shop/);
  const otherShop = seoForPath("/sites/shop-1", {
    publishedTenant: { key: "shop-2", document: { name: "Wrong shop" } },
  });
  assert.equal(otherShop.indexable, false);
});

test("private and transactional shells are noindex without weakening RequireRole", () => {
  for (const path of ["/profile", "/messages", "/admin", "/booking", "/paypal-booking", "/login", "/checkout"]) {
    const seo = seoForPath(path);
    assert.equal(seo.indexable, false, path);
    assert.equal(seo.robots, "noindex,nofollow", path);
    assert.equal(seo.canonical, canonicalUrlForPath(path));
    assert.notEqual(seo.canonical, "https://ifcdcbarbersapp.com/");
  }
  assert.match(requireRole, /Navigate to="\/login"/);
  assert.match(requireRole, /getStoredToken/);
});

test("static SEO assets exist in client/public (not SPA-only rewrites)", () => {
  const files = [
    "client/public/robots.txt",
    "client/public/sitemap.xml",
    "client/public/favicon-32x32.png",
    "client/public/favicon-16x16.png",
    "client/public/apple-touch-icon.png",
    "client/public/favicon.ico",
    "client/public/site.webmanifest",
    "client/public/images/ifcdc-gold-ring-artwork.jpg",
  ];
  for (const rel of files) {
    const full = join(root, rel);
    assert.equal(existsSync(full), true, rel);
    assert.ok(statSync(full).size > 20, rel);
  }
  const robots = readFileSync(join(root, "client/public/robots.txt"), "utf8");
  assert.match(robots, /Sitemap: https:\/\/ifcdcbarbersapp\.com\/sitemap\.xml/);
  assert.match(robots, /^Allow: \/$/m);
  assert.doesNotMatch(robots, /^Disallow:/m);
});

test("SEO files do not edit booking or payment route modules", () => {
  assert.equal(existsSync(join(root, "client/src/routes/paymentFlowRoutes.jsx")), true);
  assert.match(app, /from "\.\/routes\/paymentFlowRoutes\.jsx"/);
  assert.match(app, /path="\/booking" element=\{<BookingWizard \/>\}/);
});
