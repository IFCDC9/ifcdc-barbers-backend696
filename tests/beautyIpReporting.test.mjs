import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import express from 'express';
import { createBeautyIpReportingRouter } from '../beautyIpReportingRoutes.js';
import {
  categorizeBeautyIpComplaint,
  createBeautyIpRateLimiter,
  createMemoryBeautyIpStore,
  validateBeautyIpComplaint,
} from '../beautyIpReporting.js';

const validComplaint = {
  reporterName: 'Alex Rivera',
  reporterEmail: 'alex@example.com',
  rightsHolder: 'Example Brand LLC',
  complaintType: 'counterfeit',
  listingUrl: 'https://ifcdcbarbersapp.com/beauty-supply',
  productName: 'Example Oil',
  sellerName: 'North Chair',
  description: 'The listed oil uses the Example Brand bottle and appears to be a counterfeit copy.',
  rightsDescription: 'Example Brand LLC owns the brand and packaging.',
  evidenceNotes: 'Side-by-side photographs available on request.',
  goodFaith: true,
  accuracyStatement: true,
};

test('IP migration packet stays additive and documents rollback', async () => {
  const migration = await readFile(new URL('../scripts/migrations/beauty-ip-reporting.sql', import.meta.url), 'utf8');
  const rollback = await readFile(new URL('../scripts/migrations/beauty-ip-reporting-rollback.sql', import.meta.url), 'utf8');
  assert.match(migration, /BEGIN;/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /REVOKE ALL ON beauty_ip_complaints, beauty_ip_complaint_audit FROM PUBLIC/);
  assert.doesNotMatch(migration, /DROP TABLE|beauty_sandbox_orders|beauty_catalog_state/);
  assert.match(rollback, /beauty_ip_complaints_preserved/);
  assert.match(rollback, /beauty_ip_complaint_audit_preserved/);
  assert.match(rollback, /beauty_ip_rollback_preservation_failed/);
  assert.match(rollback, /IF complaint_count = 0 AND audit_count = 0 THEN/);
});

test('validation, AURA categorization, and rate limiting stay local and deterministic', () => {
  const clean = validateBeautyIpComplaint(validComplaint);
  assert.equal(clean.reporterEmail, 'alex@example.com');
  assert.throws(() => validateBeautyIpComplaint({ ...validComplaint, reporterEmail: 'bad' }));
  assert.throws(() => validateBeautyIpComplaint({ ...validComplaint, website: 'http://spam.test' }));
  const aura = categorizeBeautyIpComplaint(clean);
  assert.equal(aura.category, 'counterfeit');
  const limiter = createBeautyIpRateLimiter({ windowMs: 1000, max: 2 });
  assert.equal(limiter.allow('a', 1), true);
  assert.equal(limiter.allow('a', 2), true);
  assert.equal(limiter.allow('a', 3), false);
});

