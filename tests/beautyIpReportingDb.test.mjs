import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSqlBeautyIpStore } from '../beautyIpReporting.js';

test('IP reporting migration is additive, reversible, and keeps browser roles out', { skip: process.env.BEAUTY_CHECKOUT_DB_TESTS !== '1' }, async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  const query = (...args) => db.query(...args);
  const store = createSqlBeautyIpStore(query);

  await assert.rejects(() => store.ensure(), /beauty_ip_schema_missing/);

  const migration = await readFile(new URL('../scripts/migrations/beauty-ip-reporting.sql', import.meta.url), 'utf8');
  const rollback = await readFile(new URL('../scripts/migrations/beauty-ip-reporting-rollback.sql', import.meta.url), 'utf8');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS beauty_ip_complaints/);
  assert.doesNotMatch(migration, /beauty_catalog_state|beauty_sandbox_orders|DROP TABLE/);
  await db.exec(migration);

  const tables = await db.query(`
    SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN ('beauty_ip_complaints', 'beauty_ip_complaint_audit')
    ORDER BY c.relname
  `);
  assert.equal(tables.rows.length, 2);
  assert.equal(tables.rows.every((row) => row.rls_enabled === true), true);

  await store.ensure();
  await store.insert({
    caseRef: 'IP-20261230-A1B2C3D4',
    status: 'received',
    complaintType: 'counterfeit',
    auraCategory: 'counterfeit',
    auraConfidence: 'high',
    auraRationale: 'The complaint describes suspected counterfeit or inauthentic goods.',
    reporterName: 'Alex Rivera',
    reporterEmail: 'alex@example.com',
    rightsHolder: 'Example Brand LLC',
    listingUrl: 'https://ifcdcbarbersapp.com/beauty-supply',
    productName: 'Example Oil',
    sellerName: 'North Chair',
    description: 'The listed oil uses the Example Brand bottle and appears to be a counterfeit copy.',
    rightsDescription: 'Example Brand LLC owns the brand and packaging.',
    evidenceNotes: 'Side-by-side photographs available on request.',
    notifyStatus: 'pending',
    clientHash: 'abc',
  });
  await store.addAudit({
    caseRef: 'IP-20261230-A1B2C3D4',
    actorId: 'public_reporter',
    action: 'complaint_received',
    reason: 'Public IP or counterfeit complaint submitted without an account.',
    detail: { auraCategory: 'counterfeit' },
  });
  const saved = await store.get('IP-20261230-A1B2C3D4');
  assert.equal(saved.reporterEmail, 'alex@example.com');
  assert.equal((await store.listAudit('IP-20261230-A1B2C3D4')).length, 1);

  await assert.rejects(() => db.exec(rollback), /beauty_ip_rollback_requires_empty_complaints_or_backup_restore/);
  await db.exec('ROLLBACK');
  await db.exec('DELETE FROM beauty_ip_complaint_audit; DELETE FROM beauty_ip_complaints;');
  await db.exec(rollback);
  const remaining = await db.query(`SELECT to_regclass('public.beauty_ip_complaints') AS complaints`);
  assert.equal(remaining.rows[0].complaints, null);
});
