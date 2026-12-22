/**
 * Founder-controlled public website publication policy.
 * Registration, activation, and profile updates never publish an account.
 * Public listings require a verified allowlisted account ID.
 */

export const FOUNDER_PUBLICATION_LOCK = true;
export const BEAUTY_PUBLIC_STOREFRONT_MODE = "coming_soon";

/** Verified production account currently authorized for the corporate website. */
export const PUBLIC_PROFESSIONAL_ALLOWLIST = Object.freeze([
  Object.freeze({
    id: "3df86e72-8999-4633-bca7-2274b57b5b4f",
    name: "IFCDC Barbers",
  }),
]);

const ALLOWED_IDS = new Set(PUBLIC_PROFESSIONAL_ALLOWLIST.map((row) => row.id.toLowerCase()));
const ALLOWED_NAMES = new Set(PUBLIC_PROFESSIONAL_ALLOWLIST.map((row) => row.name.trim().toLowerCase()));

export function normalizePublicName(value) {
  return String(value || "").trim().toLowerCase();
}

export function isAllowlistedPublicProfessionalId(id) {
  const key = String(id || "").trim().toLowerCase();
  return Boolean(key) && ALLOWED_IDS.has(key);
}

export function isAllowlistedPublicProfessionalName(name) {
  return ALLOWED_NAMES.has(normalizePublicName(name));
}

export function isPublicProfessionalVisible(row) {
  if (!FOUNDER_PUBLICATION_LOCK) return true;
  if (!row || typeof row !== "object") {
    return isAllowlistedPublicProfessionalName(row);
  }
  const id = row.id ?? row.barberId ?? row.barber_id;
  if (id != null && String(id).trim() !== "") {
    return isAllowlistedPublicProfessionalId(id);
  }
  return isAllowlistedPublicProfessionalName(row.name ?? row.barberName ?? row.barber_name);
}

export function filterPublicProfessionals(rows) {
  if (!Array.isArray(rows)) return [];
  if (!FOUNDER_PUBLICATION_LOCK) return rows;
  return rows.filter((row) => isPublicProfessionalVisible(row));
}

export function filterPublicProfessionalNames(names) {
  if (!Array.isArray(names)) return [];
  if (!FOUNDER_PUBLICATION_LOCK) return names;
  return names.filter((name) => isAllowlistedPublicProfessionalName(name));
}

export function isPublicWebsiteSubjectVisible(kind, subjectId) {
  if (!FOUNDER_PUBLICATION_LOCK) return true;
  if (kind === "platform") return true;
  if (kind === "barber") return isAllowlistedPublicProfessionalId(subjectId);
  return false;
}

export function beautyPublicCatalogLocked() {
  return FOUNDER_PUBLICATION_LOCK && BEAUTY_PUBLIC_STOREFRONT_MODE === "coming_soon";
}

export function lockedPublicBeautyCatalog() {
  return {
    products: [],
    sellers: [],
    checkoutEnabled: false,
    sellerSubscriptionFeeCents: 0,
    comingSoon: true,
    publicStorefront: "coming_soon",
  };
}
