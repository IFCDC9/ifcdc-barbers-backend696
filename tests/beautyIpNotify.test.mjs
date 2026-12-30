/**
 * Beauty IP Postmark-only notice delivery.
 * Prepared by IFCDC.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  beautyIpNotifyIdempotencyKey,
  buildBeautyIpNotice,
  createBeautyIpPostmarkNotifier,
} from '../beautyIpNotify.js';

const require = createRequire(import.meta.url);
const { deliverTransactionalEmail, createSqlLedger } = require('../emailDelivery.cjs');

const complaint = {
  caseRef: 'IP-20261230-79A59367',
  complaintType: 'counterfeit',
  auraCategory: 'counterfeit',
  auraConfidence: 'high',
  auraRationale: 'The complaint describes suspected counterfeit or inauthentic goods.',
  rightsHolder: 'IFCDC Production Test',
  productName: 'PRODUCTION TEST LISTING - NOT A REAL PRODUCT',
  sellerName: 'PRODUCTION TEST SELLER - DO NOT SUSPEND',
  listingUrl: 'https://ifcdcbarbersapp.com/beauty-supply',
};

test('Beauty IP notice uses Postmark template fields and omits reporter contact', () => {
  const notice = buildBeautyIpNotice(complaint);
  assert.equal(notice.to, 'service@ifcdc.org');
  assert.equal(notice.templateId, 'beauty_ip_notice');
  assert.equal(notice.allowResendFallback, false);
  assert.equal(notice.idempotencyKey, beautyIpNotifyIdempotencyKey(complaint.caseRef));
  assert.match(notice.subject, /IFCDC Beauty IP complaint IP-20261230-79A59367/);
  assert.match(notice.text, /Prepared by IFCDC/);
  assert.equal(notice.text.includes('reporterEmail'), false);
});

test('Beauty IP notifier refuses Resend fallback and records Postmark success', async () => {
  const calls = [];
  const notify = createBeautyIpPostmarkNotifier({
    deliverTransactionalEmail: async (input) => {
      calls.push(input);
      assert.equal(input.allowResendFallback, false);
      assert.equal(input.to, 'service@ifcdc.org');
      return { success: true, provider: 'postmark', messageId: 'pm-beauty-ip', fallbackUsed: false };
    },
  });
  const result = await notify(complaint);
  assert.equal(result.notifyStatus, 'notified');
  assert.equal(result.provider, 'postmark');
  assert.equal(calls.length, 1);
});

test('Postmark-only delivery does not call Resend when Postmark is unset or rejects', async () => {
  const previous = process.env.POSTMARK_SERVER_TOKEN;
  const previousFrom = process.env.MAIL_FROM;
  process.env.MAIL_FROM = 'IFCDC Barbers <service@ifcdcbarbersapp.com>';
  const claims = new Map();
  const ledger = {
    async claim(key) {
      const current = claims.get(key);
      if (!current || current === 'failed') {
        claims.set(key, 'in_flight');
        return { claimed: true, status: 'in_flight' };
      }
      return { claimed: false, status: current };
    },
    async mark(key, status) {
      claims.set(key, status);
    },
  };
  let resendCalls = 0;
  try {
    delete process.env.POSTMARK_SERVER_TOKEN;
    const unset = await deliverTransactionalEmail({
      ledger,
      allowResendFallback: false,
      sendResend: async () => {
        resendCalls += 1;
        return { success: true, provider: 'resend', messageId: 're-blocked' };
      },
      to: 'service@ifcdc.org',
      subject: 'IFCDC Beauty IP complaint IP-20261230-79A59367',
      text: 'Case IP-20261230-79A59367',
      html: '<pre>Case IP-20261230-79A59367</pre>',
      templateId: 'beauty_ip_notice',
      idempotencyKey: 'beauty-ip-notify:IP-20261230-79A59367',
    });
    assert.equal(unset.success, false);
    assert.equal(unset.error, 'postmark_not_configured');
    assert.equal(unset.fallbackUsed, false);
    assert.equal(resendCalls, 0);

    process.env.POSTMARK_SERVER_TOKEN = 'fixture-postmark-token';
    const rejected = await deliverTransactionalEmail({
      ledger,
      allowResendFallback: false,
      fetchImpl: async () => ({
        status: 422,
        async json() { return { ErrorCode: 300, Message: 'rejected' }; },
      }),
      sendResend: async () => {
        resendCalls += 1;
        return { success: true, provider: 'resend', messageId: 're-blocked' };
      },
      to: 'service@ifcdc.org',
      subject: 'IFCDC Beauty IP complaint IP-20261230-79A59367',
      text: 'Case IP-20261230-79A59367',
      html: '<pre>Case IP-20261230-79A59367</pre>',
      templateId: 'beauty_ip_notice',
      idempotencyKey: 'beauty-ip-notify:IP-20261230-79A59367',
    });
    assert.equal(rejected.success, false);
    assert.equal(rejected.fallbackUsed, false);
    assert.equal(resendCalls, 0);

    const sent = await deliverTransactionalEmail({
      ledger,
      allowResendFallback: false,
      fetchImpl: async (url, init) => {
        assert.equal(String(url).includes('api.postmarkapp.com/email'), true);
        assert.equal(String(init.body).includes('service@ifcdc.org'), true);
        return {
          status: 200,
          async json() { return { ErrorCode: 0, MessageID: 'pm-1' }; },
        };
      },
      sendResend: async () => {
        resendCalls += 1;
        return { success: true, provider: 'resend', messageId: 're-blocked' };
      },
      to: 'service@ifcdc.org',
      subject: 'IFCDC Beauty IP complaint IP-20261230-79A59367',
      text: 'Case IP-20261230-79A59367',
      html: '<pre>Case IP-20261230-79A59367</pre>',
      templateId: 'beauty_ip_notice',
      idempotencyKey: 'beauty-ip-notify:IP-20261230-79A59367',
    });
    assert.equal(sent.success, true);
    assert.equal(sent.provider, 'postmark');
    assert.equal(sent.fallbackUsed, false);

    const duplicate = await deliverTransactionalEmail({
      ledger,
      allowResendFallback: false,
      fetchImpl: async () => {
        throw new Error('duplicate send should not call Postmark');
      },
      to: 'service@ifcdc.org',
      subject: 'IFCDC Beauty IP complaint IP-20261230-79A59367',
      text: 'Case IP-20261230-79A59367',
      html: '<pre>Case IP-20261230-79A59367</pre>',
      templateId: 'beauty_ip_notice',
      idempotencyKey: 'beauty-ip-notify:IP-20261230-79A59367',
    });
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.status, 'sent');
    assert.equal(resendCalls, 0);
  } finally {
    if (previous == null) delete process.env.POSTMARK_SERVER_TOKEN;
    else process.env.POSTMARK_SERVER_TOKEN = previous;
    if (previousFrom == null) delete process.env.MAIL_FROM;
    else process.env.MAIL_FROM = previousFrom;
  }
});

test('createSqlLedger remains available for the existing Postmark claim table', () => {
  assert.equal(typeof createSqlLedger, 'function');
});
