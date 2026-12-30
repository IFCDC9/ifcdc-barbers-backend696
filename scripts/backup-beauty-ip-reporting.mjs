#!/usr/bin/env node
/**
 * Read-only backup helper for the dedicated Beauty database before the IP migration.
 * Does not apply SQL, change checkout, or read DATABASE_URL.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import pg from 'pg';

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

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const backupDir = path.join(repoRoot, 'backups');
mkdirSync(backupDir, { recursive: true });

const client = new pg.Client({
  connectionString: beautyUrl,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 12000,
});
await client.connect();
try {
  const identity = await client.query(`
    select current_database() as database_name,
           current_user as role_name,
           to_regclass('public.app_users') is not null as has_barbers_app_users,
           to_regclass('public.beauty_catalog_state') is not null as has_catalog,
           to_regclass('public.beauty_ip_complaints') is not null as has_ip_complaints
  `);
  const row = identity.rows[0];
  if (row.database_name !== 'postgres' || row.has_barbers_app_users || !row.has_catalog) {
    throw new Error('beauty_database_identity_failed');
  }

  const catalog = await client.query('select revision from beauty_catalog_state where id = 1');
  const snapshot = {
    backedUpAt: new Date().toISOString(),
    projectRef,
    catalogRevision: catalog.rows[0]?.revision ?? null,
    ipTablesPresent: row.has_ip_complaints === true,
    complaints: [],
    audit: [],
  };
  if (row.has_ip_complaints) {
    snapshot.complaints = (await client.query('select * from beauty_ip_complaints order by created_at')).rows;
    snapshot.audit = (await client.query('select * from beauty_ip_complaint_audit order by id')).rows;
  }
  const jsonFile = path.join(backupDir, `beauty-ip-preapply-${stamp}.json`);
  writeFileSync(jsonFile, JSON.stringify(snapshot, null, 2));

  const dumpFile = path.join(backupDir, `beauty-dedicated-${stamp}.sql`);
  const dump = spawnSync('pg_dump', ['--no-owner', '--no-acl', '--dbname', beautyUrl, '--file', dumpFile], { encoding: 'utf8' });
  console.log(JSON.stringify({
    ok: true,
    jsonBackup: jsonFile,
    pgDump: dump.status === 0 ? dumpFile : null,
    pgDumpAvailable: dump.status === 0,
    catalogRevision: snapshot.catalogRevision,
    ipTablesPresent: snapshot.ipTablesPresent,
    complaintRows: snapshot.complaints.length,
  }, null, 2));
} finally {
  await client.end().catch(() => {});
}
