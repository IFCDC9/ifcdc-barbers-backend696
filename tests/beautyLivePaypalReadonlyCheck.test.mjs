import test from 'node:test';
import assert from 'node:assert/strict';
import {
  beautyLiveFieldPresence,
  beautyLivePaypalReadonlyConstants,
  beautyLivePaypalReportContainsSecret,
  runBeautyLivePaypalReadonlyCheck,
} from '../beautyLivePaypalReadonlyCheck.js';

const liveEnv = {
  BEAUTY_PAYPAL_CLIENT_ID: 'beauty-live-client',
  BEAUTY_PAYPAL_CLIENT_SECRET: 'beauty-live-secret',
  BEAUTY_PAYPAL_PARTNER_ID: 'BEAUTYPARTNER1',
  BEAUTY_PAYPAL_BN_CODE: 'IFCDC_BEAUTY_BN',
  BEAUTY_PAYPAL_ENV: 'live',
  BEAUTY_LIVE_CREDENTIAL_CHECK: '1',
  PAYPAL_CLIENT_ID: 'booking-client',
  PAYPAL_CLIENT_SECRET: 'booking-secret',
};

test('field presence never treats booking credentials as Beauty credentials', () => {
  const presence = beautyLiveFieldPresence({
    PAYPAL_CLIENT_ID: 'booking-client',
    PAYPAL_CLIENT_SECRET: 'booking-secret',
  });
  assert.equal(presence.requiredPresent, false);
  assert.deepEqual(presence.missingRequired, beautyLivePaypalReadonlyConstants.REQUIRED_FIELDS);
  assert.equal(presence.credentialsSeparated, true);
  assert.equal(presence.liveCheckoutEnabled, false);
});

test('absent live credentials skip PayPal and keep checkout closed', async () => {
  let called = false;
  const report = await runBeautyLivePaypalReadonlyCheck({
    env: {},
    fetchImpl: async () => {
      called = true;
      throw new Error('should not call PayPal');
    },
  });
  assert.equal(called, false);
  assert.equal(report.liveCallAttempted, false);
  assert.equal(report.paymentsInitiated, false);
  assert.equal(report.partnerReferralCreated, false);
  assert.ok(report.blockers.includes('live_credentials_absent'));
  assert.equal(beautyLivePaypalReportContainsSecret(report, liveEnv), false);
});

test('live check refuses reused booking credentials and enabled checkout', async () => {
  const reused = await runBeautyLivePaypalReadonlyCheck({
    env: { ...liveEnv, PAYPAL_CLIENT_ID: liveEnv.BEAUTY_PAYPAL_CLIENT_ID },
    fetchImpl: async () => {
      throw new Error('should not call PayPal');
    },
  });
  assert.equal(reused.liveCallAttempted, false);
  assert.ok(reused.blockers.includes('booking_credentials_reused'));

  const checkout = await runBeautyLivePaypalReadonlyCheck({
    env: { ...liveEnv, BEAUTY_LIVE_CHECKOUT_ENABLED: '1' },
    fetchImpl: async () => {
      throw new Error('should not call PayPal');
    },
  });
  assert.equal(checkout.liveCallAttempted, false);
  assert.ok(checkout.blockers.includes('live_checkout_must_stay_disabled'));
});

test('read-only live check reports onboarding and platform-fee capability without leaking secrets', async () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET' });
    if (url.endsWith('/v1/oauth2/token')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          access_token: 'live-access-token-value',
          scope: [
            'https://uri.paypal.com/services/customer/partner',
            'https://uri.paypal.com/services/customer/partner-referrals/readwrite',
            'https://uri.paypal.com/services/payments/payment/authcapture',
            'https://uri.paypal.com/services/payments/refund',
            'https://uri.paypal.com/services/payments/partnerfee',
            'https://uri.paypal.com/services/applications/webhooks',
          ].join(' '),
        }),
      };
    }
    if (url.endsWith('/v1/notifications/webhooks')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          webhooks: [{
            id: 'WH-LIVE-BEAUTY',
            url: beautyLivePaypalReadonlyConstants.PRODUCTION_WEBHOOK_URL,
            event_types: beautyLivePaypalReadonlyConstants.REQUIRED_WEBHOOK_EVENTS.map((name) => ({ name })),
          }],
        }),
      };
    }
    if (url.includes('/merchant-integrations')) {
      return { ok: false, status: 404, json: async () => ({ name: 'RESOURCE_NOT_FOUND' }) };
    }
    if (url.includes('/v1/customer/partners/')) {
      return { ok: true, status: 200, json: async () => ({ partner_id: 'BEAUTYPARTNER1' }) };
    }
    throw new Error('unexpected url');
  };

  const report = await runBeautyLivePaypalReadonlyCheck({
    env: { ...liveEnv, BEAUTY_PAYPAL_WEBHOOK_ID: 'WH-LIVE-BEAUTY' },
    fetchImpl,
  });

  assert.equal(report.liveCallAttempted, true);
  assert.equal(report.oauthOk, true);
  assert.equal(report.tokenHasPaymentScope, true);
  assert.equal(report.tokenHasRefundScope, true);
  assert.equal(report.tokenHasPartnerFeeScope, true);
  assert.equal(report.merchantIntegrationsReachable, true);
  assert.equal(report.onboardedSellerCount, 0);
  assert.equal(report.productionWebhookRegistered, true);
  assert.equal(report.requiredWebhookEventsPresent, true);
  assert.equal(report.webhookIdMatchesRegisteredUrl, true);
  assert.equal(report.paymentsInitiated, false);
  assert.equal(report.partnerReferralCreated, false);
  assert.equal(report.liveCheckoutEnabled, false);
  assert.deepEqual(report.blockers, []);
  assert.equal(beautyLivePaypalReportContainsSecret(report, { ...liveEnv, BEAUTY_PAYPAL_WEBHOOK_ID: 'WH-LIVE-BEAUTY' }), false);
  assert.equal(JSON.stringify(report).includes('live-access-token-value'), false);
  assert.ok(calls.every((call) => call.url.startsWith('https://api-m.paypal.com/')));
  assert.ok(calls.every((call) => call.method === 'GET' || call.url.endsWith('/v1/oauth2/token')));
  assert.equal(calls.some((call) => /orders|captures|refund|partner-referrals/.test(call.url)), false);
});

test('missing partner-fee scope stays a capability blocker without initiating payment', async () => {
  const report = await runBeautyLivePaypalReadonlyCheck({
    env: liveEnv,
    fetchImpl: async (url) => {
      if (url.endsWith('/v1/oauth2/token')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'token',
            scope: [
              'https://uri.paypal.com/services/customer/partner',
              'https://uri.paypal.com/services/payments/payment/authcapture',
              'https://uri.paypal.com/services/payments/refund',
            ].join(' '),
          }),
        };
      }
      if (url.includes('/merchant-integrations')) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => ({ webhooks: [] }) };
    },
  });
  assert.equal(report.oauthOk, true);
  assert.equal(report.tokenHasPartnerFeeScope, false);
  assert.equal(report.paymentsInitiated, false);
  assert.ok(report.blockers.includes('partner_fee_scope_unconfirmed'));
  assert.ok(report.blockers.includes('production_webhook_unregistered'));
});
