#!/usr/bin/env node
/**
 * Confirms the production Beauty SQL packet is present and isolated.
 * Does not connect to any database and does not apply SQL.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const files = [
  'scripts/migrations/beauty-catalog.sql',
  'scripts/migrations/beauty-production-drafts.sql',
  'scripts/migrations/beauty-production-seller-accounts.sql',
  'scripts/migrations/beauty-production-checkout.sql',
  'scripts/migrations/beauty-production-photos.sql',
  'scripts/migrations/beauty-ip-reporting.sql',
];
const forbidden = [
  'vtkxuagevtiwtoheomjt',
  'a4454460-0f5b-49e5-87f5-b2f4b240c24a',
  '60c7b74d-fd09-4f65-8e18-0498b77bdf0b',
  'd5932177-1c5b-410c-9c4e-3d175370ff60',
  'beauty-sandbox-operations.sql',
];

const report = { ok: true, files: [], blockers: [] };
for (const relative of files) {
  const full = path.join(repoRoot, relative);
  let sql = '';
  try {
    sql = readFileSync(full, 'utf8');
  } catch {
    report.ok = false;
    report.blockers.push(`missing:${relative}`);
    report.files.push({ file: relative, present: false });
    continue;
  }
  const hasBegin = /\bBEGIN;/.test(sql);
  const hasCommit = /\bCOMMIT;/.test(sql);
  const hits = forbidden.filter((item) => sql.includes(item));
  if (!hasBegin || !hasCommit || hits.length) {
    report.ok = false;
    if (!hasBegin) report.blockers.push(`missing_begin:${relative}`);
    if (!hasCommit) report.blockers.push(`missing_commit:${relative}`);
    for (const hit of hits) report.blockers.push(`forbidden:${relative}:${hit}`);
  }
  report.files.push({ file: relative, present: true, hasBegin, hasCommit, forbiddenHits: hits.length });
}

console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
