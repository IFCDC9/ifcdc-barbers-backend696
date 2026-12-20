# Beauty production infrastructure preparation

Updated 19 Dec 2026. PayPal is reviewing the IFCDC Beauty Marketplace partner application submitted that day. Live checkout stays closed. Automatic deployment of this candidate stays off. Certified sandbox orders remain on d8ui and are not copied into production.

This packet does not set Render variables, request PayPal credentials, enable live checkout, or deploy production. The Founder later created Free Plan project `ifcdc-beauty-marketplace`. Production SQL is applied only to that dedicated database.

## Current live state

- Production service `srv-d6tmai24d50c73cdi0mg` remains on `e80e8254`. `/beauty-supply` returns 404. Public catalog still lists sandbox test products with stock 0.
- d8ui remains on `99a80a35`. Checkout-config reports sandbox, simulated zero tax, and `liveCheckoutEnabled: false`.
- Production and d8ui Beauty webhook endpoints reject unsigned deliveries with `webhook_not_verified`.
- Founder admin payment config requires an authenticated Founder session. No live Beauty credentials are present in the local environment.
- Beauty Linux regression is published. Push run `50439489825` and pull-request run `50439490576` both succeeded on `557c1e6ac`.
- Founder confirmed the dedicated live REST app, live webhook, and Partner Merchant ID. PayPal acknowledged the partner application on 19 Dec 2026 and is reviewing it. The production BN code is not yet issued.

## Dedicated Beauty production database

Beauty production data must live in a new Supabase project. Do not reuse the Barbers production project `vtkxuagevtiwtoheomjt`. Do not reuse the d8ui sandbox database.

Required configuration after Founder approval:

1. Create a dedicated Supabase project for Beauty production only.
2. Set production `BEAUTY_DATABASE_URL` to that project's transaction pooler URL, IPv4, port 6543.
3. Keep Barbers authentication and booking payments on the existing `DATABASE_URL`.
4. Confirm `BEAUTY_DATABASE_URL` is set and is not equal to `DATABASE_URL`. Production Beauty access fails closed if the dedicated URL is missing or identical to the Barbers URL.
5. Apply production SQL only to the dedicated Beauty database, in this order:
   1. `scripts/migrations/beauty-catalog.sql`
   2. `scripts/migrations/beauty-production-drafts.sql`
   3. `scripts/migrations/beauty-production-seller-accounts.sql`
   4. `scripts/migrations/beauty-production-checkout.sql`
   5. `scripts/migrations/beauty-production-photos.sql`
6. Do not apply sandbox SQL files or certified sandbox order rows to production.

No additional Render web service is required. Beauty continues to run on the existing production API host after a later approved deploy.

### Hosting cost for Founder approval

Public Supabase pricing on 19 Dec 2026:

- Free: $0, 2 active projects, paused after 1 week of inactivity. Unsuitable for a production Beauty database.
- Pro: from $25/month. First project included. Additional projects from $10/month on Micro compute.
- Additional Micro compute is $10/month. Paid plans include $10/month compute credit covering one Micro instance.

If the existing Barbers project already occupies the included Pro compute, the dedicated Beauty project adds $10/month on Micro, before any disk, egress, or compute-size overage. If the organization is still on Free, production Beauty requires moving to Pro at $25/month and then adding the dedicated Micro project. The existing organization plan and invoice were not opened: the Supabase dashboard and GitHub sign-in both required Founder authentication. Do not provision until the Founder confirms the current plan and approves the exact added monthly cost.

Founder approval is required before creating the project or accepting the added monthly cost.

## Real product catalog

No real Beauty product list exists in this repository, HQ, or the public production catalog. Production still serves:

- Sandbox Test Product, Hair care, stock 0
- Customer Checkout Test, Clippers & trimmers, stock 0

The prepared load files are `docs/beauty-production-catalog-draft.json` and `docs/beauty-production-catalog-intake.json`. Both contain empty sellers and products so sandbox test inventory is not treated as real stock. Catalog management steps are in `docs/beauty-production-catalog-management.md`. Validate intake locally with `node scripts/validate-beauty-production-catalog.mjs`. After the dedicated database exists, load real inventory through Founder Manage Store using this contract:

