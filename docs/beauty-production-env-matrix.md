# Beauty production environment matrix

Prepared 19 Dec 2026. Values are not set by this packet. Live checkout stays closed. Do not reuse booking `PAYPAL_*` or AURA credentials.

| Field | Current hold | Set only after |
| --- | --- | --- |
| `BEAUTY_DATABASE_URL` | Set locally for `ifcdc-beauty-marketplace`; unset on production Render | Founder production deploy approval |
| `DATABASE_URL` | Existing Barbers production URL | No Beauty change |
| `BEAUTY_PAYPAL_CLIENT_ID` | Established on IFCDC Beauty Marketplace Live; not stored locally | Secure Founder entry |
| `BEAUTY_PAYPAL_CLIENT_SECRET` | Established on the live REST app; not stored locally | Secure Founder entry |
| `BEAUTY_PAYPAL_PARTNER_ID` | Established; not stored locally | Secure Founder entry |
| `BEAUTY_PAYPAL_BN_CODE` | Waiting on PayPal partner authorization | PayPal issues the production BN code |
| `BEAUTY_PAYPAL_WEBHOOK_ID` | Live webhook registered; ID not stored locally | Secure Founder entry |
| `BEAUTY_PAYPAL_ENV` | Unset locally | Founder approval of the live credential check |
| `BEAUTY_PAYPAL_ONBOARDING_ENABLED` | Unset | Partner authorization and BN code |
| Production webhook URL | Registered by Founder on the live app | Signed delivery after approved production deploy |
| `BEAUTY_TAX_MODE` / `BEAUTY_TAX_RATE` | Unset on Render | Founder tax approval; prepared rate is `6.625` |
| `BEAUTY_LIVE_CHECKOUT_ENABLED` | Unset | Final Founder release approval |

Booking `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV`, and `PAYPAL_WEBHOOK_ID` stay on the Barbers integration.
