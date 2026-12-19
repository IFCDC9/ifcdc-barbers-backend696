#!/usr/bin/env node
/**
 * Read-only live Beauty PayPal capability check.
 * Prints field presence and capability booleans only.
 * Does not print credentials, tokens, partner IDs, BN codes, or webhook IDs.
 * Does not create orders, captures, refunds, or seller onboarding links.
 */
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  beautyLivePaypalReportContainsSecret,
  runBeautyLivePaypalReadonlyCheck,
} from '../beautyLivePaypalReadonlyCheck.js';

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
dotenv.config({ path: path.join(repoRoot, '.env.beauty-live'), override: false });
dotenv.config({ path: path.join(repoRoot, '.env'), override: false });
dotenv.config({ path: path.join(repoRoot, 'backend', '.env'), override: false });

const report = await runBeautyLivePaypalReadonlyCheck();
if (beautyLivePaypalReportContainsSecret(report)) {
  console.error('Refusing to print a report that contains credential material.');
  process.exit(1);
}

console.log(JSON.stringify(report, null, 2));

if (report.liveCheckoutEnabled) process.exit(1);
if (!report.liveCallAttempted) process.exit(2);
if (report.blockers.length) process.exit(1);
process.exit(0);
