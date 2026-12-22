import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  FOUNDER_PUBLICATION_LOCK,
  PUBLIC_PROFESSIONAL_ALLOWLIST,
  beautyPublicCatalogLocked,
  filterPublicProfessionalNames,
  filterPublicProfessionals,
  isPublicProfessionalVisible,
  isPublicWebsiteSubjectVisible,
  lockedPublicBeautyCatalog,
  resolvePublicProfessionalAccount,
} from "../publicPublicationPolicy.js";

const requireCjs = createRequire(import.meta.url);
const cjsPolicy = requireCjs("../publicPublicationPolicy.cjs");

const ALLOWED_ID = "3df86e72-8999-4633-bca7-2274b57b5b4f";

test("publication lock is on and only IFCDC Barbers is allowlisted", () => {
  assert.equal(FOUNDER_PUBLICATION_LOCK, true);
  assert.equal(PUBLIC_PROFESSIONAL_ALLOWLIST.length, 1);
  assert.equal(PUBLIC_PROFESSIONAL_ALLOWLIST[0].id, ALLOWED_ID);
  assert.equal(PUBLIC_PROFESSIONAL_ALLOWLIST[0].name, "IFCDC Barbers");
});

test("CJS publication policy exports roster filtering", () => {
  assert.equal(typeof cjsPolicy.filterPublicProfessionalNames, "function");
  assert.equal(typeof cjsPolicy.resolvePublicProfessionalAccount, "function");
  assert.deepEqual(cjsPolicy.filterPublicProfessionalNames(["IFCDC Barbers", "FAHREAL"]), []);
});

test("unauthorized public professionals are removed without deleting records", () => {
  const listed = filterPublicProfessionals([
    { id: "2a1fc7a9-cd7f-434e-9e3e-462bf76a41a4", name: "Darryl Jennings" },
    { id: "e5ed83f7-1f73-4abd-8fa8-f2da58104ebe", name: "FAHREAL" },
    { id: ALLOWED_ID, name: "IFCDC Barbers" },
    { id: "7bd82f15-d1a2-4bfd-8830-9cf094a8cc6c", name: "Issac Kaufman" },
    { id: "33b7c637-cf84-402d-b939-972e26805958", name: "Test" },
  ]);
  assert.deepEqual(listed.map((row) => row.name), ["IFCDC Barbers"]);
  assert.equal(isPublicProfessionalVisible({ id: "e5ed83f7-1f73-4abd-8fa8-f2da58104ebe", name: "FAHREAL" }), false);
});

test("publication authorization requires the verified account ID", () => {
  assert.equal(isPublicProfessionalVisible("IFCDC Barbers"), false);
  assert.equal(isPublicProfessionalVisible({ name: "IFCDC Barbers" }), false);
  assert.equal(isPublicProfessionalVisible({ id: ALLOWED_ID, name: "Renamed Shop" }), true);
  assert.equal(
    isPublicProfessionalVisible({ id: "2a1fc7a9-cd7f-434e-9e3e-462bf76a41a4", name: "IFCDC Barbers" }),
    false,
  );
  assert.deepEqual(
    filterPublicProfessionalNames(["Darryl Jennings", "FAHREAL", "IFCDC Barbers", "IFCDC BARBERS"]),
    [],
  );
});

test("legacy name requests resolve to the verified account before public allow", async () => {
  const dbQuery = async (sql, params) => {
    if (String(sql).includes("FROM barbers WHERE id::text")) {
      return { rows: [] };
    }
    if (String(sql).includes("FROM barber_profiles")) {
      return { rows: [{ id: 9, name: "IFCDC Barbers" }] };
    }
    if (String(sql).includes("FROM barbers WHERE lower(trim(name))")) {
      assert.equal(params[0], "IFCDC Barbers");
      return {
        rows: [
          { id: "2a1fc7a9-cd7f-434e-9e3e-462bf76a41a4", name: "IFCDC Barbers" },
          { id: ALLOWED_ID, name: "IFCDC Barbers" },
        ],
      };
    }
    return { rows: [] };
  };

  const byName = await resolvePublicProfessionalAccount(dbQuery, { name: "IFCDC Barbers" });
  assert.equal(byName.id, ALLOWED_ID);
  assert.equal(isPublicProfessionalVisible(byName), true);

  const byLegacyId = await resolvePublicProfessionalAccount(dbQuery, { id: "9" });
  assert.equal(byLegacyId.id, ALLOWED_ID);

  const impersonator = await resolvePublicProfessionalAccount(async (sql) => {
    if (String(sql).includes("FROM barbers WHERE id::text")) {
      return { rows: [{ id: "2a1fc7a9-cd7f-434e-9e3e-462bf76a41a4", name: "IFCDC Barbers" }] };
    }
    return { rows: [] };
  }, { id: "2a1fc7a9-cd7f-434e-9e3e-462bf76a41a4" });
  assert.equal(isPublicProfessionalVisible(impersonator), false);
});

test("new business websites stay unpublished on the corporate directory", () => {
  assert.equal(isPublicWebsiteSubjectVisible("platform", null), true);
  assert.equal(isPublicWebsiteSubjectVisible("barber", ALLOWED_ID), true);
  assert.equal(isPublicWebsiteSubjectVisible("barber", "33b7c637-cf84-402d-b939-972e26805958"), false);
  assert.equal(isPublicWebsiteSubjectVisible("shop", "1"), false);
});

test("public Beauty catalog stays in Coming Soon lock with no purchasable listings", () => {
  assert.equal(beautyPublicCatalogLocked(), true);
  assert.deepEqual(lockedPublicBeautyCatalog(), {
    products: [],
    sellers: [],
    checkoutEnabled: false,
    sellerSubscriptionFeeCents: 0,
    comingSoon: true,
    publicStorefront: "coming_soon",
  });
});