- Seller `status`: `pending`, `approved`, or `suspended`
- Product `status`: `draft`, `published`, or `archived`
- Product `revenueModel`: `resale` or `commission`
- Categories: Clippers & trimmers, Blades & accessories, Hair care, Beard & shaving, Skin & beauty, Braids & locs, Salon essentials
- Pickup products require `pickupLocation`
- Published products require an approved seller
- Public catalog hides wholesale cost and commission

Do not publish sandbox test products as live inventory.

## Tax configuration

Live tax supports the exact rate `BEAUTY_TAX_MODE=configured_rate` and `BEAUTY_TAX_RATE=6.625`. The rate is not rounded to a nearby basis-point value. Integer-cent half-up math still applies to the tax amount. Details are in `docs/beauty-production-tax.md`.

Until Founder approval, leave live tax variables unset on Render. Live checkout stays closed.

## Live PayPal marketplace capabilities

The Founder created the dedicated live application **IFCDC Beauty Marketplace Live**. Verify that application with `docs/beauty-live-credential-verification.md`. Do not print credentials and do not reuse booking `PAYPAL_*`.

Public PayPal requirements for live partner fees:

- Approved marketplace/platform partner
- REST app Platform Fee / `PARTNER_FEE` enabled
- Seller onboarding requests `PAYMENT`, `REFUND`, and `PARTNER_FEE`
- Live API caller account has a confirmed bank account for daily fee settlement
- Live credentials exchanged against `https://api-m.paypal.com`

The read-only check is `scripts/verify-beauty-live-paypal-readonly.mjs`. Local live Beauty credentials remain absent, so the credentialed live call has not run. The production BN code is still pending PayPal review. Render Environment was not opened. d8ui public checkout remains sandbox with live checkout closed. Remaining production fields are listed in `docs/beauty-production-env-matrix.md`.

## Live webhook verification

Prepared live webhook URL after the approved production deploy:

`https://ifcdc-barbers-backend696.onrender.com/api/beauty/paypal/sandbox-webhook`

Use a live Beauty webhook ID in `BEAUTY_PAYPAL_WEBHOOK_ID`. Do not reuse the booking webhook ID.

Subscribe the existing Beauty app to:

- `PAYMENT.CAPTURE.COMPLETED`
- `PAYMENT.CAPTURE.REFUNDED`
- `PAYMENT.CAPTURE.REVERSED`
- `PAYMENT.CAPTURE.DENIED`
- `MERCHANT.PARTNER-CONSENT.REVOKED`

Unsigned POST currently returns 400 `webhook_not_verified` on both hosts. Live signature verification no longer requires `BEAUTY_LIVE_CHECKOUT_ENABLED=1`. Customer checkout stays closed while webhook readiness is established. Do not enable live checkout in this preparation turn.

## Final activation checklist

Complete only after Founder approval of each gated item. Keep automatic deployment off. Keep live checkout disabled until the last Founder release action.

- [x] Linux Ubuntu regression green on PR #42 head `557c1e6ac`
- [x] Dedicated Beauty production database created after Founder Free Plan project creation
- [ ] `BEAUTY_DATABASE_URL` set on production and different from `DATABASE_URL`
- [x] Production Beauty SQL applied only to that dedicated database
- [ ] Real catalog intake supplied and validated; sandbox test products removed from production Beauty data
- [ ] PayPal partner authorization and production BN code received
- [ ] Existing live Beauty PayPal app capabilities verified without printing credentials
- [ ] Live Beauty credentials remain `BEAUTY_PAYPAL_*` and differ from booking `PAYPAL_*`
- [ ] `BEAUTY_PAYPAL_ENV=live` only after Founder approval
- [ ] Live seller authorization verified for each production seller
- [ ] Live partner fee and refund capabilities confirmed on the existing Beauty app
- [ ] Live Beauty webhook registered; `BEAUTY_PAYPAL_WEBHOOK_ID` set
- [ ] Founder-approved exact tax rate configured, including 6.625% if that is the approved rate
- [ ] Candidate deployed to production only after Founder deploy approval
- [ ] Signed live webhook delivery verified
- [ ] `BEAUTY_LIVE_CHECKOUT_ENABLED=1` only after final Founder release approval

The production deployment checklist and rollback procedure are in `docs/beauty-production-deployment.md`.

## Hold

Do not merge PR #42 from this packet. Do not deploy production. Do not enable live checkout. Preserve certified sandbox records on d8ui. The current prelaunch packet is `docs/beauty-production-deployment.md`.
