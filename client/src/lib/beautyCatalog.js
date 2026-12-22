export const BEAUTY_CATEGORIES = [
  'Clippers & trimmers', 'Blades & accessories', 'Hair care',
  'Beard & shaving', 'Skin & beauty', 'Braids & locs', 'Salon essentials',
];

// Accept only the public contract. Never render wholesale costs or commission terms.
export function readBeautyCatalog(payload) {
  if (!payload || !Array.isArray(payload.products)) throw new Error('Invalid store catalog');
  const seen = new Set();
  return payload.products.map((p) => {
    if (!p || typeof p.id !== 'string' || !p.id || seen.has(p.id) ||
        !['name', 'brand', 'seller'].every(k => typeof p[k] === 'string' && p[k].trim()) ||
        !BEAUTY_CATEGORIES.includes(p.category) ||
        !Number.isSafeInteger(p.priceCents) || p.priceCents <= 0 ||
        !Number.isSafeInteger(p.stock) || p.stock < 0 ||
        !Array.isArray(p.fulfillment) || !p.fulfillment.length ||
        !p.fulfillment.every(f => f === 'pickup' || f === 'shipping') ||
        (p.fulfillment.includes('pickup') && (typeof p.pickupLocation !== 'string' || !p.pickupLocation.trim()))) {
      throw new Error('Invalid store product');
    }
    let imageUrl = '';
    if (p.imageUrl) {
      imageUrl = normalizeBeautyImageUrl(p.imageUrl);
    }
    seen.add(p.id);
    return {
      id:p.id, name:p.name, brand:p.brand, seller:p.seller, category:p.category,
      priceCents:p.priceCents, stock:p.stock, fulfillment:[...new Set(p.fulfillment)],
      pickupLocation:p.pickupLocation || '', independentBrand:p.independentBrand === true, imageUrl,
    };
  });
}

export function normalizeBeautyImageUrl(value) {
  const imageUrl = String(value || '').trim();
  if (!imageUrl) return '';
  if (/^\/api\/beauty\/photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imageUrl)) {
    return imageUrl.toLowerCase();
  }
  try {
    const url = new URL(imageUrl);
    if (url.protocol !== 'https:' || url.username || url.password || imageUrl.length > 2000) throw Error();
    return url.href;
  } catch {
    throw new Error('Invalid product image URL');
  }
}

export function isBeautySandboxListing(product) {
  const text = `${product?.name || ''} ${product?.brand || ''} ${product?.seller || ''} ${product?.pickupLocation || ''}`;
  return /sandbox test|customer checkout test|ifcdc sandbox test|no real pickup/i.test(text);
}

export function visibleBeautyStorefrontProducts(products, { hideSandboxListings = false } = {}) {
  return hideSandboxListings ? products.filter(product => !isBeautySandboxListing(product)) : products;
}

export function filterBeautyProducts(products, { query = '', category = 'All', fulfillment = 'all', independentOnly = false }) {
  const text = query.trim().toLocaleLowerCase();
  return products.filter(p => (category === 'All' || p.category === category) &&
    (fulfillment === 'all' || p.fulfillment.includes(fulfillment)) &&
    (!independentOnly || p.independentBrand) &&
    `${p.name} ${p.brand} ${p.seller}`.toLocaleLowerCase().includes(text));
}

export function changeBeautyBag(bag, product, delta) {
  if (!Number.isInteger(delta)) return bag;
  const quantity = Math.min(product.stock, Math.max(0, (bag[product.id] || 0) + delta));
  const next = { ...bag };
  if (quantity) next[product.id] = quantity;
  else delete next[product.id];
  return next;
}

// Some installations return only the key's last segment when a translation is missing.
export function beautyText(t, key, fallback) {
  const fullKey = `web.beauty.${key}`;
  const result = t(fullKey, { defaultValue:fallback });
  return !result || result === key || result === fullKey ? fallback : result;
}
