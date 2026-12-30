import { createHash, randomBytes } from 'node:crypto';

export const BEAUTY_IP_NOTIFY_EMAIL = 'service@ifcdc.org';
export const BEAUTY_IP_COMPLAINT_TYPES = ['counterfeit', 'trademark', 'copyright', 'patent', 'other'];
export const BEAUTY_IP_STATUSES = ['received', 'under_review', 'awaiting_seller', 'resolved_removed', 'resolved_no_action', 'closed'];
export const BEAUTY_IP_AURA_CATEGORIES = ['counterfeit', 'trademark', 'copyright', 'patent', 'other', 'insufficient_detail'];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CASE_REF = /^IP-[0-9]{8}-[A-F0-9]{8}$/;

const fail = (code) => {
  const error = new Error(code);
  error.code = code;
  throw error;
};

const clip = (value, max) => String(value ?? '').trim().slice(0, max);

export function hashBeautyIpClient(value) {
  return createHash('sha256').update(String(value || 'unknown')).digest('hex');
}

export function createBeautyIpCaseRef(now = new Date()) {
  const day = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `IP-${day}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

export function categorizeBeautyIpComplaint(input = {}) {
  const type = BEAUTY_IP_COMPLAINT_TYPES.includes(input.complaintType) ? input.complaintType : 'other';
  const text = `${input.complaintType || ''} ${input.description || ''} ${input.listingUrl || ''} ${input.rightsDescription || ''}`.toLowerCase();
  if (!clip(input.description, 4000) || clip(input.description, 4000).length < 20) {
    return { category: 'insufficient_detail', confidence: 'low', rationale: 'The complaint needs a clearer description before a human review.' };
  }
  if (type === 'counterfeit' || /counterfeit|knock[- ]?off|fake (product|goods|item)|not authentic/.test(text)) {
    return { category: 'counterfeit', confidence: type === 'counterfeit' ? 'high' : 'medium', rationale: 'The complaint describes suspected counterfeit or inauthentic goods.' };
  }
  if (type === 'copyright' || /copyright|dmca|unauthorized cop(y|ies)|pirat/.test(text)) {
    return { category: 'copyright', confidence: type === 'copyright' ? 'high' : 'medium', rationale: 'The complaint describes a copyright or unauthorized-copy claim.' };
  }
  if (type === 'trademark' || /trademark|brand misuse|passing off|logo/.test(text)) {
    return { category: 'trademark', confidence: type === 'trademark' ? 'high' : 'medium', rationale: 'The complaint describes a trademark or brand-identity claim.' };
  }
  if (type === 'patent' || /patent|utility patent|design patent/.test(text)) {
    return { category: 'patent', confidence: type === 'patent' ? 'high' : 'medium', rationale: 'The complaint describes a patent claim.' };
  }
  return { category: type === 'other' ? 'other' : type, confidence: 'medium', rationale: 'AURA categorized the complaint from the submitted type and description. Enforcement remains with an authorized administrator.' };
}

export function validateBeautyIpComplaint(input = {}) {
  if (clip(input.website, 200)) fail('invalid_complaint');
  const reporterName = clip(input.reporterName, 120);
  const reporterEmail = clip(input.reporterEmail, 200).toLowerCase();
  const rightsHolder = clip(input.rightsHolder, 200);
  const complaintType = clip(input.complaintType, 40);
  const listingUrl = clip(input.listingUrl, 500);
  const productName = clip(input.productName, 200);
  const sellerName = clip(input.sellerName, 200);
  const description = clip(input.description, 4000);
  const rightsDescription = clip(input.rightsDescription, 2000);
  const evidenceNotes = clip(input.evidenceNotes, 2000);
  if (!reporterName || !EMAIL.test(reporterEmail) || !rightsHolder) fail('invalid_complaint');
  if (!BEAUTY_IP_COMPLAINT_TYPES.includes(complaintType)) fail('invalid_complaint');
  if (description.length < 20 || rightsDescription.length < 10) fail('invalid_complaint');
  if (input.goodFaith !== true || input.accuracyStatement !== true) fail('invalid_complaint');
  if (listingUrl && !/^https:\/\/[^\s]+$/i.test(listingUrl) && !/^\/beauty-supply/.test(listingUrl)) fail('invalid_complaint');
  return {
    reporterName,
    reporterEmail,
    rightsHolder,
    complaintType,
    listingUrl,
    productName,
    sellerName,
    description,
    rightsDescription,
    evidenceNotes,
    goodFaith: true,
    accuracyStatement: true,
  };
}

export function publicBeautyIpReceipt(complaint) {
  return {
    caseRef: complaint.caseRef,
    status: 'received',
    notifyEmail: BEAUTY_IP_NOTIFY_EMAIL,
  };
}

export function adminBeautyIpComplaint(complaint) {
  return {
    caseRef: complaint.caseRef,
    status: complaint.status,
    complaintType: complaint.complaintType,
    auraCategory: complaint.auraCategory,
    auraConfidence: complaint.auraConfidence,
    auraRationale: complaint.auraRationale,
    reporterName: complaint.reporterName,
    reporterEmail: complaint.reporterEmail,
    rightsHolder: complaint.rightsHolder,
    listingUrl: complaint.listingUrl,
    productName: complaint.productName,
    sellerName: complaint.sellerName,
    description: complaint.description,
    rightsDescription: complaint.rightsDescription,
    evidenceNotes: complaint.evidenceNotes,
    sellerResponse: complaint.sellerResponse || '',
    resolution: complaint.resolution || '',
    resolutionReason: complaint.resolutionReason || '',
    listingRemoved: complaint.listingRemoved === true,
    sellerSuspended: complaint.sellerSuspended === true,
    notifyStatus: complaint.notifyStatus,
    createdAt: complaint.createdAt,
    updatedAt: complaint.updatedAt,
  };
}

export function createMemoryBeautyIpStore() {
  const complaints = [];
  const audit = [];
  return {
    complaints,
    audit,
    async ensure() {},
    async insert(row) {
      complaints.push(row);
      return row;
    },
    async list() {
      return [...complaints].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    },
    async get(caseRef) {
      return complaints.find((row) => row.caseRef === caseRef) || null;
    },
    async update(caseRef, patch) {
      const row = complaints.find((item) => item.caseRef === caseRef);
      if (!row) return null;
      Object.assign(row, patch, { updatedAt: new Date().toISOString() });
      return row;
    },
    async addAudit(entry) {
      audit.push(entry);
      return entry;
    },
    async listAudit(caseRef) {
      return audit.filter((entry) => entry.caseRef === caseRef);
    },
  };
}


function fromRow(row) {
  if (!row) return null;
  return {
    caseRef: row.case_ref,
    status: row.status,
    complaintType: row.complaint_type,
    auraCategory: row.aura_category,
    auraConfidence: row.aura_confidence,
    auraRationale: row.aura_rationale,
    reporterName: row.reporter_name,
    reporterEmail: row.reporter_email,
    rightsHolder: row.rights_holder,
    listingUrl: row.listing_url,
    productName: row.product_name,
    sellerName: row.seller_name,
    description: row.description,
    rightsDescription: row.rights_description,
    evidenceNotes: row.evidence_notes,
    sellerResponse: row.seller_response,
    resolution: row.resolution,
    resolutionReason: row.resolution_reason,
    listingRemoved: row.listing_removed === true,
    sellerSuspended: row.seller_suspended === true,
    notifyStatus: row.notify_status,
    clientHash: row.client_hash,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createSqlBeautyIpStore(query) {
  return {
    async ensure() {
      const result = await query(`
        SELECT to_regclass('public.beauty_ip_complaints') AS complaints,
               to_regclass('public.beauty_ip_complaint_audit') AS audit
      `);
      if (!result.rows?.[0]?.complaints || !result.rows?.[0]?.audit) fail('beauty_ip_schema_missing');
    },
    async insert(row) {
      await query(
        `INSERT INTO beauty_ip_complaints (
          case_ref, status, complaint_type, aura_category, aura_confidence, aura_rationale,
          reporter_name, reporter_email, rights_holder, listing_url, product_name, seller_name,
          description, rights_description, evidence_notes, notify_status, client_hash
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          row.caseRef, row.status, row.complaintType, row.auraCategory, row.auraConfidence, row.auraRationale,
          row.reporterName, row.reporterEmail, row.rightsHolder, row.listingUrl, row.productName, row.sellerName,
          row.description, row.rightsDescription, row.evidenceNotes, row.notifyStatus, row.clientHash,
        ],
      );
      return row;
    },
    async list() {
      const result = await query('SELECT * FROM beauty_ip_complaints ORDER BY created_at DESC LIMIT 500');
      return (result.rows || []).map(fromRow);
    },
    async get(caseRef) {
      if (!CASE_REF.test(caseRef)) return null;
      const result = await query('SELECT * FROM beauty_ip_complaints WHERE case_ref = $1 LIMIT 1', [caseRef]);
      return fromRow(result.rows?.[0]);
    },
    async update(caseRef, patch) {
      const current = await this.get(caseRef);
      if (!current) return null;
      const next = { ...current, ...patch, updatedAt: new Date().toISOString() };
      await query(
        `UPDATE beauty_ip_complaints SET
          status=$2, seller_response=$3, resolution=$4, resolution_reason=$5,
          listing_removed=$6, seller_suspended=$7, notify_status=$8, evidence_notes=$9, updated_at=now()
         WHERE case_ref=$1`,
        [caseRef, next.status, next.sellerResponse || '', next.resolution || '', next.resolutionReason || '', next.listingRemoved === true, next.sellerSuspended === true, next.notifyStatus, next.evidenceNotes || ''],
      );
      return this.get(caseRef);
    },
    async addAudit(entry) {
      const inserted = await query(
        'INSERT INTO beauty_ip_complaint_audit (case_ref, actor_id, action, reason, detail) VALUES ($1,$2,$3,$4,$5::jsonb) RETURNING id',
        [entry.caseRef, entry.actorId, entry.action, entry.reason || '', JSON.stringify(entry.detail || {})],
      );
      if (!inserted.rows?.[0]?.id) fail('beauty_ip_audit_missing');
      return entry;
    },
    async listAudit(caseRef) {
      const result = await query('SELECT actor_id, action, reason, detail, created_at FROM beauty_ip_complaint_audit WHERE case_ref=$1 ORDER BY created_at ASC', [caseRef]);
      return (result.rows || []).map((row) => ({
        actorId: row.actor_id,
        action: row.action,
        reason: row.reason,
        detail: row.detail,
        createdAt: row.created_at,
      }));
    },
  };
}

export function createBeautyIpRateLimiter({ windowMs = 15 * 60 * 1000, max = 5 } = {}) {
  const hits = new Map();
  return {
    allow(key, now = Date.now()) {
      const id = String(key || 'unknown');
      const recent = (hits.get(id) || []).filter((at) => now - at < windowMs);
      if (recent.length >= max) {
        hits.set(id, recent);
        return false;
      }
      recent.push(now);
      hits.set(id, recent);
      return true;
    },
  };
}

export function isBeautyIpCaseRef(value) {
  return CASE_REF.test(String(value || ''));
}
