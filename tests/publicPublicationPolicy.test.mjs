import test from "node:test";
import assert from "node:assert/strict";
import {
  FOUNDER_PUBLICATION_LOCK,
  PUBLIC_PROFESSIONAL_ALLOWLIST,
  beautyPublicCatalogLocked,
  filterPublicProfessionalNames,
  filterPublicProfessionals,
  isPublicProfessionalVisible,
  isPublicWebsiteSubjectVisible,
  lockedPublicBeautyCatalog,
} from "../publicPublicationPolicy.js";

test("publication lock is on and only IFCDC Barbers is allowlisted", () => {
  assert.equal(FOUNDER_PUBLICATION_LOCK, true);
  assert.equal(PUBLIC_PROFESSIONAL_ALLOWLIST.length, 1);
  assert.equal(PUBLIC_PROFESSIONAL_ALLOWLIST[0].id, "3df86e72-8999-4633-bca7-2274b57b5b4f");
  assert.equal(PUBLIC_PROFESSIONAL_ALLOWLIST[0].name, "IFCDC Barbers");
});

test("unauthorized public professionals are removed without deleting records", () => {
  const listed = filterPublicProfessionals([
    { id: "2a1fc7a9-cd7f-434e-9e3e-462bf76a41a4", name: "Darryl Jennings" },
    { id: "e5ed83f7-1f73-4abd-8fa8-f2da58104ebe", name: "FAHREAL" },
    { id: "3df86e72-8999-4633-bca7-2274b57b5b4f", name: "IFCDC Barbers" },
    { id: "7bd82f15-d1a2-4bfd-8830-9cf094a8cc6c", name: "Issac Kaufman" },
    { id: "33b7c637-cf84-402d-b939-972e26805958", name: "Test" },
  ]);
  assert.deepEqual(listed.map((row) => row.name), ["IFCDC Barbers"]);
  assert.equal(isPublicProfessionalVisible({ id: "e5ed83f7-1f73-4abd-8fa8-f2da58104ebe", name: "FAHREAL" }), false);
});

test("roster names keep only the approved public professional", () => {
  assert.deepEqual(
    filterPublicProfessionalNames(["Darryl Jennings", "FAHREAL", "IFCDC Barbers", "IFCDC BARBERS", "Issac Kaufman", "Marcus Reed", "Test"]),
    ["IFCDC Barbers", "IFCDC BARBERS"],
  );
});

test("new business websites stay unpublished on the corporate directory", () => {
  assert.equal(isPublicWebsiteSubjectVisible("platform", null), true);
  assert.equal(isPublicWebsiteSubjectVisible("barber", "3df86e72-8999-4633-bca7-2274b57b5b4f"), true);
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
