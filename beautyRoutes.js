import {D8UI_RENDER_SERVICE_ID} from './beautySandboxClientServe.js';
import {createBeautyCustomerSandboxRouter} from './beautyCustomerSandboxRoutes.js';
import { createSandboxWebhookRouter } from './beautySandboxWebhooks.js';
import { createSandboxCheckoutRouter } from './beautySandboxCheckoutRoutes.js';
import { createBeautySellerPaymentStore, publicBeautyPaymentConfig, createBeautyPayPalProvider, beautyPaymentConfig } from './beautySellerPayments.js';
import { createBeautyOrderDraftStore, publicBeautyDraft } from './beautyOrderDrafts.js';
import { quoteBeautyOrder } from './beautyOrderService.js';
import express from 'express';
import { dbQuery, beautyDbQuery } from './db.js';
import { resolveAuthPayload } from './authRoutes.js';
import { isJwtGlobalSuperScope } from './authPlatformJwt.js';
import { createBeautyCatalogStore, publicBeautyCatalog } from './beautyCatalogService.js';
import { beautyPublicCatalogLocked, lockedPublicBeautyCatalog } from './publicPublicationPolicy.js';
import { beautyCheckoutReadiness, beautyHideSandboxListings, beautyTaxQuote } from './beautyCheckoutGate.js';
import { appendSellerApplication, reviewSellerApplication, summarizeBeautyInventory, summarizeBeautyRevenue } from './beautySellerDesk.js';
import { createBeautySellerRouter } from './beautySellerRoutes.js';
import { createSandboxCheckout, publicSandboxOrder } from './beautySandboxCheckout.js';
import { randomUUID } from 'node:crypto';

