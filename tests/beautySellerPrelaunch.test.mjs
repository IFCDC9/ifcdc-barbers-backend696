import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createBeautyRouter } from '../beautyRoutes.js';
import { detectBeautyPhotoType } from '../beautyProductPhotos.js';

const founder = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const sellerA = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const sellerB = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const customer = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

test('detectBeautyPhotoType accepts PNG and rejects truncated files', () => {
  assert.equal(detectBeautyPhotoType(png), 'image/png');
  assert.equal(detectBeautyPhotoType(Buffer.from('not-an-image')), null);
  assert.equal(detectBeautyPhotoType(Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024)])), null);
});

test('prelaunch seller desk isolates inventory, requires Founder publication, and keeps checkout closed', async () => {
  let revision = 0;
  let catalog = { sellers: [], products: [], sellerApplications: [] };
  const photos = new Map();
  const users = {
    [founder]: { role: 'super_admin', email: 'founder@example.test', account_status: 'active' },
    [sellerA]: { role: 'user', email: 'seller-a@example.test', account_status: 'active' },
    [sellerB]: { role: 'user', email: 'seller-b@example.test', account_status: 'active' },
    [customer]: { role: 'user', email: 'customer@example.test', account_status: 'active' },
  };
  const query = async (sql, args = []) => {
    if (sql.includes('FROM app_users')) return { rows: [users[args[0]] || null].filter(Boolean) };
    if (sql.includes('SELECT revision, catalog')) return { rows: [{ revision, catalog }] };
    if (sql.includes('UPDATE beauty_catalog_state')) {
      if (args[1] !== revision) return { rows: [] };
      catalog = JSON.parse(args[0]);
      revision += 1;
      return { rows: [{ revision }] };
    }
    if (sql.includes('INSERT INTO beauty_product_photos')) {
      photos.set(args[0], { id: args[0], seller_id: args[1], content_type: args[2], bytes: args[3] });
      return { rows: [] };
    }
    if (sql.includes('FROM beauty_product_photos')) {
      const row = photos.get(args[0]);
      return { rows: row ? [row] : [] };
    }
    return { rows: [] };
  };
  const tokens = { founder, sellerA, sellerB, customer };
  const app = express();
  app.use(createBeautyRouter({
    query,
    beautyQuery: query,
    resolveToken: token => tokens[token] ? { id: tokens[token], isSuperAdmin: token === 'founder' } : null,
  }));
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const request = (path, token, init = {}) => fetch(url + path, { ...init, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
  try {
    assert.equal((await request('/api/beauty/checkout-config')).status, 200);
    assert.equal((await (await request('/api/beauty/checkout-config')).json()).liveCheckoutEnabled, false);

    assert.equal((await request('/api/beauty/seller-applications', 'sellerA', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ businessName: 'North Chair', notes: 'Newark pickup' }) })).status, 201);
    assert.equal((await request('/api/beauty/seller-applications', 'sellerB', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ businessName: 'South Chair', notes: 'Jersey City pickup' }) })).status, 201);
    assert.equal((await request('/api/beauty/seller/desk', 'sellerA')).status, 403);

    const admin = await (await request('/api/beauty/admin/catalog', 'founder')).json();
    for (const application of admin.sellerApplications) {
      assert.equal((await request(`/api/beauty/admin/seller-applications/${application.id}/accepted`, 'founder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 200);
    }
    const accepted = await (await request('/api/beauty/admin/catalog', 'founder')).json();
    const approved = {
      revision: accepted.revision,
      sellers: accepted.sellers.map(seller => ({ ...seller, status: 'approved' })),
      products: accepted.products,
      sellerApplications: accepted.sellerApplications,
    };
    assert.equal((await request('/api/beauty/admin/catalog', 'founder', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(approved) })).status, 200);

    const deskA = await (await request('/api/beauty/seller/desk', 'sellerA')).json();
    const deskB = await (await request('/api/beauty/seller/desk', 'sellerB')).json();
    assert.equal(deskA.seller.name, 'North Chair');
    assert.equal(deskB.seller.name, 'South Chair');
    assert.equal((await request('/api/beauty/seller/desk', 'customer')).status, 403);
    assert.equal((await request('/api/beauty/admin/catalog', 'sellerA')).status, 403);

    const photoBody = new FormData();
    photoBody.append('photo', new Blob([png], { type: 'image/png' }), 'chair.png');
    const uploaded = await request('/api/beauty/seller/photos', 'sellerA', { method: 'POST', body: photoBody });
    assert.equal(uploaded.status, 201);
    const photo = await uploaded.json();
    assert.match(photo.imageUrl, /^\/api\/beauty\/photos\//);
    const photoGet = await request(photo.imageUrl);
    assert.equal(photoGet.status, 200);
    assert.equal(photoGet.headers.get('content-type'), 'image/png');

    const oversizedBody = new FormData();
    oversizedBody.append('photo', new Blob([Buffer.concat([png, Buffer.alloc((2 * 1024 * 1024) + 1)])], { type: 'image/png' }), 'huge.png');
    assert.equal((await request('/api/beauty/seller/photos', 'sellerA', { method: 'POST', body: oversizedBody })).status, 400);

    const productA = {
      id: 'product_north_oil', sellerId: deskA.seller.id, name: 'Clipper oil', brand: 'North Chair', category: 'Hair care',
      priceCents: 1500, stock: 4, fulfillment: ['pickup'], pickupLocation: 'Newark pickup desk', status: 'published',
      revenueModel: 'resale', imageUrl: photo.imageUrl,
    };
    const savedA = await request('/api/beauty/seller/products', 'sellerA', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: deskA.revision, products: [productA] }) });
    assert.equal(savedA.status, 200);
    assert.equal((await savedA.json()).products[0].status, 'draft');
    assert.equal((await (await request('/api/beauty/catalog')).json()).products.length, 0);

    const hijack = await request('/api/beauty/seller/products', 'sellerB', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: (await (await request('/api/beauty/seller/desk', 'sellerB')).json()).revision, products: [{ ...productA, sellerId: deskA.seller.id }] }) });
    assert.equal(hijack.status, 403);

    const founderCatalog = await (await request('/api/beauty/admin/catalog', 'founder')).json();
    const published = {
      revision: founderCatalog.revision,
      sellers: founderCatalog.sellers,
      products: founderCatalog.products.map(product => product.id === 'product_north_oil' ? { ...product, status: 'published' } : product),
      sellerApplications: founderCatalog.sellerApplications,
    };
    assert.equal((await request('/api/beauty/admin/catalog', 'founder', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(published) })).status, 200);
    const storefront = await (await request('/api/beauty/catalog')).json();
    assert.equal(storefront.products.length, 0);
    assert.equal(storefront.comingSoon, true);
    assert.equal(storefront.checkoutEnabled, false);
    const publishedAdmin = await (await request('/api/beauty/admin/catalog', 'founder')).json();
    assert.equal(publishedAdmin.products.some((product) => product.name === 'Clipper oil' && product.status === 'published'), true);

    const stale = await request('/api/beauty/seller/products', 'sellerA', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: deskA.revision, products: [productA] }) });
    assert.equal(stale.status, 409);

    const sellerRevenue = await (await request('/api/beauty/seller/revenue', 'sellerA')).json();
    assert.equal(sellerRevenue.sellerSubscriptionFeeCents, 0);
    const founderRevenue = await (await request('/api/beauty/admin/revenue', 'founder')).json();
    assert.equal(founderRevenue.buyerPlatformFeeCents, 0);
    assert.equal(founderRevenue.sellerCommissionCents, 0);
    assert.equal((await request('/api/beauty/admin/revenue', 'sellerA')).status, 403);
    assert.equal((await (await request('/api/beauty/checkout-config')).json()).liveCheckoutEnabled, false);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