test('public complaint workflow issues a case reference, notifies service@, and keeps enforcement human', async () => {
  const store = createMemoryBeautyIpStore();
  const notices = [];
  let revision = 0;
  let catalog = {
    revision,
    sellers: [{ id: 'seller_north', name: 'North Chair', status: 'approved' }],
    products: [{
      id: 'product_oil', sellerId: 'seller_north', name: 'Example Oil', brand: 'Example',
      category: 'Hair Care', priceCents: 1000, stock: 1, fulfillment: ['pickup'],
      pickupLocation: 'Newark', independentBrand: false, status: 'published',
      revenueModel: 'resale', imageUrl: '',
    }],
    sellerApplications: [],
  };
  const catalogStore = {
    async read() { return catalog; },
    async save(next, currentRevision) {
      if (currentRevision !== revision) return null;
      revision += 1;
      catalog = { ...next, revision };
      return catalog;
    },
  };
  const app = express();
  app.use(createBeautyIpReportingRouter({
    query: async (sql) => {
      if (String(sql).includes('FROM app_users')) return { rows: [{ role: 'super_admin', account_status: 'active' }] };
      return { rows: [] };
    },
    resolveToken: (token) => token === 'founder' ? { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', isSuperAdmin: true } : token === 'manager' ? { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' } : null,
    isFounder: (user) => user?.isSuperAdmin === true,
    sendEmail: async (message) => { notices.push(message); return { data: { id: 'mail_1' } }; },
    store,
    catalogStore,
    limiter: createBeautyIpRateLimiter({ max: 5 }),
  }));
  const server = await new Promise((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const policy = await fetch(`${url}/api/beauty/ip/policy`);
    assert.equal(policy.status, 200);
    const policyBody = await policy.json();
    assert.equal(policyBody.dmcaAgentRegistered, false);
    assert.equal(policyBody.safeHarborClaimed, false);

    const created = await fetch(`${url}/api/beauty/ip/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validComplaint),
    });
    assert.equal(created.status, 201);
    const receipt = await created.json();
    assert.match(receipt.caseRef, /^IP-[0-9]{8}-[A-F0-9]{8}$/);
    assert.equal(receipt.notifyEmail, 'service@ifcdc.org');
    assert.equal('reporterEmail' in receipt, false);
    assert.equal(notices.length, 1);
    assert.equal(notices[0].to, 'service@ifcdc.org');
    assert.match(notices[0].subject, /IFCDC Beauty IP complaint/);
    assert.match(notices[0].text, /Enforcement remains with an authorized human administrator/);
    assert.equal(notices[0].text.includes('alex@example.com'), false);

    const spoofed = [];
    for (let i = 0; i < 6; i += 1) {
      spoofed.push(await fetch(`${url}/api/beauty/ip/complaints`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `203.0.113.${i}` },
        body: JSON.stringify({ ...validComplaint, reporterEmail: `alex${i}@example.com` }),
      }));
    }
    assert.equal(spoofed.filter((item) => item.status === 201).length, 4);
    assert.equal(spoofed[5].status, 429);

    assert.equal((await fetch(`${url}/api/beauty/admin/ip/complaints`)).status, 401);
    assert.equal((await fetch(`${url}/api/beauty/admin/ip/complaints`, { headers: { Authorization: 'Bearer manager' } })).status, 403);
    const queue = await fetch(`${url}/api/beauty/admin/ip/complaints`, { headers: { Authorization: 'Bearer founder' } });
    assert.equal(queue.status, 200);
    const listed = await queue.json();
    const original = listed.complaints.find((item) => item.caseRef === receipt.caseRef);
    assert.equal(original.caseRef, receipt.caseRef);
    assert.equal(original.auraCategory, 'counterfeit');
    assert.equal(original.reporterEmail, 'alex@example.com');

    const reviewed = await fetch(`${url}/api/beauty/admin/ip/complaints/${receipt.caseRef}/review`, {
      method: 'POST',
      headers: { Authorization: 'Bearer founder', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'under_review', reason: 'Opened for human review.', sellerResponse: 'Seller asked for photographs.' }),
    });
    assert.equal(reviewed.status, 200);

    const removed = await fetch(`${url}/api/beauty/admin/ip/complaints/${receipt.caseRef}/remove-listing`, {
      method: 'POST',
      headers: { Authorization: 'Bearer founder', 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'product_oil', reason: 'Counterfeit listing confirmed by Founder.' }),
    });
    assert.equal(removed.status, 200);
    assert.equal(catalog.products[0].status, 'archived');

    const suspended = await fetch(`${url}/api/beauty/admin/ip/complaints/${receipt.caseRef}/suspend-seller`, {
      method: 'POST',
      headers: { Authorization: 'Bearer founder', 'Content-Type': 'application/json' },
      body: JSON.stringify({ sellerId: 'seller_north', reason: 'Repeat counterfeit offer confirmed by Founder.' }),
    });
    assert.equal(suspended.status, 200);
    assert.equal(catalog.sellers[0].status, 'suspended');

    const detail = await fetch(`${url}/api/beauty/admin/ip/complaints/${receipt.caseRef}`, { headers: { Authorization: 'Bearer founder' } });
    const body = await detail.json();
    assert.equal(body.complaint.listingRemoved, true);
    assert.equal(body.complaint.sellerSuspended, true);
    assert.ok(body.audit.some((entry) => entry.action === 'listing_removed'));
    assert.ok(body.audit.some((entry) => entry.action === 'seller_suspended'));
    assert.ok(body.audit.some((entry) => entry.actorId === 'aura_beauty_compliance'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('enforcement does not proceed when the audit record cannot be retained', async () => {
  const store = createMemoryBeautyIpStore();
  let catalog = {
    revision: 0,
    sellers: [{ id: 'seller_north', name: 'North Chair', status: 'approved' }],
    products: [{
      id: 'product_oil', sellerId: 'seller_north', name: 'Example Oil', brand: 'Example',
      category: 'Hair Care', priceCents: 1000, stock: 1, fulfillment: ['pickup'],
      pickupLocation: 'Newark', independentBrand: false, status: 'published',
      revenueModel: 'resale', imageUrl: '',
    }],
    sellerApplications: [],
  };
  const app = express();
  app.use(createBeautyIpReportingRouter({
    query: async (sql) => {
      if (String(sql).includes('FROM app_users')) return { rows: [{ role: 'super_admin', account_status: 'active' }] };
      return { rows: [] };
    },
    resolveToken: (token) => token === 'founder' ? { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', isSuperAdmin: true } : null,
    isFounder: (user) => user?.isSuperAdmin === true,
    sendEmail: async () => ({ data: { id: 'mail_1' } }),
    store,
    catalogStore: {
      async read() { return catalog; },
      async save(next) { catalog = next; return catalog; },
    },
  }));
  const server = await new Promise((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const created = await fetch(`${url}/api/beauty/ip/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validComplaint),
    });
    const receipt = await created.json();
    store.addAudit = async () => { throw new Error('audit_write_failed'); };
    const removed = await fetch(`${url}/api/beauty/admin/ip/complaints/${receipt.caseRef}/remove-listing`, {
      method: 'POST',
      headers: { Authorization: 'Bearer founder', 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'product_oil', reason: 'Counterfeit listing confirmed by Founder.' }),
    });
    assert.equal(removed.status, 503);
    assert.equal(catalog.products[0].status, 'published');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('retry notify keeps the existing case and blocks a duplicate send after delivery', async () => {
  const store = createMemoryBeautyIpStore();
  const notices = [];
  const app = express();
  app.use(createBeautyIpReportingRouter({
    query: async (sql) => {
      if (String(sql).includes('FROM app_users')) return { rows: [{ role: 'super_admin', account_status: 'active' }] };
      return { rows: [] };
    },
    resolveToken: (token) => token === 'founder' ? { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', isSuperAdmin: true } : null,
    isFounder: (user) => user?.isSuperAdmin === true,
    notifyComplaint: async (complaint) => {
      notices.push(complaint.caseRef);
      return { notifyStatus: notices.length === 1 ? 'notify_failed' : 'notified', provider: 'postmark' };
    },
    store,
  }));
  const server = await new Promise((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  try {
    const created = await fetch(`${url}/api/beauty/ip/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validComplaint),
    });
    const receipt = await created.json();
    assert.equal(store.complaints.length, 1);
    assert.equal(store.complaints[0].notifyStatus, 'notify_failed');

    const retried = await fetch(`${url}/api/beauty/admin/ip/complaints/${receipt.caseRef}/retry-notify`, {
      method: 'POST',
      headers: { Authorization: 'Bearer founder', 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(retried.status, 200);
    const retryBody = await retried.json();
    assert.equal(retryBody.complaint.caseRef, receipt.caseRef);
    assert.equal(retryBody.complaint.notifyStatus, 'notified');
    assert.equal(store.complaints.length, 1);
    assert.equal(notices.length, 2);

    const duplicate = await fetch(`${url}/api/beauty/admin/ip/complaints/${receipt.caseRef}/retry-notify`, {
      method: 'POST',
      headers: { Authorization: 'Bearer founder', 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(duplicate.status, 200);
    const duplicateBody = await duplicate.json();
    assert.equal(duplicateBody.skipped, true);
    assert.equal(store.complaints.length, 1);
    assert.equal(notices.length, 2);
    const audit = await store.listAudit(receipt.caseRef);
    assert.ok(audit.some((entry) => entry.action === 'notify_retried'));
    assert.ok(audit.some((entry) => entry.action === 'notify_duplicate_prevented'));
    assert.equal((await fetch(`${url}/api/beauty/admin/ip/complaints/${receipt.caseRef}/retry-notify`, { method: 'POST' })).status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
