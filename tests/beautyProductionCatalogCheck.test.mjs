import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectBeautyProductionCatalog, beautyProductionPricingContract } from '../beautyProductionCatalogCheck.js';

const empty = JSON.parse(readFileSync(new URL('../docs/beauty-production-catalog-intake.json', import.meta.url), 'utf8'));
const approvedSeller = { id: 'seller_real', name: 'North Chair Supply', status: 'approved' };
const draftProduct = {
  id: 'product_oil',
  sellerId: 'seller_real',
  name: 'Clipper oil',
  brand: 'North Chair',
  status: 'draft',
  category: 'Clippers & trimmers',
  priceCents: 1299,
  stock: 4,
  fulfillment: ['pickup'],
  pickupLocation: 'Founder pickup desk',
  revenueModel: 'resale',
};

test('approved pricing remains a $2.50 buyer fee and 5 percent seller commission', () => {
  assert.deepEqual(beautyProductionPricingContract(), {
    pricingPolicy: 'buyer_fee_seller_commission_v1',
    buyerPlatformFeeCents: 250,
    sellerCommissionBps: 500,
  });
});

test('empty production intake is valid and contains no sandbox stock', () => {
  const report = inspectBeautyProductionCatalog(empty);
  assert.equal(report.ok, true);
  assert.equal(report.productCount, 0);
  assert.equal(report.sellerCount, 0);
});

test('sandbox test products and fee changes are rejected', () => {
  const sandbox = inspectBeautyProductionCatalog({
    sellers: [{ id: 'seller_sandbox', name: 'IFCDC Sandbox Test Seller', status: 'approved' }],
    products: [{
      ...draftProduct,
      id: 'product_sandbox',
      sellerId: 'seller_sandbox',
      name: 'Sandbox Test Product',
      status: 'published',
      pickupLocation: 'Sandbox test location — no real pickup',
    }],
  });
  assert.equal(sandbox.ok, false);
  assert.ok(sandbox.blockers.includes('sandbox_seller_present'));
  assert.ok(sandbox.blockers.includes('sandbox_product_present'));

  const feeChange = inspectBeautyProductionCatalog({
    ...empty,
    buyerPlatformFeeCents: 150,
    sellerCommissionBps: 200,
  });
  assert.equal(feeChange.ok, false);
  assert.ok(feeChange.blockers.includes('buyer_fee_mismatch'));
  assert.ok(feeChange.blockers.includes('seller_commission_mismatch'));
});

test('published production products require pickup and an approved seller', () => {
  const published = inspectBeautyProductionCatalog({
    sellers: [approvedSeller],
    products: [{ ...draftProduct, status: 'published' }],
  });
  assert.equal(published.ok, true);
  assert.equal(published.publishedCount, 1);

  const shippingOnly = inspectBeautyProductionCatalog({
    sellers: [approvedSeller],
    products: [{ ...draftProduct, status: 'published', fulfillment: ['shipping'], pickupLocation: '' }],
  });
  assert.equal(shippingOnly.ok, false);
  assert.ok(shippingOnly.blockers.includes('published_product_missing_pickup'));
});
