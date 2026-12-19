const LIVE_API = 'https://api-m.paypal.com';
const PRODUCTION_WEBHOOK_URL = 'https://ifcdc-barbers-backend696.onrender.com/api/beauty/paypal/sandbox-webhook';
const REQUIRED_FIELDS = [
  'BEAUTY_PAYPAL_CLIENT_ID',
  'BEAUTY_PAYPAL_CLIENT_SECRET',
  'BEAUTY_PAYPAL_PARTNER_ID',
  'BEAUTY_PAYPAL_BN_CODE',
];
const REQUIRED_WEBHOOK_EVENTS = [
  'PAYMENT.CAPTURE.COMPLETED',
  'PAYMENT.CAPTURE.REFUNDED',
  'PAYMENT.CAPTURE.REVERSED',
  'PAYMENT.CAPTURE.DENIED',
  'MERCHANT.PARTNER-CONSENT.REVOKED',
];
const RECOMMENDED_ONBOARDING_EVENTS = ['MERCHANT.ONBOARDING.COMPLETED'];
const DUMMY_TRACKING_ID = '00000000-0000-4000-8000-000000000000';
const SCOPE = {
  partner: 'https://uri.paypal.com/services/customer/partner',
  partnerReferrals: 'https://uri.paypal.com/services/customer/partner-referrals/readwrite',
  merchantIntegrationsRead: 'https://uri.paypal.com/services/customer/merchant-integrations/read',
  authcapture: 'https://uri.paypal.com/services/payments/payment/authcapture',
  realtimepayment: 'https://uri.paypal.com/services/payments/realtimepayment',
  refund: 'https://uri.paypal.com/services/payments/refund',
  partnerFee: 'https://uri.paypal.com/services/payments/partnerfee',
  webhooks: 'https://uri.paypal.com/services/applications/webhooks',
};

const present = (env, key) => Boolean(String(env[key] || '').trim());
const value = (env, key) => String(env[key] || '').trim();

export const beautyLivePaypalReadonlyConstants = {
  LIVE_API,
  PRODUCTION_WEBHOOK_URL,
  REQUIRED_FIELDS,
  REQUIRED_WEBHOOK_EVENTS,
  RECOMMENDED_ONBOARDING_EVENTS,
};

export function beautyLiveFieldPresence(env = process.env) {
  const fields = {};
  for (const key of [
    ...REQUIRED_FIELDS,
    'BEAUTY_PAYPAL_ENV',
    'BEAUTY_PAYPAL_ONBOARDING_ENABLED',
    'BEAUTY_PAYPAL_WEBHOOK_ID',
    'BEAUTY_LIVE_CHECKOUT_ENABLED',
    'BEAUTY_LIVE_CREDENTIAL_CHECK',
    'PAYPAL_CLIENT_ID',
    'PAYPAL_CLIENT_SECRET',
    'PAYPAL_SECRET',
    'PAYPAL_ENV',
    'PAYPAL_WEBHOOK_ID',
  ]) {
    fields[key] = present(env, key);
  }
  const beautyId = value(env, 'BEAUTY_PAYPAL_CLIENT_ID');
  const beautySecret = value(env, 'BEAUTY_PAYPAL_CLIENT_SECRET');
  const bookingId = value(env, 'PAYPAL_CLIENT_ID');
  const bookingSecret = value(env, 'PAYPAL_CLIENT_SECRET') || value(env, 'PAYPAL_SECRET');
  const credentialsSeparated = !(
    (beautyId && bookingId && beautyId === bookingId) ||
    (beautySecret && bookingSecret && beautySecret === bookingSecret)
  );
  return {
    fields,
    requiredPresent: REQUIRED_FIELDS.every((key) => fields[key]),
    missingRequired: REQUIRED_FIELDS.filter((key) => !fields[key]),
    environment: value(env, 'BEAUTY_PAYPAL_ENV') || 'unset',
    liveCheckoutEnabled: value(env, 'BEAUTY_LIVE_CHECKOUT_ENABLED') === '1',
    onboardingEnabled: value(env, 'BEAUTY_PAYPAL_ONBOARDING_ENABLED') === '1',
    credentialCheckRequested: value(env, 'BEAUTY_LIVE_CREDENTIAL_CHECK') === '1',
    credentialsSeparated,
    webhookIdPresent: fields.BEAUTY_PAYPAL_WEBHOOK_ID,
  };
}

function scopeSet(raw) {
  return new Set(String(raw || '').split(/\s+/).filter(Boolean));
}

function hasAny(scopes, names) {
  return names.some((name) => scopes.has(name));
}

function eventNames(webhook) {
  const types = Array.isArray(webhook?.event_types) ? webhook.event_types : [];
  return types.map((item) => (typeof item === 'string' ? item : item?.name)).filter(Boolean);
}

