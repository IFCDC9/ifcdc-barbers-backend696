import express from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { applySellerProductUpdates, findSellerForUser, sellerDeskCatalog, summarizeSellerRevenue } from './beautySellerDesk.js';
import { createBeautyPhotoStore, detectBeautyPhotoType } from './beautyProductPhotos.js';
import { createSandboxCheckout, publicSandboxOrder } from './beautySandboxCheckout.js';
import { createBeautyPayPalProvider, beautyPaymentConfig } from './beautySellerPayments.js';
import { validateBeautyCatalog } from './beautyCatalogService.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

export function createBeautySellerRouter({
  query,
  dataQuery,
  store,
  resolveToken,
  photoStore,
  sellerPaymentProvider,
} = {}) {
  const router = express.Router();
  const photos = photoStore || createBeautyPhotoStore(dataQuery);

  router.get('/api/beauty/photos/:id', async (req, res) => {
    try {
      const photo = await photos.read(req.params.id);
      if (!photo) return res.status(404).json({ error: 'photo_not_found' });
      res.set('Content-Type', photo.content_type || photo.contentType);
      res.set('Cache-Control', 'public, max-age=300');
      return res.send(photo.bytes);
    } catch {
      return res.status(503).json({ error: 'photo_unavailable' });
    }
  });

  router.use('/api/beauty/seller', async (req, res, next) => {
    try {
      const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
      const user = match && await resolveToken(match[1]);
      if (!user?.id) return res.status(401).json({ error: 'authentication_required' });
      const found = await query('SELECT id, email, account_status FROM app_users WHERE id = $1::uuid LIMIT 1', [user.id]);
      const account = found.rows?.[0];
      if (!account || (account.account_status && account.account_status !== 'active')) {
        return res.status(403).json({ error: 'active_account_required' });
      }
      req.beautySellerUser = { id: user.id, email: String(account.email || '').trim().toLowerCase() };
      next();
    } catch {
      res.status(503).json({ error: 'authorization_unavailable' });
    }
  });

  async function requireOwnedSeller(req, res) {
    const catalog = await store.read();
    const seller = findSellerForUser(catalog, req.beautySellerUser.id);
    if (!seller) {
      res.status(403).json({ error: 'seller_desk_unavailable' });
      return null;
    }
    return { catalog, seller };
  }

  router.get('/api/beauty/seller/desk', async (req, res) => {
    try {
      const owned = await requireOwnedSeller(req, res);
      if (!owned) return;
      res.json(sellerDeskCatalog(owned.catalog, owned.seller.id));
    } catch {
      res.status(503).json({ error: 'seller_desk_unavailable' });
    }
  });

  router.put('/api/beauty/seller/products', express.json({ limit: '1mb' }), async (req, res) => {
    try {
      const owned = await requireOwnedSeller(req, res);
      if (!owned) return;
      if (req.body?.revision !== owned.catalog.revision) {
        return res.status(409).json({ error: 'catalog_changed_reload_before_saving' });
      }
      const next = applySellerProductUpdates(owned.catalog, owned.seller.id, req.body?.products);
      const saved = await store.save(validateBeautyCatalog(next), owned.catalog.revision, req.beautySellerUser.id);
      if (!saved) return res.status(409).json({ error: 'catalog_changed_reload_before_saving' });
      res.json(sellerDeskCatalog(saved, owned.seller.id));
    } catch (e) {
      if (['seller_isolation_violation', 'invalid_seller_products', 'seller_suspended'].includes(e.message) || /^Invalid/.test(e.message)) {
        return res.status(e.message === 'seller_isolation_violation' ? 403 : 400).json({ error: e.message === 'seller_isolation_violation' ? e.message : 'invalid_seller_products' });
      }
      res.status(503).json({ error: 'seller_inventory_unavailable' });
    }
  });

  router.post('/api/beauty/seller/photos', (req, res, next) => {
    upload.single('photo')(req, res, (error) => {
      if (error) return res.status(400).json({ error: 'invalid_product_photo' });
      next();
    });
  }, async (req, res) => {
    try {
      const owned = await requireOwnedSeller(req, res);
      if (!owned) return;
      const contentType = detectBeautyPhotoType(req.file?.buffer);
      if (!contentType) return res.status(400).json({ error: 'invalid_product_photo' });
      const saved = await photos.save({
        id: randomUUID(),
        sellerId: owned.seller.id,
        contentType,
        bytes: req.file.buffer,
        actorId: req.beautySellerUser.id,
      });
      res.status(201).json(saved);
    } catch {
      res.status(503).json({ error: 'photo_upload_unavailable' });
    }
  });

  router.get('/api/beauty/seller/revenue', async (req, res) => {
    try {
      const owned = await requireOwnedSeller(req, res);
      if (!owned) return;
      const checkout = createSandboxCheckout({
        pool: { query: dataQuery, connect: async () => ({ query: dataQuery, release() {} }) },
        provider: sellerPaymentProvider || createBeautyPayPalProvider({ config: beautyPaymentConfig() }),
      });
      const orders = (await checkout.listForFounder({ readable: true })).map(publicSandboxOrder);
      res.json(summarizeSellerRevenue(orders, owned.seller.id));
    } catch {
      res.json({ ...summarizeSellerRevenue([], 'unknown'), available: false });
    }
  });

  return router;
}
