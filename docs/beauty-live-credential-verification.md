# Beauty live credential verification

Prepared for the dedicated live PayPal application **IFCDC Beauty Marketplace Live**. Updated 19 Dec 2026: the live REST app, live webhook, and Partner Merchant ID are established; PayPal is reviewing the partner application; the production BN code is not yet issued. Live checkout stays closed. This packet does not print credentials, initiate payments, create seller onboarding links, or change Barbers booking or AURA integrations.

## Exact configuration fields

Set these only through a secure channel. Do not paste values into chat, tickets, screenshots, or source control.

| Field | Purpose | Verification value |
| --- | --- | --- |
| `BEAUTY_PAYPAL_CLIENT_ID` | Live client ID of IFCDC Beauty Marketplace Live | Required. Must differ from booking `PAYPAL_CLIENT_ID`. |
| `BEAUTY_PAYPAL_CLIENT_SECRET` | Matching live secret | Required. Must differ from booking `PAYPAL_CLIENT_SECRET` / `PAYPAL_SECRET`. |
| `BEAUTY_PAYPAL_PARTNER_ID` | Live partner merchant ID | Required for seller-status reads. |
| `BEAUTY_PAYPAL_BN_CODE` | Live partner attribution code | Required on marketplace reads. Waiting on PayPal partner authorization as of 19 Dec 2026. |
| `BEAUTY_PAYPAL_ENV` | PayPal environment | `live` only for this credential check, after Founder approval. |
| `BEAUTY_LIVE_CREDENTIAL_CHECK` | Local opt-in for the read-only live call | `1` only while running the check. Not a Render checkout flag. |
| `BEAUTY_PAYPAL_WEBHOOK_ID` | Live webhook ID assigned after URL registration | Required later for signed webhook verification. Not required for the OAuth and capability reads. |
| `BEAUTY_PAYPAL_ONBOARDING_ENABLED` | Seller setup-link generation | Leave unset during this check. |
| `BEAUTY_LIVE_CHECKOUT_ENABLED` | Customer live checkout | Leave unset. |

Do not reuse or change booking `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_SECRET`, `PAYPAL_ENV`, or `PAYPAL_WEBHOOK_ID`. Do not place Beauty credentials in `VITE_*` variables.

Live API host: `https://api-m.paypal.com`

## Read-only capability check

```powershell
$env:BEAUTY_PAYPAL_ENV = 'live'
$env:BEAUTY_LIVE_CREDENTIAL_CHECK = '1'
node scripts/verify-beauty-live-paypal-readonly.mjs
```

Enter the live values with `scripts/enter-beauty-live-credentials.ps1` in a private PowerShell window. That script writes only the gitignored file `.env.beauty-live`. Do not paste values into chat. The check loads `.env.beauty-live` first, then prints booleans, HTTP statuses, missing field names, and webhook event names only.

The check may:

1. Confirm required Beauty fields are present and separated from booking credentials.
2. Exchange the live Beauty client ID and secret for an access token.
3. Inspect token scopes for partner onboarding, payment, refund, partner fee, and webhooks.
4. `GET` partner information and seller merchant-integrations. A missing dummy tracking ID is treated as a reachable onboarding API.
5. `GET` the webhook list and compare the production URL and required events.

The check does not:

- Create orders, captures, refunds, or payouts
- `POST` `/v2/customer/partner-referrals` or generate seller setup links
- Print client IDs, secrets, partner IDs, BN codes, webhook IDs, or access tokens
- Enable `BEAUTY_LIVE_CHECKOUT_ENABLED`
- Change booking `PAYPAL_*` or AURA configuration

Marketplace seller onboarding is confirmed when live OAuth succeeds and the partner merchant-integrations API is reachable. Platform-fee capability is confirmed when the live token includes `https://uri.paypal.com/services/payments/partnerfee`. The Founder still confirms Platform Fee is enabled on IFCDC Beauty Marketplace Live, because PayPal configures that feature on the REST app. Creating a live order with `platform_fees` is outside this check.

Exit codes: `0` live check passed, `1` blocked or failed, `2` prepared but live credentials were not supplied.

## Production webhook URL and events

Register this URL on IFCDC Beauty Marketplace Live:

`https://ifcdc-barbers-backend696.onrender.com/api/beauty/paypal/sandbox-webhook`

Required events processed by the Beauty handler:

- `PAYMENT.CAPTURE.COMPLETED`
- `PAYMENT.CAPTURE.REFUNDED`
- `PAYMENT.CAPTURE.REVERSED`
- `PAYMENT.CAPTURE.DENIED`
- `MERCHANT.PARTNER-CONSENT.REVOKED`

Recommended additional onboarding event:

- `MERCHANT.ONBOARDING.COMPLETED`

Store only the assigned live webhook ID in `BEAUTY_PAYPAL_WEBHOOK_ID`. Do not reuse the booking webhook ID. Unsigned POST currently returns HTTP 400 `webhook_not_verified`. Live signature verification does not require `BEAUTY_LIVE_CHECKOUT_ENABLED=1`.

## Hold

Keep live checkout disabled until credential verification, webhook registration, and final Founder release approval are complete. Do not deploy production, apply production SQL, or create paid infrastructure from this packet.
