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
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

export function extractPublicProfessionalId(row) {
  if (row == null) return "";
  if (typeof row !== "object") {
    const raw = String(row).trim();
    return UUID_RE.test(raw) ? raw : "";
  }
  const ownerId = String(row.barberId ?? row.barber_id ?? "").trim();
  if (ownerId) return ownerId;
  return String(row.id ?? "").trim();
}

export function extractPublicOwnerBarberId(row) {
  if (!row || typeof row !== "object") return "";
  return String(row.barberId ?? row.barber_id ?? "").trim();
}

export function isPublicOwnedRecordVisible(row) {
  if (!FOUNDER_PUBLICATION_LOCK) return true;
  return isAllowlistedPublicProfessionalId(extractPublicOwnerBarberId(row));
}

export function filterPublicOwnedRecords(rows) {
  if (!Array.isArray(rows)) return [];
  if (!FOUNDER_PUBLICATION_LOCK) return rows;
  return rows.filter((row) => isPublicOwnedRecordVisible(row));
}

export function isPublicProfessionalVisible(row) {
  if (!FOUNDER_PUBLICATION_LOCK) return true;
  return isAllowlistedPublicProfessionalId(extractPublicProfessionalId(row));
}

export function filterPublicProfessionals(rows) {
  if (!Array.isArray(rows)) return [];
  if (!FOUNDER_PUBLICATION_LOCK) return rows;
  return rows.filter((row) => isPublicProfessionalVisible(row));
}

export function filterPublicProfessionalNames(names) {
  if (!Array.isArray(names)) return [];
  if (!FOUNDER_PUBLICATION_LOCK) return names;
  return [];
}

export function hasAdminPublicationBypass(req) {
  const expectedKey = String(process.env.ADMIN_SECRET || "").trim();
  const adminKey = String(req?.get?.("x-admin-key") || req?.headers?.["x-admin-key"] || "").trim();
  return Boolean(expectedKey) && adminKey === expectedKey;
}

function preferAllowlistedAccount(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const allowed = list.find((row) => isAllowlistedPublicProfessionalId(row?.id));
  return allowed || list[0] || null;
}

async function lookupBarberById(dbQuery, id) {
  const key = String(id || "").trim();
  if (!key) return null;
  const r = await dbQuery(`SELECT id::text AS id, name FROM barbers WHERE id::text = $1 LIMIT 1`, [key]);
  return r.rows?.[0] || null;
}

async function lookupBarbersByName(dbQuery, name) {
  const key = String(name || "").trim();
  if (!key) return [];
  const r = await dbQuery(
    `SELECT id::text AS id, name FROM barbers WHERE lower(trim(name)) = lower(trim($1)) ORDER BY id ASC`,
    [key],
  );
  return r.rows || [];
}

async function lookupBarberBySlug(dbQuery, slug) {
  const key = String(slug || "").trim();
  if (!key) return null;
  try {
    const r = await dbQuery(
      `SELECT id::text AS id, name FROM barbers WHERE lower(public_slug) = lower($1) LIMIT 1`,
      [key],
    );
    return r.rows?.[0] || null;
  } catch {
    return null;
  }
}

async function lookupLegacyProfile(dbQuery, id) {
  const n = Number(id);
  if (!Number.isFinite(n) || n <= 0) return null;
  try {
    const r = await dbQuery(`SELECT id, name FROM barber_profiles WHERE id = $1 LIMIT 1`, [n]);
    return r.rows?.[0] || null;
  } catch {
    return null;
  }
}

/**
 * Resolve a public ID, slug, legacy numeric profile, or display name to a verified barbers row.
 * Name matches prefer the allowlisted account ID when more than one row shares the name.
 */
export async function resolvePublicProfessionalAccount(dbQuery, request = {}) {
  if (typeof dbQuery !== "function") return null;
  const raw = request && typeof request === "object" ? request : { id: request };
  const id = String(raw.id ?? raw.barberId ?? raw.barber_id ?? "").trim();
  const name = String(raw.name ?? raw.barberName ?? raw.barber_name ?? "").trim();
  const slug = String(raw.slug ?? raw.publicSlug ?? raw.public_slug ?? "").trim();

  if (id) {
    const byId = await lookupBarberById(dbQuery, id);
    if (byId) return byId;
    if (UUID_RE.test(id)) return null;
    if (/^\d+$/.test(id)) {
      const legacy = await lookupLegacyProfile(dbQuery, id);
      if (!legacy) return null;
      return lookupBarberById(dbQuery, String(legacy.id));
    }
  }

  if (slug) {
    const bySlug = await lookupBarberBySlug(dbQuery, slug);
    if (bySlug) return bySlug;
  }

  if (name) {
    return preferAllowlistedAccount(await lookupBarbersByName(dbQuery, name));
  }

  if (!id && typeof request === "string") {
    const token = String(request).trim();
    if (!token) return null;
    const byId = await lookupBarberById(dbQuery, token);
    if (byId) return byId;
    const bySlug = await lookupBarberBySlug(dbQuery, token);
    if (bySlug) return bySlug;
    return preferAllowlistedAccount(await lookupBarbersByName(dbQuery, token));
  }

  return null;
}

export async function isResolvedPublicProfessionalVisible(dbQuery, request) {
  if (!FOUNDER_PUBLICATION_LOCK) return true;
  const account = await resolvePublicProfessionalAccount(dbQuery, request);
  return isPublicProfessionalVisible(account);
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
