import { BEAUTY_COMMISSION_BPS, BEAUTY_PLATFORM_FEE_CENTS, BEAUTY_PRICING_POLICY } from './client/src/lib/beautyOrderPricing.js';

const email = value => typeof value === 'string' && value.trim().length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const text = (value, max = 200) => typeof value === 'string' && value.trim() && value.trim().length <= max;

export function beautySellerCommercialTerms() {
  return {
    pricingPolicy: BEAUTY_PRICING_POLICY,
    buyerPlatformFeeCents: BEAUTY_PLATFORM_FEE_CENTS,
    sellerCommissionBps: BEAUTY_COMMISSION_BPS,
    sellerSubscriptionFeeCents: 0,
  };
}

export function normalizeSellerApplication(input) {
  if (!input || !text(input.businessName) || !email(input.contactEmail)) {
    throw new Error('invalid_seller_application');
  }
  const notes = String(input.notes || '').trim();
  if (notes.length > 500) throw new Error('invalid_seller_application');
  return {
    businessName: input.businessName.trim(),
    contactEmail: input.contactEmail.trim().toLowerCase(),
    notes,
  };
}

const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function appendSellerApplication(catalog, input, id, ownerUserId) {
  const application = {
    id,
    ...normalizeSellerApplication(input),
    status: 'pending',
    ...(uuid(ownerUserId) ? { ownerUserId: ownerUserId.toLowerCase() } : {}),
  };
  const sellerApplications = [...(catalog.sellerApplications || [])];
  if (sellerApplications.some(item => item.contactEmail === application.contactEmail && item.status === 'pending')) {
    throw new Error('seller_application_pending');
  }
  sellerApplications.push(application);
  return { ...catalog, sellerApplications };
}

export function reviewSellerApplication(catalog, applicationId, decision) {
  if (!['accepted', 'declined'].includes(decision)) throw new Error('invalid_seller_application');
  const applications = catalog.sellerApplications || [];
  const current = applications.find(item => item.id === applicationId);
  if (!current) throw new Error('seller_application_missing');
  const sellerApplications = applications.map(item => item.id === applicationId ? { ...item, status: decision } : item);
  if (decision !== 'accepted') return { ...catalog, sellerApplications };
  const sellerId = `seller_${applicationId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)}`;
  const sellers = catalog.sellers.some(seller => seller.id === sellerId)
    ? catalog.sellers.map(seller => seller.id === sellerId && current.ownerUserId && !seller.ownerUserId
      ? { ...seller, ownerUserId: current.ownerUserId }
      : seller)
    : [...catalog.sellers, { id: sellerId, name: current.businessName, status: 'pending', ...(current.ownerUserId ? { ownerUserId: current.ownerUserId } : {}) }];
  return { ...catalog, sellers, sellerApplications };
}

export function findSellerForUser(catalog, userId) {
  if (!uuid(userId)) return null;
  const owner = userId.toLowerCase();
  return (catalog.sellers || []).find(seller => seller.ownerUserId === owner) || null;
}

export function sellerDeskCatalog(catalog, sellerId) {
  const seller = (catalog.sellers || []).find(item => item.id === sellerId);
  if (!seller) throw new Error('seller_not_found');
  return {
    revision: catalog.revision,
    seller: { id: seller.id, name: seller.name, status: seller.status },
    products: (catalog.products || []).filter(product => product.sellerId === sellerId),
    application: (catalog.sellerApplications || []).find(application => application.ownerUserId && application.ownerUserId === seller.ownerUserId) || null,
    sellerSubscriptionFeeCents: 0,
    checkoutEnabled: false,
  };
}

export function applySellerProductUpdates(catalog, sellerId, products) {
  const seller = (catalog.sellers || []).find(item => item.id === sellerId);
  if (!seller) throw new Error('seller_not_found');
  if (seller.status === 'suspended') throw new Error('seller_suspended');
  if (!Array.isArray(products) || products.length > 200) throw new Error('invalid_seller_products');
  const others = (catalog.products || []).filter(product => product.sellerId !== sellerId);
  const nextProducts = products.map(product => {
    if (!product || product.sellerId && product.sellerId !== sellerId) throw new Error('seller_isolation_violation');
    const status = product.status === 'archived' ? 'archived' : 'draft';
    return { ...product, sellerId, status, revenueModel: product.revenueModel === 'commission' ? 'commission' : 'resale' };
  });
  return { ...catalog, products: [...others, ...nextProducts] };
}

export function summarizeSellerRevenue(orders, sellerId) {
  const summary = summarizeBeautyRevenue(orders);
  const seller = summary.sellers.find(row => row.sellerId === sellerId) || {
    sellerId, grossSalesCents: 0, commissionCents: 0, processingFeeCents: 0, netCents: 0, orderCount: 0,
  };
  return {
    ...beautySellerCommercialTerms(),
    seller,
    paidOrderCount: seller.orderCount,
  };
}

export function summarizeBeautyRevenue(orders = []) {
  const paid = orders.filter(order => order.status === 'paid');
  const refunded = paid.filter(order => order.refundStatus === 'completed');
  const sum = (rows, pick) => rows.reduce((total, row) => total + (Number.isSafeInteger(pick(row)) ? pick(row) : 0), 0);
  const sellers = new Map();
  for (const order of paid) {
    for (const row of order.settlement || []) {
      const current = sellers.get(row.sellerId) || {
        sellerId: row.sellerId,
        grossSalesCents: 0,
        commissionCents: 0,
        processingFeeCents: 0,
        netCents: 0,
        orderCount: 0,
      };
      current.grossSalesCents += Number.isSafeInteger(row.grossSalesCents) ? row.grossSalesCents : 0;
      current.commissionCents += Number.isSafeInteger(row.commissionCents) ? row.commissionCents : 0;
      current.processingFeeCents += Number.isSafeInteger(row.processingFeeCents) ? row.processingFeeCents : 0;
      current.netCents += Number.isSafeInteger(row.netCents) ? row.netCents : 0;
      current.orderCount += 1;
      sellers.set(row.sellerId, current);
    }
  }
  return {
    ...beautySellerCommercialTerms(),
    orderCount: orders.length,
    paidOrderCount: paid.length,
    refundedOrderCount: refunded.length,
    productSalesCents: sum(paid, order => order.quote?.subtotalCents),
    buyerPlatformFeeCents: sum(paid, order => order.quote?.platformFeeCents),
    sellerCommissionCents: sum(paid, order => order.quote?.commissionCents),
    taxCents: sum(paid, order => order.quote?.taxCents),
    capturedCents: sum(paid, order => order.quote?.totalCents ?? order.quote?.totalBeforeTaxShippingCents),
    sellers: [...sellers.values()],
  };
}

export function summarizeBeautyInventory(catalog) {
  const products = catalog?.products || [];
  return {
    sellerCount: (catalog?.sellers || []).length,
    pendingSellerCount: (catalog?.sellers || []).filter(seller => seller.status === 'pending').length,
    pendingApplicationCount: (catalog?.sellerApplications || []).filter(application => application.status === 'pending').length,
    productCount: products.length,
    publishedCount: products.filter(product => product.status === 'published').length,
    draftCount: products.filter(product => product.status === 'draft').length,
    unitsInStock: products.reduce((total, product) => total + (Number.isSafeInteger(product.stock) ? product.stock : 0), 0),
    outOfStockCount: products.filter(product => product.stock === 0).length,
    pickupReadyCount: products.filter(product => product.status === 'published' && product.fulfillment?.includes('pickup') && product.pickupLocation).length,
  };
}
