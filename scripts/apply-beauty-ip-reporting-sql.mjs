#!/usr/bin/env node
/**
 * Apply the Beauty IP reporting migration to BEAUTY_DATABASE_URL only.
 * Requires BEAUTY_IP_SQL_APPLY=founder-authorized.
 * Does not read or modify DATABASE_URL, enable checkout, or change catalog rows.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

if (String(process.env.BEAUTY_IP_SQL_APPLY || '').trim() !== 'founder-authorized') {
  throw new Error('beauty_ip_sql_apply_requires_founder_authorization');
}
if (String(process.env.BEAUTY_IP_BACKUP_VERIFIED || '').trim() !== '1') {
  throw new Error('beauty_ip_sql_apply_requires_verified_backup');
}

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const beautyEnvPath = path.join(repoRoot, '.env.beauty-database');
const BARBERS_PROJECT_REF = 'vtkxuagevtiwtoheomjt';

function readBeautyUrl() {
  if (String(process.env.BEAUTY_DATABASE_URL || '').trim()) return String(process.env.BEAUTY_DATABASE_URL).trim();
  if (!existsSync(beautyEnvPath)) throw new Error('beauty_database_url_missing');
  for (const line of readFileSync(beautyEnvPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*BEAUTY_DATABASE_URL\s*=\s*(.*)$/);
    if (match) return match[1].trim().replace(/^['"]|['"]$/g, '');
  }
  throw new Error('beauty_database_url_missing');
}

const beautyUrl = readBeautyUrl();
const parsed = new URL(beautyUrl);
const username = decodeURIComponent(parsed.username || '');
const projectRef = (username.match(/^postgres\.([a-z0-9]+)$/i) || [])[1] || '';
if (!projectRef || projectRef === BARBERS_PROJECT_REF) throw new Error('beauty_database_not_isolated');
if (String(process.env.DATABASE_URL || '').trim() === beautyUrl) throw new Error('beauty_database_not_separated');

const client = new pg.Client({
  connectionString: beautyUrl,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 12000,
});
await client.connect();
try {
  const identity = await client.query(`
    select current_database() as database_name,
           to_regclass('public.app_users') is not null as has_barbers_app_users,
           to_regclass('public.beauty_catalog_state') is not null as has_catalog
  `);
  if (identity.rows[0].database_name !== 'postgres' || identity.rows[0].has_barbers_app_users || !identity.rows[0].has_catalog) {
    throw new Error('beauty_database_identity_failed');
  }

  const sql = readFileSync(path.join(repoRoot, 'scripts/migrations/beauty-ip-reporting.sql'), 'utf8');
  await client.query(sql);

  const verify = await client.query(`
    select c.relname as table_name, c.relrowsecurity as rls_enabled
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in ('beauty_ip_complaints', 'beauty_ip_complaint_audit')
    order by c.relname
  `);
  const grants = await client.query(`
    select table_name, grantee, privilege_type
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name in ('beauty_ip_complaints', 'beauty_ip_complaint_audit')
      and grantee in ('PUBLIC', 'anon', 'authenticated')
  `);
  if (verify.rows.length !== 2 || verify.rows.some((item) => item.rls_enabled !== true) || grants.rows.length) {
    throw new Error('beauty_ip_schema_verify_failed');
  }

  console.log(JSON.stringify({
    ok: true,
    applied: ['scripts/migrations/beauty-ip-reporting.sql'],
    rlsEnabled: true,
    browserGrants: 0,
    liveCheckoutEnabled: false,
  }, null, 2));
} finally {
  await client.end().catch(() => {});
}
