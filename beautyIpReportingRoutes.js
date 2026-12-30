/**
 * Beauty Supply IP reporting routes.
 * Prepared by IFCDC.
 */
import express from 'express';
import { dbQuery, beautyDbQuery } from './db.js';
import { resolveAuthPayload } from './authRoutes.js';
import { isJwtGlobalSuperScope } from './authPlatformJwt.js';
import { createBeautyCatalogStore } from './beautyCatalogService.js';
import { changeBeautySellerStatus } from './client/src/lib/beautyAdmin.js';
import {
  BEAUTY_IP_NOTIFY_EMAIL,
  BEAUTY_IP_STATUSES,
  adminBeautyIpComplaint,
  categorizeBeautyIpComplaint,
  createBeautyIpCaseRef,
  createBeautyIpRateLimiter,
  createMemoryBeautyIpStore,
  createSqlBeautyIpStore,
  hashBeautyIpClient,
  isBeautyIpCaseRef,
  publicBeautyIpReceipt,
  validateBeautyIpComplaint,
} from './beautyIpReporting.js';

function clientKey(req) {
  // Use the trusted proxy-derived address. Do not honor a client-supplied X-Forwarded-For value.
  return String(req.ip || req.socket?.remoteAddress || 'unknown').trim();
}

function localMemoryStoreEnabled(env = process.env) {
  return String(env.BEAUTY_IP_MEMORY_STORE || '').trim() === '1' && !String(env.RENDER_SERVICE_ID || '').trim();
}

