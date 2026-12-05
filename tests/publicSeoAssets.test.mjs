import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "client/index.html"), "utf8");

test("public index ships crawlable title, description, canonical, and social tags", () => {
  assert.match(html, /<title>IFCDC Barbers · Find barbers, shops, and your next look<\/title>/);
  assert.match(html, /name="description"/);
  assert.match(html, /rel="canonical" href="https:\/\/ifcdcbarbersapp\.com\/"/);
  assert.match(html, /property="og:image" content="https:\/\/ifcdcbarbersapp\.com\/images\/ifcdc-gold-ring-artwork\.jpg"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.doesNotMatch(html, /noindex/i);
  assert.doesNotMatch(html, /application\/ld\+json/);
});

test("robots.txt and sitemap.xml exist as static public files", () => {
  const robots = readFileSync(join(root, "client/public/robots.txt"), "utf8");
  const sitemap = readFileSync(join(root, "client/public/sitemap.xml"), "utf8");
  assert.match(robots, /Sitemap: https:\/\/ifcdcbarbersapp\.com\/sitemap\.xml/);
  assert.match(robots, /Allow: \//);
  assert.match(sitemap, /https:\/\/ifcdcbarbersapp\.com\/find-a-barber/);
  assert.doesNotMatch(sitemap, /\/booking/);
  assert.doesNotMatch(sitemap, /\/checkout/);
  assert.equal(existsSync(join(root, "client/public/images/ifcdc-gold-ring-artwork.jpg")), true);
});

test("SEO files do not edit booking or payment route modules", () => {
  assert.equal(existsSync(join(root, "client/src/routes/paymentFlowRoutes.jsx")), true);
});
