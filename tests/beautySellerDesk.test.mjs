import test from 'node:test';
import assert from 'node:assert/strict';
import { appendSellerApplication, applySellerProductUpdates, beautySellerCommercialTerms, findSellerForUser, reviewSellerApplication, sellerDeskCatalog, summarizeBeautyInventory, summarizeBeautyRevenue, summarizeSellerRevenue } from '../beautySellerDesk.js';
import { validateBeautyCatalog, publicBeautyCatalog } from '../beautyCatalogService.js';
import { isBeautySandboxListing, visibleBeautyStorefrontProducts } from '../client/src/lib/beautyCatalog.js';

test('seller commercial terms keep the approved fees and no subscription', () => {
  assert.deepEqual(beautySellerCommercialTerms(), {
    pricingPolicy: 'buyer_fee_seller_commission_v1',
    buyerPlatformFeeCents: 250,
    sellerCommissionBps: 500,
    sellerSubscriptionFeeCents: 0,
  });
});

test('seller applications stay pending until Founder review and never publish products', () => {
  const catalog = validateBeautyCatalog({ sellers: [], products: [] });
  const next = appendSellerApplication(catalog, { businessName: 'North Chair', contactEmail: 'Seller@Example.com', notes: 'Newark pickup' }, 'apply_1');
  assert.equal(next.sellerApplications[0].status, 'pending');
  assert.equal(next.sellers.length, 0);
  const accepted = reviewSellerApplication(next, 'apply_1', 'accepted');
  assert.equal(accepted.sellers[0].status, 'pending');
  assert.equal(accepted.products.length, 0);
  assert.equal(publicBeautyCatalog(validateBeautyCatalog(accepted)).products.length, 0);
});

test('inventory and revenue summaries use approved fee fields only', () => {
  const inventory = summarizeBeautyInventory({
    sellers: [{ id: 's1', status: 'pending' }],
    sellerApplications: [{ status: 'pending' }],
    products: [{ status: 'draft', stock: 2, fulfillment: ['pickup'], pickupLocation: 'Desk' }],
  });
  assert.equal(inventory.pendingApplicationCount, 1);
  assert.equal(inventory.unitsInStock, 2);
  const revenue = summarizeBeautyRevenue([{
    status: 'paid',
    refundStatus: 'none',
    quote: { subtotalCents: 1000, platformFeeCents: 250, commissionCents: 50, taxCents: 0, totalBeforeTaxShippingCents: 1250 },
    settlement: [{ sellerId: 's1', grossSalesCents: 1000, commissionCents: 50, processingFeeCents: 93, netCents: 857 }],
  }]);
  assert.equal(revenue.buyerPlatformFeeCents, 250);
  assert.equal(revenue.sellerCommissionCents, 50);
  assert.equal(revenue.sellerSubscriptionFeeCents, 0);
  assert.equal(revenue.sellers[0].netCents, 857);
});

test('production storefront can hide sandbox listings without inventing products', () => {
  const products = [
    { id: 'real', name: 'Clipper oil', brand: 'North Chair', seller: 'North Chair', pickupLocation: 'Founder desk' },
    { id: 'sandbox', name: 'Sandbox Test Product', brand: 'IFCDC Test', seller: 'IFCDC Sandbox Test Seller', pickupLocation: 'Sandbox test location — no real pickup' },
  ];
  assert.equal(isBeautySandboxListing(products[1]), true);
  assert.deepEqual(visibleBeautyStorefrontProducts(products, { hideSandboxListings: true }).map(product => product.id), ['real']);
});

test('accepted sellers stay isolated and cannot publish their own products', () => {
  const owner = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const other = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  let catalog = validateBeautyCatalog({ sellers: [], products: [] });
  catalog = appendSellerApplication(catalog, { businessName: 'North Chair', contactEmail: 'seller@example.com', notes: 'Newark pickup' }, 'apply_1', owner);
  catalog = reviewSellerApplication(catalog, 'apply_1', 'accepted');
  catalog = validateBeautyCatalog({
    ...catalog,
    sellers: [
      { ...catalog.sellers[0], status: 'approved' },
      { id: 'seller_other', name: 'Other Brand', status: 'approved', ownerUserId: other },
    ],
    products: [{
      id: 'other_oil', sellerId: 'seller_other', name: 'Other oil', brand: 'Other', category: 'Hair care',
      priceCents: 1200, stock: 2, fulfillment: ['pickup'], pickupLocation: 'Other desk', status: 'draft', revenueModel: 'resale',
    }],
  });
  assert.equal(findSellerForUser(catalog, owner).id, catalog.sellers[0].id);
  const desk = sellerDeskCatalog(catalog, catalog.sellers[0].id);
  assert.equal(desk.products.length, 0);
  assert.equal(desk.sellerSubscriptionFeeCents, 0);
  const updated = applySellerProductUpdates(catalog, catalog.sellers[0].id, [{
    id: 'oil', sellerId: catalog.sellers[0].id, name: 'Clipper oil', brand: 'North Chair', category: 'Hair care',
    priceCents: 1500, stock: 4, fulfillment: ['pickup'], pickupLocation: 'Newark desk', status: 'published', revenueModel: 'resale',
  }]);
  assert.equal(updated.products.find(product => product.id === 'oil').status, 'draft');
  assert.equal(updated.products.some(product => product.id === 'other_oil'), true);
  assert.throws(() => applySellerProductUpdates(catalog, catalog.sellers[0].id, [{ id: 'hijack', sellerId: 'seller_other', name: 'Nope', brand: 'X', category: 'Hair care', priceCents: 1000, stock: 1, fulfillment: ['pickup'], pickupLocation: 'Desk', status: 'draft', revenueModel: 'resale' }]), /seller_isolation_violation/);
  const revenue = summarizeSellerRevenue([{
    status: 'paid',
    quote: { subtotalCents: 1000, platformFeeCents: 250, commissionCents: 50, taxCents: 0, totalBeforeTaxShippingCents: 1250 },
    settlement: [
      { sellerId: catalog.sellers[0].id, grossSalesCents: 1000, commissionCents: 50, processingFeeCents: 93, netCents: 857 },
      { sellerId: 'seller_other', grossSalesCents: 800, commissionCents: 40, processingFeeCents: 70, netCents: 690 },
    ],
  }], catalog.sellers[0].id);
  assert.equal(revenue.seller.netCents, 857);
  assert.equal(revenue.sellerSubscriptionFeeCents, 0);
});
