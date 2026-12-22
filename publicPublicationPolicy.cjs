/**
 * CommonJS mirror of the Founder public publication policy for booking handlers.
 */
const FOUNDER_PUBLICATION_LOCK = true;
const PUBLIC_PROFESSIONAL_ALLOWLIST = Object.freeze([
  Object.freeze({
    id: "3df86e72-8999-4633-bca7-2274b57b5b4f",
    name: "IFCDC Barbers",
  }),
]);
const ALLOWED_IDS = new Set(PUBLIC_PROFESSIONAL_ALLOWLIST.map((row) => row.id.toLowerCase()));
const ALLOWED_NAMES = new Set(PUBLIC_PROFESSIONAL_ALLOWLIST.map((row) => row.name.trim().toLowerCase()));

function isPublicProfessionalVisible(row) {
  if (!FOUNDER_PUBLICATION_LOCK) return true;
  if (!row || typeof row !== "object") {
    return ALLOWED_NAMES.has(String(row || "").trim().toLowerCase());
  }
  const id = String(row.id ?? row.barberId ?? row.barber_id ?? "").trim().toLowerCase();
  if (id) return ALLOWED_IDS.has(id);
  const name = String(row.name ?? row.barberName ?? row.barber_name ?? "").trim().toLowerCase();
  return ALLOWED_NAMES.has(name);
}

function filterPublicProfessionals(rows) {
  if (!Array.isArray(rows)) return [];
  if (!FOUNDER_PUBLICATION_LOCK) return rows;
  return rows.filter((row) => isPublicProfessionalVisible(row));
}

module.exports = {
  FOUNDER_PUBLICATION_LOCK,
  PUBLIC_PROFESSIONAL_ALLOWLIST,
  isPublicProfessionalVisible,
  filterPublicProfessionals,
};
