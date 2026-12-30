/**
 * Beauty Supply IP complaint notices.
 * Prepared by IFCDC.
 * Uses the existing Postmark transactional path and verified MAIL_FROM sender.
 * Resend fallback is disabled for this workflow.
 */
import { createRequire } from 'node:module';
import { BEAUTY_IP_NOTIFY_EMAIL } from './beautyIpReporting.js';

const require = createRequire(import.meta.url);
const { deliverTransactionalEmail } = require('./emailDelivery.cjs');

export const BEAUTY_IP_NOTIFY_TEMPLATE = 'beauty_ip_notice';

export function beautyIpNotifyIdempotencyKey(caseRef) {
  return `beauty-ip-notify:${String(caseRef || '').trim()}`;
}

export function buildBeautyIpNotice(complaint) {
  const text = [
    `Case ${complaint.caseRef}`,
    `Type: ${complaint.complaintType}`,
    `AURA category: ${complaint.auraCategory} (${complaint.auraConfidence})`,
    `AURA note: ${complaint.auraRationale}`,
    `Rights holder: ${complaint.rightsHolder}`,
    `Product: ${complaint.productName || 'not supplied'}`,
    `Seller: ${complaint.sellerName || 'not supplied'}`,
    `Listing: ${complaint.listingUrl || 'not supplied'}`,
    'AURA categorized this complaint and notified the Founder. Enforcement remains with an authorized human administrator.',
    'Reporter contact is stored on the compliance dashboard and is omitted from this notice body.',
    'Prepared by IFCDC.',
  ].join('\n');
  return {
    to: BEAUTY_IP_NOTIFY_EMAIL,
    subject: `IFCDC Beauty IP complaint ${complaint.caseRef}`,
    text,
    html: `<pre>${text.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]))}</pre>`,
    templateId: BEAUTY_IP_NOTIFY_TEMPLATE,
    idempotencyKey: beautyIpNotifyIdempotencyKey(complaint.caseRef),
    allowResendFallback: false,
    label: BEAUTY_IP_NOTIFY_TEMPLATE,
  };
}

function classifyNotifyResult(result) {
  if (result?.success === true && result?.duplicate === true && (result.status === 'sent' || result.status === 'in_flight')) {
    return {
      notifyStatus: result.status === 'sent' ? 'notified' : 'pending',
      duplicate: true,
      skipped: true,
      provider: result.provider || 'postmark',
      messageId: result.messageId || null,
    };
  }
  if (result?.success === true && result?.duplicate === true && result.status === 'uncertain') {
    return {
      notifyStatus: 'notify_failed',
      duplicate: true,
      skipped: true,
      uncertain: true,
      provider: 'postmark',
      messageId: null,
    };
  }
  if (result?.success === true) {
    return {
      notifyStatus: 'notified',
      duplicate: false,
      skipped: false,
      provider: result.provider || 'postmark',
      messageId: result.messageId || null,
    };
  }
  if (result?.error === 'postmark_not_configured') {
    return {
      notifyStatus: 'notify_unavailable',
      duplicate: false,
      skipped: false,
      provider: null,
      messageId: null,
    };
  }
  return {
    notifyStatus: 'notify_failed',
    duplicate: false,
    skipped: false,
    uncertain: result?.uncertain === true,
    provider: result?.provider || null,
    messageId: null,
  };
}

export function createBeautyIpPostmarkNotifier(deps = {}) {
  const deliver = deps.deliverTransactionalEmail || deliverTransactionalEmail;
  return async function notifyBeautyIpComplaint(complaint) {
    const notice = buildBeautyIpNotice(complaint);
    const result = await deliver({
      ...notice,
      ledger: deps.ledger,
      fetchImpl: deps.fetchImpl,
      sendResend: async () => {
        throw new Error('resend_disabled_for_beauty_ip');
      },
    });
    if (result?.provider === 'resend' || result?.fallbackUsed === true) {
      return {
        notifyStatus: 'notify_failed',
        duplicate: false,
        skipped: false,
        provider: null,
        messageId: null,
      };
    }
    return classifyNotifyResult(result);
  };
}