export function createBeautyRouter({ query = dbQuery, beautyQuery, resolveToken = resolveAuthPayload,
  isFounder = isJwtGlobalSuperScope, sellerPaymentProvider } = {}) {
  const router = express.Router();
  // Auth stays on the Barbers database. Catalog, drafts, seller accounts, inventory,
  // payments and refunds use the Beauty database, even while live checkout is closed.
  const dataQuery = beautyQuery || (query === dbQuery ? beautyDbQuery : query);
  const store = createBeautyCatalogStore(dataQuery);
  if (String(process.env.RENDER_SERVICE_ID || '').trim() === D8UI_RENDER_SERVICE_ID) {
    dataQuery('ALTER TABLE beauty_sandbox_orders ADD COLUMN IF NOT EXISTS merchandise_returned boolean NOT NULL DEFAULT false')
      .catch((e) => console.warn('[beauty-sandbox] merchandise column', e?.code || 'unavailable'));
  }
  router.use('/api/beauty', (_req, res, next) => {
    res.set('Cache-Control', 'no-store'); next();
  });
  router.use(createSandboxWebhookRouter());
  router.get('/api/beauty/catalog', async (_req, res) => {
    try { res.json(beautyPublicCatalogLocked() ? lockedPublicBeautyCatalog() : publicBeautyCatalog(await store.read(), { hideSandboxListings:beautyHideSandboxListings() })); }
    catch { res.status(503).json({ error:'catalog_unavailable' }); }
  });
  router.post('/api/beauty/seller-applications', express.json({ limit:'8kb' }), async (req, res) => {
    try {
      const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
      const user = match && await resolveToken(match[1]);
      if (!user?.id) return res.status(401).json({ error:'authentication_required' });
      const found = await query('SELECT id, email, account_status FROM app_users WHERE id = $1::uuid LIMIT 1', [user.id]);
      const account = found.rows?.[0];
      if (!account || (account.account_status && account.account_status !== 'active')) {
        return res.status(403).json({ error:'active_account_required' });
      }
      const current = await store.read();
      const next = appendSellerApplication(current, {
        ...req.body,
        contactEmail: String(account.email || req.body?.contactEmail || '').trim(),
      }, `apply_${randomUUID()}`, user.id);
      const saved = await store.save(next, current.revision, user.id);
      if (!saved) return res.status(409).json({ error:'catalog_changed_reload_before_saving' });
      res.status(201).json({ status:'pending', sellerSubscriptionFeeCents:0 });
    } catch (e) {
      if (e.message === 'invalid_seller_application') return res.status(400).json({ error:e.message });
      if (e.message === 'seller_application_pending') return res.status(409).json({ error:e.message });
      res.status(503).json({ error:'seller_application_unavailable' });
    }
  });
  router.use(createBeautySellerRouter({ query, dataQuery, store, resolveToken, sellerPaymentProvider }));
  router.get('/api/beauty/checkout-config', async (_req, res) => {
    try {
      const provider=sellerPaymentProvider || createBeautyPayPalProvider({config:beautyPaymentConfig()});
      const ready=beautyCheckoutReadiness(provider);
      let tax={taxTreatment:'simulated_zero_tax_sandbox_only',taxBps:0,taxRate:'0',taxMilliPercent:0};
      if(ready.live){try{tax=beautyTaxQuote(0,process.env,'live');}catch{tax={taxTreatment:'unconfigured',taxBps:0,taxRate:null,taxMilliPercent:0};}}
      res.json({liveCheckoutEnabled:ready.liveCheckoutEnabled===true,sandbox:ready.mode!=='live',hideSandboxListings:beautyHideSandboxListings(),taxTreatment:tax.taxTreatment,taxBps:Number.isSafeInteger(tax.taxBps)?tax.taxBps:0,taxRate:tax.taxRate||null,taxMilliPercent:Number.isSafeInteger(tax.taxMilliPercent)?tax.taxMilliPercent:0,pickupOnly:true,sellerSubscriptionFeeCents:0,comingSoon:beautyPublicCatalogLocked(),publicStorefront:beautyPublicCatalogLocked()?'coming_soon':'open'});
    } catch { res.status(503).json({ error:'checkout_config_unavailable' }); }
  });
  router.post('/api/beauty/quote', express.json({ limit:'32kb' }), async (req, res) => {
    try {
      const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
      const user = match && await resolveToken(match[1]);
      if (!user?.id) return res.status(401).json({ error:'authentication_required' });
      const found = await query('SELECT id, account_status FROM app_users WHERE id = $1::uuid LIMIT 1', [user.id]);
      const account = found.rows?.[0];
      if (!account || (account.account_status && account.account_status !== 'active')) {
        return res.status(403).json({ error:'active_account_required' });
      }
      res.json({ buyerId:user.id, ...quoteBeautyOrder(await store.read(), req.body?.items) });
    } catch (e) {
      if (e.message === 'Invalid basket') return res.status(400).json({ error:'invalid_basket_or_stock_changed' });
      res.status(503).json({ error:'quote_unavailable' });
    }
  });
  router.use('/api/beauty/customer-sandbox',createBeautyCustomerSandboxRouter({query,resolveToken}));
  const drafts = createBeautyOrderDraftStore(dataQuery);
  router.use('/api/beauty/orders', async (req,res,next) => {
    try {
      const token = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
      const user = token && await resolveToken(token[1]);
      if (!user?.id) return res.status(401).json({error:'authentication_required'});
      const r=await query('SELECT id, account_status FROM app_users WHERE id = $1::uuid LIMIT 1',[user.id]);
      const account=r.rows?.[0];
      if (!account || (account.account_status && account.account_status !== 'active')) return res.status(403).json({error:'active_account_required'});
      req.beautyBuyerId=user.id;next();
    } catch {res.status(503).json({error:'authorization_unavailable'});}
  });
  router.get('/api/beauty/orders', async (req,res) => {
    try {res.json({orders:(await drafts.list(req.beautyBuyerId)).map(publicBeautyDraft)});}
    catch {res.status(503).json({error:'orders_unavailable'});}
  });
  router.get('/api/beauty/orders/:id', async (req,res) => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)) return res.status(404).json({error:'order_not_found'});
    try {
      const order=await drafts.read(req.beautyBuyerId,req.params.id);
      if (!order) return res.status(404).json({error:'order_not_found'});
      res.json({order:publicBeautyDraft(order)});
    } catch {res.status(503).json({error:'orders_unavailable'});}
  });
  router.post('/api/beauty/orders',express.json({limit:'32kb'}),async(req,res)=>{
    try {
      const order=await drafts.create(req.beautyBuyerId,req.body?.requestKey,await store.read(),req.body?.items);
      res.json({order:publicBeautyDraft(order),checkoutEnabled:false});
    } catch(e) {
      if(e.message==='Order key conflict') return res.status(409).json({error:'order_key_conflict'});
      if(e.message.startsWith('Invalid')) return res.status(400).json({error:'invalid_basket_or_stock_changed'});
      res.status(503).json({error:'order_draft_unavailable'});
    }
  });
  router.use('/api/beauty/admin', async (req, res, next) => {
    try {
      const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
      const user = match && await resolveToken(match[1]);
      if (!user?.id) return res.status(401).json({ error:'authentication_required' });
      if (!isFounder(user)) return res.status(403).json({ error:'founder_required' });
      // Recheck current DB role: a stale privileged JWT must not authorize catalog changes.
      const r = await query('SELECT role, account_status FROM app_users WHERE id = $1::uuid LIMIT 1', [user.id]);
      const row = r.rows?.[0];
      if (row?.role !== 'super_admin' || (row.account_status && row.account_status !== 'active')) {
        return res.status(403).json({ error:'founder_required' });
      }
      req.beautyActorId = user.id; next();
    } catch { res.status(503).json({ error:'authorization_unavailable' }); }
  });
  router.get('/api/beauty/admin/catalog', async (_req, res) => {
    try {
      const catalog = await store.read();
      res.json({ ...catalog, inventory:summarizeBeautyInventory(catalog) });
    }
    catch { res.status(503).json({ error:'catalog_unavailable' }); }
  });
  router.post('/api/beauty/admin/seller-applications/:id/:decision', express.json({ limit:'2kb' }), async (req, res) => {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.id) || !['accepted', 'declined'].includes(req.params.decision)) {
      return res.status(404).json({ error:'seller_application_missing' });
    }
    try {
      const current = await store.read();
      const next = reviewSellerApplication(current, req.params.id, req.params.decision);
      const saved = await store.save(next, current.revision, req.beautyActorId);
      if (!saved) return res.status(409).json({ error:'catalog_changed_reload_before_saving' });
      res.json({ ...saved, inventory:summarizeBeautyInventory(saved) });
    } catch (e) {
      if (e.message === 'seller_application_missing') return res.status(404).json({ error:e.message });
      res.status(503).json({ error:'seller_application_unavailable' });
    }
  });
  router.get('/api/beauty/admin/revenue', async (_req, res) => {
    try {
      const checkout = createSandboxCheckout({
        pool: { query: dataQuery, connect: async () => ({ query: dataQuery, release() {} }) },
        provider: sellerPaymentProvider || createBeautyPayPalProvider({ config: beautyPaymentConfig() }),
      });
      const orders = (await checkout.listForFounder({ readable:true })).map(publicSandboxOrder);
      res.json(summarizeBeautyRevenue(orders));
    } catch {
      res.json({ ...summarizeBeautyRevenue([]), available:false });
    }
  });
  router.put('/api/beauty/admin/catalog', express.json({ limit:'2mb' }), async (req, res) => {
    try {
      const current = await store.read();
      const body = { ...req.body, sellerApplications: Array.isArray(req.body?.sellerApplications) ? req.body.sellerApplications : current.sellerApplications };
      const result = await store.save(body, req.body?.revision, req.beautyActorId);
      if (!result) return res.status(409).json({ error:'catalog_changed_reload_before_saving' });
      res.json({ ...result, inventory:summarizeBeautyInventory(result) });
    } catch (e) {
      if (/^Invalid/.test(e.message)) return res.status(400).json({ error:'invalid_catalog' });
      res.status(503).json({ error:'catalog_save_unavailable' });
    }
  });
  const sellerPayments = createBeautySellerPaymentStore(dataQuery,sellerPaymentProvider);
  router.get('/api/beauty/admin/seller-payments/config', (_req,res)=>res.json(publicBeautyPaymentConfig(sellerPayments.config)));
  router.all('/api/beauty/admin/seller-payments/:sellerId/:action', express.json({limit:'2kb'}), async(req,res)=>{
    const {sellerId,action}=req.params;
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(sellerId) || !['status','start','refresh'].includes(action)) return res.status(404).json({error:'seller_not_found'});
    if((action==='status' && req.method!=='GET') || (action!=='status' && req.method!=='POST')) return res.status(405).json({error:'method_not_allowed'});
    try {
      const catalog=await store.read();
      const seller=catalog.sellers.find(s=>s.id===sellerId);
      if(!seller)return res.status(404).json({error:'seller_not_found'});
      if(action!=='status' && seller.status!=='approved')return res.status(409).json({error:'approved_seller_required'});
      if(action==='status')return res.json({connection:await sellerPayments.status(sellerId)});
      if(action==='start')return res.json(await sellerPayments.start(sellerId,req.beautyActorId));
      return res.json({connection:await sellerPayments.refresh(sellerId,req.beautyActorId)});
    }catch(e){
      if(e.code==='seller_payments_not_configured')return res.status(503).json({error:e.code});
      if(e.code==='seller_connection_missing')return res.status(409).json({error:e.code});
      return res.status(503).json({error:'seller_connection_unavailable'});
    }
  });
  router.use('/api/beauty/admin/sandbox-checkout',createSandboxCheckoutRouter());
  return router;
}
