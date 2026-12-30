#!/usr/bin/env node
/**
 * Full dedicated Beauty database backup required before the IP migration.
 * Stops unless pg_dump succeeds and the dump is verified.
 * Does not apply SQL, change checkout, or read DATABASE_URL.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import pg from 'pg';

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const beautyEnvPath = path.join(repoRoot, '.env.beauty-database');
const BARBERS_PROJECT_REF = 'vtkxuagevtiwtoheomjt';
const PG_DUMP_CANDIDATES = [
  'pg_dump',
  'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe',
  'C:\\Program Files\\PostgreSQL\\17\\bin\\pg_dump.exe',
  'C:\\Program Files\\PostgreSQL\\16\\bin\\pg_dump.exe',
];

function readBeautyUrl() {
  if (String(process.env.BEAUTY_DATABASE_URL || '').trim()) return String(process.env.BEAUTY_DATABASE_URL).trim();
  if (!existsSync(beautyEnvPath)) throw new Error('beauty_database_url_missing');
  for (const line of readFileSync(beautyEnvPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*BEAUTY_DATABASE_URL\s*=\s*(.*)$/);
    if (match) return match[1].trim().replace(/^['"]|['"]$/g, '');
  }
  throw new Error('beauty_database_url_missing');
}

function resolvePgDump() {
  for (const candidate of PG_DUMP_CANDIDATES) {
    if (candidate === 'pg_dump') {
      const probe = spawnSync(candidate, ['--version'], { encoding: 'utf8' });
      if (probe.status === 0) return candidate;
      continue;
    }
    if (existsSync(candidate)) return candidate;
  }
  throw new Error('pg_dump_missing');
}

function restrictBackupPath(target) {
  if (process.platform !== 'win32') return;
  spawnSync('icacls', [target, '/inheritance:r', '/grant:r', `${process.env.USERNAME}:(OI)(CI)F`], { encoding: 'utf8' });
}

const beautyUrl = readBeautyUrl();
const parsed = new URL(beautyUrl);
const username = decodeURIComponent(parsed.username || '');
const password = decodeURIComponent(parsed.password || '');
const projectRef = (username.match(/^postgres\.([a-z0-9]+)$/i) || [])[1] || '';
if (!projectRef || projectRef === BARBERS_PROJECT_REF) throw new Error('beauty_database_not_isolated');
if (String(process.env.DATABASE_URL || '').trim() === beautyUrl) throw new Error('beauty_database_not_separated');

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const backupDir = path.join(repoRoot, 'backups');
mkdirSync(backupDir, { recursive: true });
restrictBackupPath(backupDir);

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
           to_regclass('public.beauty_catalog_state') is not null as has_catalog
  `);
  const row = identity.rows[0];
  if (row.database_name !== 'postgres' || row.has_barbers_app_users || !row.has_catalog) {
    throw new Error('beauty_database_identity_failed');
  }

  const tables = await client.query(`
    select c.relname as table_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname
  `);
  const counts = {};
  for (const table of tables.rows) {
    const counted = await client.query(`select count(*)::int as n from public.${table.table_name}`);
    counts[table.table_name] = counted.rows[0].n;
  }

  const dumpFile = path.join(backupDir, `beauty-dedicated-${stamp}.sql`);
  const pgDump = resolvePgDump();
  const dump = spawnSync(pgDump, [
    '--no-owner',
    '--no-acl',
    '--format=plain',
    '--file', dumpFile,
    '--host', parsed.hostname,
    '--port', parsed.port || '5432',
    '--username', username,
    '--dbname', parsed.pathname.replace(/^\//, '') || 'postgres',
  ], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PGPASSWORD: password,
      PGSSLMODE: 'require',
    },
  });
  if (dump.status !== 0 || !existsSync(dumpFile)) {
    throw new Error('beauty_full_backup_failed');
  }

  const dumpStat = statSync(dumpFile);
  const dumpText = readFileSync(dumpFile, 'utf8');
  if (dumpStat.size < 1024 || !dumpText.includes('beauty_catalog_state') || !dumpText.includes('PostgreSQL database dump')) {
    throw new Error('beauty_full_backup_verify_failed');
  }
  restrictBackupPath(dumpFile);

  const sha256 = createHash('sha256').update(dumpText).digest('hex');
  const manifest = {
    ok: true,
    backedUpAt: new Date().toISOString(),
    projectRef,
    dumpFile,
    bytes: dumpStat.size,
    sha256,
    tableCounts: counts,
    verified: true,
  };
  const manifestFile = path.join(backupDir, `beauty-dedicated-${stamp}.manifest.json`);
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  restrictBackupPath(manifestFile);

  const verifyDump = readFileSync(dumpFile, 'utf8');
  const verifyHash = createHash('sha256').update(verifyDump).digest('hex');
  if (verifyHash !== sha256) throw new Error('beauty_full_backup_checksum_mismatch');

  console.log(JSON.stringify({
    ok: true,
    verified: true,
    dumpFile,
    manifestFile,
    bytes: dumpStat.size,
    sha256,
    tableCount: tables.rows.length,
    catalogRevisionHint: counts.beauty_catalog_state ?? null,
  }, null, 2));
} finally {
  await client.end().catch(() => {});
}
