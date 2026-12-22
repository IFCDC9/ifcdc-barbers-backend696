#!/usr/bin/env node
/**
 * Validates a Founder Beauty catalog intake file.
 * Does not write a database, publish products, or enable checkout.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectBeautyProductionCatalog } from '../beautyProductionCatalogCheck.js';

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const target = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(repoRoot, 'docs', 'beauty-production-catalog-intake.json');

const input = JSON.parse(readFileSync(target, 'utf8'));
const report = inspectBeautyProductionCatalog(input);
console.log(JSON.stringify({ file: path.basename(target), ...report }, null, 2));
process.exit(report.ok ? 0 : 1);