export function createBeautyIpReportingRouter({
  query = dbQuery,
  beautyQuery,
  resolveToken = resolveAuthPayload,
  isFounder = isJwtGlobalSuperScope,
  sendEmail,
  notifyComplaint,
  store,
  catalogStore,
  limiter = createBeautyIpRateLimiter(),
  now = () => new Date(),
} = {}) {
  const router = express.Router();
  const dataQuery = beautyQuery || (query === dbQuery ? beautyDbQuery : query);
  const complaints = store || (localMemoryStoreEnabled() ? createMemoryBeautyIpStore() : createSqlBeautyIpStore(dataQuery));
  const catalog = catalogStore || createBeautyCatalogStore(dataQuery);

  async function requireFounder(req, res, next) {
    try {
      const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
      const user = match && await resolveToken(match[1]);
      if (!user?.id) return res.status(401).json({ error: 'authentication_required' });
      if (!isFounder(user)) return res.status(403).json({ error: 'founder_required' });
      const found = await query('SELECT role, account_status FROM app_users WHERE id = $1::uuid LIMIT 1', [user.id]);
      const row = found.rows?.[0];
      if (row?.role !== 'super_admin' || (row.account_status && row.account_status !== 'active')) {
        return res.status(403).json({ error: 'founder_required' });
      }
      req.beautyActorId = user.id;
      next();
    } catch {
      res.status(503).json({ error: 'authorization_unavailable' });
    }
  }

  async function notify(complaint) {
    if (typeof notifyComplaint === 'function') {
      try {
        const result = await notifyComplaint(complaint);
        return result?.notifyStatus || 'notify_failed';
      } catch {
        return 'notify_failed';
      }
    }
    if (typeof sendEmail !== 'function') return 'notify_unavailable';
    const notice = [
      `Case ${complaint.caseRef}`,
      `Type: ${complaint.complaintType}`,
      `AURA category: ${complaint.auraCategory} (${complaint.auraConfidence})`,
      `AURA note: ${complaint.auraRationale}`,
      `Rights holder: ${complaint.rightsHolder}`,
      `Product: ${complaint.productName || 'not supplied'}`,
      `Seller: ${complaint.sellerName || 'not supplied'}`,
      `Listing: ${complaint.listingUrl || 'not supplied'}`,
      'AURA categorized this complaint and notified the Founder. Enforcement remains with an authorized human administrator.',
      'Reporter contact is stored on the compliance dashboard and is omitted from this notice body.',
    ].join('\n');
    try {
      const result = await sendEmail({
        to: BEAUTY_IP_NOTIFY_EMAIL,
        subject: `IFCDC Beauty IP complaint ${complaint.caseRef}`,
        text: notice,
        html: `<pre>${notice.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]))}</pre>`,
      });
      return result?.error ? 'notify_failed' : 'notified';
    } catch {
      return 'notify_failed';
    }
  }

  async function retryNotify(complaint, actorId) {
    if (complaint.notifyStatus === 'notified') {
      await complaints.addAudit({
        caseRef: complaint.caseRef,
        actorId,
        action: 'notify_duplicate_prevented',
        reason: 'Notice already delivered. Duplicate send blocked.',
        detail: { notifyStatus: 'notified', enforcement: 'human_admin_required' },
      });
      return { complaint, duplicate: true, skipped: true };
    }
    const notifyStatus = await notify(complaint);
    const saved = await complaints.update(complaint.caseRef, { notifyStatus });
    await complaints.addAudit({
      caseRef: complaint.caseRef,
      actorId,
      action: 'notify_retried',
      reason: 'Retried the existing complaint notice without creating a new case.',
      detail: { notifyStatus, enforcement: 'human_admin_required' },
    });
    return { complaint: saved, duplicate: false, skipped: false };
  }

  router.use('/api/beauty/ip', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/api/beauty/ip/policy', (_req, res) => {
    res.json({
      title: 'IFCDC Beauty Supply intellectual property and counterfeit reporting policy',
      notifyEmail: BEAUTY_IP_NOTIFY_EMAIL,
      registrationRequired: false,
      dmcaAgentRegistered: false,
      safeHarborClaimed: false,
      copyrightNoticeAndTakedownReady: false,
    });
  });

  router.post('/api/beauty/ip/complaints', express.json({ limit: '16kb' }), async (req, res) => {
    if (!limiter.allow(hashBeautyIpClient(clientKey(req)))) {
      return res.status(429).json({ error: 'rate_limited' });
    }
    let body;
    try {
      body = validateBeautyIpComplaint(req.body || {});
    } catch {
      return res.status(400).json({ error: 'invalid_complaint' });
    }
    try {
      await complaints.ensure();
      const aura = categorizeBeautyIpComplaint(body);
      const createdAt = now().toISOString();
      const complaint = {
        caseRef: createBeautyIpCaseRef(now()),
        status: 'received',
        ...body,
        auraCategory: aura.category,
        auraConfidence: aura.confidence,
        auraRationale: aura.rationale,
        sellerResponse: '',
        resolution: '',
        resolutionReason: '',
        listingRemoved: false,
        sellerSuspended: false,
        notifyStatus: 'pending',
        clientHash: hashBeautyIpClient(clientKey(req)),
        createdAt,
        updatedAt: createdAt,
      };
      await complaints.insert(complaint);
      await complaints.addAudit({
        caseRef: complaint.caseRef,
        actorId: 'public_reporter',
        action: 'complaint_received',
        reason: 'Public IP or counterfeit complaint submitted without an account.',
        detail: { auraCategory: aura.category },
      });
      const notifyStatus = await notify(complaint);
      await complaints.update(complaint.caseRef, { notifyStatus });
      await complaints.addAudit({
        caseRef: complaint.caseRef,
        actorId: 'aura_beauty_compliance',
        action: 'aura_categorized_and_notified',
        reason: aura.rationale,
        detail: { category: aura.category, notifyStatus, enforcement: 'human_admin_required' },
      });
      res.status(201).json(publicBeautyIpReceipt(complaint));
    } catch {
      res.status(503).json({ error: 'complaint_unavailable' });
    }
  });

  router.use('/api/beauty/admin/ip', requireFounder);

  router.get('/api/beauty/admin/ip/complaints', async (_req, res) => {
    try {
      await complaints.ensure();
      res.json({ complaints: (await complaints.list()).map(adminBeautyIpComplaint) });
    } catch {
      res.status(503).json({ error: 'complaint_unavailable' });
    }
  });

  router.get('/api/beauty/admin/ip/complaints/:caseRef', async (req, res) => {
    if (!isBeautyIpCaseRef(req.params.caseRef)) return res.status(404).json({ error: 'complaint_missing' });
    try {
      await complaints.ensure();
      const complaint = await complaints.get(req.params.caseRef);
      if (!complaint) return res.status(404).json({ error: 'complaint_missing' });
      res.json({ complaint: adminBeautyIpComplaint(complaint), audit: await complaints.listAudit(req.params.caseRef) });
    } catch {
      res.status(503).json({ error: 'complaint_unavailable' });
    }
  });

  router.post('/api/beauty/admin/ip/complaints/:caseRef/retry-notify', express.json({ limit: '2kb' }), async (req, res) => {
    if (!isBeautyIpCaseRef(req.params.caseRef)) return res.status(404).json({ error: 'complaint_missing' });
    try {
      await complaints.ensure();
      const current = await complaints.get(req.params.caseRef);
      if (!current) return res.status(404).json({ error: 'complaint_missing' });
      const result = await retryNotify(current, req.beautyActorId);
      const retained = await complaints.listAudit(req.params.caseRef);
      if (!retained.some((entry) => entry.action === 'notify_retried' || entry.action === 'notify_duplicate_prevented')) {
        return res.status(503).json({ error: 'audit_unavailable' });
      }
      res.json({
        complaint: adminBeautyIpComplaint(result.complaint),
        duplicate: result.duplicate === true,
        skipped: result.skipped === true,
      });
    } catch {
      res.status(503).json({ error: 'complaint_unavailable' });
    }
  });

  router.post('/api/beauty/admin/ip/complaints/:caseRef/review', express.json({ limit: '8kb' }), async (req, res) => {
    if (!isBeautyIpCaseRef(req.params.caseRef)) return res.status(404).json({ error: 'complaint_missing' });
    const status = String(req.body?.status || '');
    const reason = String(req.body?.reason || '').trim();
    const sellerResponse = String(req.body?.sellerResponse || '').trim().slice(0, 2000);
    const evidenceNotes = String(req.body?.evidenceNotes || '').trim().slice(0, 2000);
    if (!BEAUTY_IP_STATUSES.includes(status) || reason.length < 8) return res.status(400).json({ error: 'invalid_review' });
    try {
      const current = await complaints.get(req.params.caseRef);
      if (!current) return res.status(404).json({ error: 'complaint_missing' });
      await complaints.addAudit({
        caseRef: req.params.caseRef,
        actorId: req.beautyActorId,
        action: 'human_review',
        reason,
        detail: { status },
      });
      const retained = await complaints.listAudit(req.params.caseRef);
      if (!retained.some((entry) => entry.action === 'human_review' && entry.reason === reason)) {
        return res.status(503).json({ error: 'audit_unavailable' });
      }
      const saved = await complaints.update(req.params.caseRef, {
        status,
        sellerResponse: sellerResponse || current.sellerResponse,
        evidenceNotes: evidenceNotes || current.evidenceNotes,
        resolution: String(req.body?.resolution || current.resolution || '').trim().slice(0, 2000),
        resolutionReason: reason,
      });
      res.json({ complaint: adminBeautyIpComplaint(saved) });
    } catch {
      res.status(503).json({ error: 'complaint_unavailable' });
    }
  });

  router.post('/api/beauty/admin/ip/complaints/:caseRef/remove-listing', express.json({ limit: '4kb' }), async (req, res) => {
    if (!isBeautyIpCaseRef(req.params.caseRef)) return res.status(404).json({ error: 'complaint_missing' });
    const productId = String(req.body?.productId || '');
    const reason = String(req.body?.reason || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(productId) || reason.length < 8) return res.status(400).json({ error: 'invalid_enforcement' });
    try {
      const current = await complaints.get(req.params.caseRef);
      if (!current) return res.status(404).json({ error: 'complaint_missing' });
      const catalogState = await catalog.read();
      const product = catalogState.products.find((item) => item.id === productId);
      if (!product) return res.status(404).json({ error: 'listing_missing' });
      await complaints.addAudit({
        caseRef: req.params.caseRef,
        actorId: req.beautyActorId,
        action: 'listing_removed',
        reason,
        detail: { productId, previousStatus: product.status },
      });
      const retained = await complaints.listAudit(req.params.caseRef);
      if (!retained.some((entry) => entry.action === 'listing_removed' && entry.reason === reason)) {
        return res.status(503).json({ error: 'audit_unavailable' });
      }
      const next = {
        ...catalogState,
        products: catalogState.products.map((item) => item.id === productId ? { ...item, status: 'archived' } : item),
      };
      const savedCatalog = await catalog.save(next, catalogState.revision, req.beautyActorId);
      if (!savedCatalog) return res.status(409).json({ error: 'catalog_changed_reload_before_saving' });
      const saved = await complaints.update(req.params.caseRef, {
        status: 'resolved_removed',
        listingRemoved: true,
        resolution: `Listing ${productId} archived.`,
        resolutionReason: reason,
      });
      res.json({ complaint: adminBeautyIpComplaint(saved) });
    } catch {
      res.status(503).json({ error: 'enforcement_unavailable' });
    }
  });

  router.post('/api/beauty/admin/ip/complaints/:caseRef/suspend-seller', express.json({ limit: '4kb' }), async (req, res) => {
    if (!isBeautyIpCaseRef(req.params.caseRef)) return res.status(404).json({ error: 'complaint_missing' });
    const sellerId = String(req.body?.sellerId || '');
    const reason = String(req.body?.reason || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(sellerId) || reason.length < 8) return res.status(400).json({ error: 'invalid_enforcement' });
    try {
      const current = await complaints.get(req.params.caseRef);
      if (!current) return res.status(404).json({ error: 'complaint_missing' });
      const catalogState = await catalog.read();
      const seller = catalogState.sellers.find((item) => item.id === sellerId);
      if (!seller) return res.status(404).json({ error: 'seller_missing' });
      await complaints.addAudit({
        caseRef: req.params.caseRef,
        actorId: req.beautyActorId,
        action: 'seller_suspended',
        reason,
        detail: { sellerId, previousStatus: seller.status },
      });
      const retained = await complaints.listAudit(req.params.caseRef);
      if (!retained.some((entry) => entry.action === 'seller_suspended' && entry.reason === reason)) {
        return res.status(503).json({ error: 'audit_unavailable' });
      }
      const next = changeBeautySellerStatus(catalogState, sellerId, 'suspended');
      const savedCatalog = await catalog.save(next, catalogState.revision, req.beautyActorId);
      if (!savedCatalog) return res.status(409).json({ error: 'catalog_changed_reload_before_saving' });
      const saved = await complaints.update(req.params.caseRef, {
        status: 'resolved_removed',
        sellerSuspended: true,
        resolution: `Seller ${sellerId} suspended.`,
        resolutionReason: reason,
      });
      res.json({ complaint: adminBeautyIpComplaint(saved) });
    } catch {
      res.status(503).json({ error: 'enforcement_unavailable' });
    }
  });

  return router;
}
