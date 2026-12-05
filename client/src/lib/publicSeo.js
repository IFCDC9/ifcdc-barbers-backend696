import { CANONICAL_PUBLIC_ORIGIN } from "./publicSite.js";

export const PUBLIC_ORIGIN = CANONICAL_PUBLIC_ORIGIN;
export const PUBLIC_OG_IMAGE = `${CANONICAL_PUBLIC_ORIGIN}/images/ifcdc-gold-ring-artwork.jpg`;

/**
 * Indexable marketing/legal routes. Each path has its own title, description,
 * canonical, and a unique on-page heading used to validate sitemap entries.
 */
export const INDEXABLE_PUBLIC_PAGES = [
  {
    path: "/",
    title: "IFCDC Barbers · Find barbers, shops, and your next look",
    description:
      "Discover exceptional barbers and shops. Book your next look. Build a business that looks like you. Independent style. Connected community.",
    heading: "Your style.",
  },
  {
    path: "/find-a-barber",
    title: "Find a barber · IFCDC Barbers",
    description:
      "Explore independent professionals and shops. Search by name or location and make your next appointment yours.",
    heading: "Find your people.",
  },
  {
    path: "/signup-business",
    title: "New shop onboarding · IFCDC Barbers",
    description:
      "Bring your barbershop or chair to IFCDC. Create a business presence with your identity, your work, and a path to your chair.",
    heading: "New shop onboarding",
  },
  {
    path: "/about",
    title: "About IFCDC · IFCDC Barbers",
    description:
      "Discipline, detail, and community — a space where precision meets culture. Matte black, liquid gold: the IFCDC signature look.",
    heading: "About IFCDC",
  },
  {
    path: "/styles",
    title: "Styles gallery · IFCDC Barbers",
    description: "Browse the IFCDC style gallery. Explore cuts, finishes, and looks from independent professionals.",
    heading: "Styles",
  },
  {
    path: "/discover",
    title: "Discover styles · IFCDC Barbers",
    description: "Explore styles from IFCDC barbers. Discover work from independent professionals in the community.",
    heading: "Discover",
  },
  {
    path: "/privacy",
    title: "Privacy Policy · IFCDC Barbers",
    description:
      "How IFCDC Barbers App collects and uses account, booking, and payment reference data. We do not sell your personal information.",
    heading: "Privacy Policy",
  },
  {
    path: "/terms",
    title: "Terms and Conditions · IFCDC Barbers",
    description:
      "Terms and Conditions for using IFCDC Barbers App on web and mobile, operated by Imperial Foundation Community Development Center.",
    heading: "Terms and Conditions",
  },
];

const PRIVATE_PREFIXES = [
  "/profile",
  "/messages",
  "/admin",
  "/barber-settings",
  "/dashboard",
  "/subscriptions",
  "/paypal-booking",
  "/confirmation",
  "/forgot-password",
  "/reset-password",
];

const TRANSACTIONAL_EXACT = new Set([
  "/booking",
  "/booking-legacy",
  "/book",
  "/checkout",
  "/payment",
  "/login",
  "/register",
  "/invite",
  "/onboarding/barber",
  "/aura",
  "/website-studio",
  "/phone",
]);

export function normalizePublicPath(pathname) {
  const raw = String(pathname || "/");
  const noQuery = raw.split("?")[0].split("#")[0];
  if (!noQuery || noQuery === "/") return "/";
  return noQuery.replace(/\/+$/, "") || "/";
}

export function canonicalUrlForPath(pathname) {
  const path = normalizePublicPath(pathname);
  if (path === "/") return `${PUBLIC_ORIGIN}/`;
  return `${PUBLIC_ORIGIN}${path}`;
}

export function tenantSiteKey(pathname) {
  const path = normalizePublicPath(pathname);
  if (!path.startsWith("/sites/")) return null;
  const key = path.slice("/sites/".length);
  if (!key || key.includes("/")) return null;
  return key;
}

function isPrivatePath(path) {
  if (TRANSACTIONAL_EXACT.has(path)) return true;
  return PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Per-route tags. Source of truth after JS (DocumentSeo). Do not duplicate
 * these in index.html. Tenant /sites/:key is indexable only when the public
 * snapshot exists (websiteService.publicSite / published IS NOT NULL).
 */
export function seoForPath(pathname, { publishedTenant } = {}) {
  const path = normalizePublicPath(pathname);
  const indexed = INDEXABLE_PUBLIC_PAGES.find((page) => page.path === path);
  if (indexed) {
    return {
      path,
      title: indexed.title,
      description: indexed.description,
      heading: indexed.heading,
      canonical: canonicalUrlForPath(path),
      robots: "index,follow",
      indexable: true,
      setTitle: true,
    };
  }
  const key = tenantSiteKey(path);
  if (key) {
    const published = publishedTenant && String(publishedTenant.key || publishedTenant.site_key) === key;
    if (published) {
      const name = publishedTenant.document?.name || "Business website";
      const intro = String(publishedTenant.document?.intro || "").trim();
      return {
        path,
        title: `${name} · IFCDC Barbers`,
        description: intro || "Independent IFCDC business website.",
        canonical: canonicalUrlForPath(path),
        robots: "index,follow",
        indexable: true,
        setTitle: false,
      };
    }
    return {
      path,
      title: "IFCDC Barbers",
      description: "This business website is not published.",
      canonical: canonicalUrlForPath(path),
      robots: "noindex,nofollow",
      indexable: false,
      setTitle: false,
    };
  }
  return {
    path,
    title: "IFCDC Barbers",
    description: "IFCDC Barbers — independent style and connected community.",
    canonical: canonicalUrlForPath(path),
    robots: "noindex,nofollow",
    indexable: false,
    setTitle: true,
    privateShell: isPrivatePath(path),
  };
}

export function sitemapPaths() {
  return INDEXABLE_PUBLIC_PAGES.map((page) => page.path);
}
