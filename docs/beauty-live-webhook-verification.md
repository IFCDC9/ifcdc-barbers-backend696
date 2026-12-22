# Beauty live webhook verification

Live checkout stays closed. Signature verification is independent of customer checkout activation.

Register the production URL on the dedicated live application **IFCDC Beauty Marketplace Live**.

## Endpoint

After an approved production deploy of this candidate, register:

`https://ifcdc-barbers-backend696.onrender.com/api/beauty/paypal/sandbox-webhook`

Use the live Beauty webhook ID in `BEAUTY_PAYPAL_WEBHOOK_ID`. Do not reuse booking `PAYPAL_WEBHOOK_ID`.

## Events

Required events processed by the Beauty handler:

- `PAYMENT.CAPTURE.COMPLETED`
- `PAYMENT.CAPTURE.REFUNDED`
- `PAYMENT.CAPTURE.REVERSED`
- `PAYMENT.CAPTURE.DENIED`
- `MERCHANT.PARTNER-CONSENT.REVOKED`

Recommended additional onboarding event:

- `MERCHANT.ONBOARDING.COMPLETED`

## Separation from checkout

Live webhook signature verification requires configured live Beauty credentials and `BEAUTY_PAYPAL_WEBHOOK_ID`. It does not require `BEAUTY_LIVE_CHECKOUT_ENABLED=1`. Customer checkout stays closed until that checkout flag and the other live gates pass.

Unsigned POST currently returns HTTP 400 `webhook_not_verified`.

## Verification sequence after Founder approval

1. Confirm the dedicated live application IFCDC Beauty Marketplace Live, without printing credentials.
2. Register the production webhook URL on that app.
3. Store only the assigned live webhook ID in `BEAUTY_PAYPAL_WEBHOOK_ID`.
4. Keep `BEAUTY_LIVE_CHECKOUT_ENABLED` unset.
5. Send a signed PayPal delivery and confirm the event is stored as verified.

Do not enable live checkout to complete webhook readiness.
