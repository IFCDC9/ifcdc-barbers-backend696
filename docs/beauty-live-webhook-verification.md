# Beauty live webhook verification

Live checkout stays closed. This plan prepares verification. It does not register a webhook, set a webhook ID, or enable live handling.

## Endpoint

After an approved production deploy of this candidate, register:

`https://ifcdc-barbers-backend696.onrender.com/api/beauty/paypal/sandbox-webhook`

Use the live Beauty webhook ID in `BEAUTY_PAYPAL_WEBHOOK_ID`. Do not reuse booking `PAYPAL_WEBHOOK_ID`.

## Events

- `PAYMENT.CAPTURE.COMPLETED`
- `PAYMENT.CAPTURE.REFUNDED`
- `PAYMENT.CAPTURE.REVERSED`
- `PAYMENT.CAPTURE.DENIED`
- `MERCHANT.PARTNER-CONSENT.REVOKED`

## Current probe

Unsigned POST to the d8ui and production Beauty webhook URLs returns HTTP 400 `webhook_not_verified`.

## Verification sequence after Founder approval

1. Confirm the existing live Beauty app, without requesting new credentials.
2. Register the production webhook URL on that app.
3. Store only the assigned live webhook ID in `BEAUTY_PAYPAL_WEBHOOK_ID`.
4. Keep `BEAUTY_LIVE_CHECKOUT_ENABLED` unset until final release approval.
5. After live checkout is authorized, send a signed PayPal delivery and confirm the event is stored as verified.

On this candidate, live webhook handling remains closed while live checkout is disabled. Signed live verification is therefore a final activation step, not a preparation-step action.
