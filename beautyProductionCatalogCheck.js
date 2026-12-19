import { validateBeautyCatalog } from './beautyCatalogService.js';
import { BEAUTY_COMMISSION_BPS, BEAUTY_PLATFORM_FEE_CENTS, BEAUTY_PRICING_POLICY } from './client/src/lib/beautyOrderPricing.js';

const SANDBOX_MARKERS = [
  /sandbox test/i,
  /customer checkout test/i,
  /ifcdc sandbox test/i,
  /no real pickup/i,
];

const textHasSandboxMarker = (value) => SANDBOX_MARKERS.some((pattern) => pattern.test(String(value || '')));

export function beautyProductionPricingContract() {
  return {
    pricingPolicy: BEAUTY_PRICING_POLICY,
    buyerPlatformFeeCents: BEAUTY_PLATFORM_FEE_CENTS,
    sellerCommissionBps: BEAUTY_COMMISSION_BPS,
  };
}

export function inspectBeautyProductionCatalog(input) {
  const pricing = beautyProductionPricingContract();
  const blockers = [];
  if (input?.pricingPolicy && input.pricingPolicy !== pricing.pricingPolicy) {
    blockers.push('pricing_policy_mismatch');
  }
  if (input?.buyerPlatformFeeCents != null && input.buyerPlatformFeeCents !== pricing.buyerPlatformFeeCents) {
    blockers.push('buyer_fee_mismatch');
  }
  if (input?.sellerCommissionBps != null && input.sellerCommissionBps !== pricing.sellerCommissionBps) {
    blockers.push('seller_commission_mismatch');
  }

  let catalog;
  try {
    catalog = validateBeautyCatalog({
      sellers: Array.isArray(input?.sellers) ? input.sellers : [],
      products: Array.isArray(input?.products) ? input.products : [],
    });
  } catch {
    return {
      ok: false,
      pricing,
      sellerCount: 0,
      productCount: 0,
      publishedCount: 0,
      draftCount: 0,
      approvedSellerCount: 0,
      blockers: [...blockers, 'invalid_catalog'],
    };
  }

  for (const seller of catalog.sellers) {
    if (textHasSandboxMarker(seller.name) || textHasSandboxMarker(seller.id)) {
      blockers.push('sandbox_seller_present');
      break;
    }
  }
  for (const product of catalog.products) {
    if (
      textHasSandboxMarker(product.name) ||
      textHasSandboxMarker(product.brand) ||
      textHasSandboxMarker(product.pickupLocation) ||
      textHasSandboxMarker(product.id)
    ) {
      blockers.push('sandbox_product_present');
      break;
    }
  }
  for (const product of catalog.products) {
    if (product.status === 'published' && !product.fulfillment.includes('pickup')) {
      blockers.push('published_product_missing_pickup');
      break;
    }
  }
  for (const product of catalog.products) {
    if (product.status === 'published' && !String(product.pickupLocation || '').trim()) {
      blockers.push('published_product_missing_pickup_location');
      break;
    }
  }

  return {
    ok: blockers.length === 0,
    pricing,
    sellerCount: catalog.sellers.length,
    productCount: catalog.products.length,
    publishedCount: catalog.products.filter((product) => product.status === 'published').length,
    draftCount: catalog.products.filter((product) => product.status === 'draft').length,
    approvedSellerCount: catalog.sellers.filter((seller) => seller.status === 'approved').length,
    blockers,
  };
}