function assertReadOnlyCall(method, url) {
  const parsed = new URL(url);
  if (parsed.origin !== LIVE_API) throw new Error('readonly_host_rejected');
  if (method === 'POST' && parsed.pathname === '/v1/oauth2/token') return;
  if (method !== 'GET') throw new Error('readonly_method_rejected');
  const allowed = [
    /^\/v1\/notifications\/webhooks$/,
    /^\/v1\/customer\/partners\/[^/]+$/,
    /^\/v1\/customer\/partners\/[^/]+\/merchant-integrations$/,
  ];
  if (!allowed.some((pattern) => pattern.test(parsed.pathname))) {
    throw new Error('readonly_path_rejected');
  }
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function runBeautyLivePaypalReadonlyCheck({
  env = process.env,
  fetchImpl = globalThis.fetch,
} = {}) {
  const presence = beautyLiveFieldPresence(env);
  const report = {
    app: 'IFCDC Beauty Marketplace Live',
    liveCheckoutEnabled: presence.liveCheckoutEnabled,
    onboardingEnabled: presence.onboardingEnabled,
    credentialsSeparated: presence.credentialsSeparated,
    environment: presence.environment === 'live' || presence.environment === 'sandbox' || presence.environment === 'unset'
      ? presence.environment
      : 'invalid',
    fields: presence.fields,
    missingRequired: presence.missingRequired,
    liveCallAttempted: false,
    oauthOk: false,
    tokenHasPartnerScope: false,
    tokenHasOnboardingScope: false,
    tokenHasPaymentScope: false,
    tokenHasRefundScope: false,
    tokenHasPartnerFeeScope: false,
    tokenHasWebhookScope: false,
    merchantIntegrationsReachable: false,
    merchantIntegrationsHttpStatus: null,
    onboardedSellerCount: null,
    partnerInfoReachable: false,
    partnerInfoHttpStatus: null,
    webhookListReachable: false,
    webhookListHttpStatus: null,
    productionWebhookRegistered: false,
    requiredWebhookEventsPresent: false,
    missingRequiredWebhookEvents: [...REQUIRED_WEBHOOK_EVENTS],
    recommendedOnboardingEventsPresent: false,
    webhookIdMatchesRegisteredUrl: null,
    paymentsInitiated: false,
    partnerReferralCreated: false,
    blockers: [],
  };

  if (presence.liveCheckoutEnabled) report.blockers.push('live_checkout_must_stay_disabled');
  if (!presence.credentialsSeparated) report.blockers.push('booking_credentials_reused');
  if (!presence.requiredPresent) report.blockers.push('live_credentials_absent');
  if (presence.environment !== 'live') report.blockers.push('beauty_paypal_env_not_live');
  if (!presence.credentialCheckRequested) report.blockers.push('live_credential_check_not_requested');

  const canCallLive = presence.requiredPresent
    && presence.credentialsSeparated
    && presence.environment === 'live'
    && presence.credentialCheckRequested
    && !presence.liveCheckoutEnabled;

  if (!canCallLive) return report;

  const clientId = value(env, 'BEAUTY_PAYPAL_CLIENT_ID');
  const secret = value(env, 'BEAUTY_PAYPAL_CLIENT_SECRET');
  const partnerId = value(env, 'BEAUTY_PAYPAL_PARTNER_ID');
  const bnCode = value(env, 'BEAUTY_PAYPAL_BN_CODE');
  const webhookId = value(env, 'BEAUTY_PAYPAL_WEBHOOK_ID');

  const request = async (method, path) => {
    const url = LIVE_API + path;
    assertReadOnlyCall(method, url);
    const headers = { Accept: 'application/json' };
    if (method === 'POST') {
      headers.Authorization = 'Basic ' + Buffer.from(`${clientId}:${secret}`).toString('base64');
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
    const response = await fetchImpl(url, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: method === 'POST'
        ? headers
        : {
            ...headers,
            Authorization: 'Bearer ' + request.token,
            'PayPal-Partner-Attribution-Id': bnCode,
          },
      ...(method === 'POST' ? { body: 'grant_type=client_credentials' } : {}),
    });
    return { status: response.status, ok: response.ok, body: await readJson(response) };
  };

  report.liveCallAttempted = true;
  let oauth;
  try {
    oauth = await request('POST', '/v1/oauth2/token');
  } catch {
    report.blockers.push('oauth_request_failed');
    return report;
  }
  if (!oauth.ok || typeof oauth.body?.access_token !== 'string' || !oauth.body.access_token) {
    report.blockers.push('oauth_failed');
    return report;
  }
  report.oauthOk = true;
  request.token = oauth.body.access_token;
  const scopes = scopeSet(oauth.body.scope);
  report.tokenHasPartnerScope = scopes.has(SCOPE.partner) || hasAny(scopes, [SCOPE.merchantIntegrationsRead]);
  report.tokenHasOnboardingScope = hasAny(scopes, [SCOPE.partner, SCOPE.partnerReferrals, SCOPE.merchantIntegrationsRead]);
  report.tokenHasPaymentScope = hasAny(scopes, [SCOPE.authcapture, SCOPE.realtimepayment]);
  report.tokenHasRefundScope = scopes.has(SCOPE.refund);
  report.tokenHasPartnerFeeScope = scopes.has(SCOPE.partnerFee);
  report.tokenHasWebhookScope = scopes.has(SCOPE.webhooks);

  const partnerPath = '/v1/customer/partners/' + encodeURIComponent(partnerId);
  try {
    const partner = await request('GET', partnerPath);
    report.partnerInfoHttpStatus = partner.status;
    report.partnerInfoReachable = partner.ok;
  } catch {
    report.blockers.push('partner_info_request_failed');
  }

  try {
    let integrations = await request('GET', partnerPath + '/merchant-integrations');
    if (integrations.status === 400) {
      integrations = await request(
        'GET',
        partnerPath + '/merchant-integrations?tracking_id=' + encodeURIComponent(DUMMY_TRACKING_ID),
      );
    }
    report.merchantIntegrationsHttpStatus = integrations.status;
    report.merchantIntegrationsReachable = integrations.ok || integrations.status === 404;
    const listed = Array.isArray(integrations.body?.merchant_integrations)
      ? integrations.body.merchant_integrations.length
      : integrations.ok && integrations.body?.merchant_id
        ? 1
        : integrations.status === 404
          ? 0
          : null;
    report.onboardedSellerCount = listed;
  } catch {
    report.blockers.push('merchant_integrations_request_failed');
  }

  try {
    const webhooks = await request('GET', '/v1/notifications/webhooks');
    report.webhookListHttpStatus = webhooks.status;
    report.webhookListReachable = webhooks.ok;
    const listed = Array.isArray(webhooks.body?.webhooks) ? webhooks.body.webhooks : [];
    const production = listed.find((item) => item?.url === PRODUCTION_WEBHOOK_URL);
    report.productionWebhookRegistered = Boolean(production);
    const names = production ? eventNames(production) : [];
    report.missingRequiredWebhookEvents = REQUIRED_WEBHOOK_EVENTS.filter((name) => !names.includes(name));
    report.requiredWebhookEventsPresent = Boolean(production) && report.missingRequiredWebhookEvents.length === 0;
    report.recommendedOnboardingEventsPresent = RECOMMENDED_ONBOARDING_EVENTS.every((name) => names.includes(name));
    if (webhookId) {
      report.webhookIdMatchesRegisteredUrl = Boolean(production && production.id === webhookId);
    }
  } catch {
    report.blockers.push('webhook_list_request_failed');
  }

  if (!report.oauthOk) report.blockers.push('oauth_failed');
  if (!report.tokenHasPaymentScope) report.blockers.push('payment_scope_missing');
  if (!report.tokenHasRefundScope) report.blockers.push('refund_scope_missing');
  if (!report.merchantIntegrationsReachable) report.blockers.push('seller_onboarding_api_unreachable');
  if (!report.tokenHasPartnerFeeScope) report.blockers.push('partner_fee_scope_unconfirmed');
  if (report.webhookListReachable && !report.productionWebhookRegistered) {
    report.blockers.push('production_webhook_unregistered');
  }
  if (report.productionWebhookRegistered && !report.requiredWebhookEventsPresent) {
    report.blockers.push('required_webhook_events_missing');
  }

  request.token = '';
  return report;
}

export function beautyLivePaypalReportContainsSecret(report, env = process.env) {
  const serialized = JSON.stringify(report);
  const secrets = [
    'BEAUTY_PAYPAL_CLIENT_ID',
    'BEAUTY_PAYPAL_CLIENT_SECRET',
    'BEAUTY_PAYPAL_PARTNER_ID',
    'BEAUTY_PAYPAL_BN_CODE',
    'BEAUTY_PAYPAL_WEBHOOK_ID',
    'PAYPAL_CLIENT_ID',
    'PAYPAL_CLIENT_SECRET',
    'PAYPAL_SECRET',
    'PAYPAL_WEBHOOK_ID',
  ]
    .map((key) => value(env, key))
    .filter((item) => item.length >= 6);
  const leakedToken = Object.values(report).some((item) => typeof item === 'string' && /access_token|Bearer /i.test(item));
  return secrets.some((secret) => serialized.includes(secret)) || leakedToken;
}
