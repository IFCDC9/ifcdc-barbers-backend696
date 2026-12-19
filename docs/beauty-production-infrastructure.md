# Beauty production infrastructure preparation

Prepared 18 Dec 2026 for Founder approval. Live checkout stays closed. Automatic deployment of this candidate stays off. Certified sandbox orders remain on d8ui and are not copied into production.

This packet does not create a database, apply SQL, set Render variables, request PayPal credentials, enable live checkout, or deploy production.

## Current live state

- Production service `srv-d6tmai24d50c73cdi0mg` remains on `e80e8254`. `/beauty-supply` returns 404. Public catalog still lists sandbox test products with stock 0.
- d8ui remains on `99a80a35`. Checkout-config reports sandbox, simulated zero tax, and `liveCheckoutEnabled: false`.
- Production and d8ui Beauty webhook endpoints reject unsigned deliveries with `webhook_not_verified`.
- Founder admin payment config requires an authenticated Founder session. No live Beauty credentials are present in the local environment.
- GitHub token scopes remain `gist`, `read:org`, `repo`. Repository Actions workflows remain unpublished.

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
6. Do not apply sandbox SQL files or certified sandbox order rows to production.

No additional Render web service is required. Beauty continues to run on the existing production API host after a later approved deploy.

### Hosting cost for Founder approval

Public Supabase pricing on 18 Dec 2026:

- Free: $0, 2 active projects, paused after 1 week of inactivity. Unsuitable for a production Beauty database.
- Pro: from $25/month. First project included. Additional projects from $10/month on Micro compute.
- Additional Micro compute is $10/month. Paid plans include $10/month compute credit covering one Micro instance.

If the existing Barbers project already occupies the included Pro compute, the dedicated Beauty project adds about $10/month on Micro. If the organization is still on Free, production Beauty requires moving to Pro and then adding the dedicated project. Current organization plan and invoice were not opened in this turn.

Founder approval is required before creating the project or accepting the added monthly cost.

## Real product catalog

No real Beauty product list exists in this repository, HQ, or the public production catalog. Production still serves:

- Sandbox Test Product, Hair care, stock 0
- Customer Checkout Test, Clippers & trimmers, stock 0

The prepared load file is `docs/beauty-production-catalog-draft.json`. It contains empty sellers and products so sandbox test inventory is not treated as real stock. After the dedicated database exists, load real inventory through Founder Manage Store using this contract:

- Seller `status`: `pending`, `approved`, or `suspended`
- Product `status`: `draft`, `published`, or `archived`
- Product `revenueModel`: `resale` or `commission`
- Categories: Clippers & trimmers, Blades & accessories, Hair care, Beard & shaving, Skin & beauty, Braids & locs, Salon essentials
- Pickup products require `pickupLocation`
- Published products require an approved seller
- Public catalog hides wholesale cost and commission

Do not publish sandbox test products as live inventory.

## Tax configuration

Live tax uses `BEAUTY_TAX_MODE=configured_bps` and integer `BEAUTY_TAX_BPS` from 0 to 2000. Tax applies to the product subtotal only. Pickup shipping stays zero. Sandbox remains simulated zero tax.

Applicable rate is not yet Founder-approved. IFCDC operates in New Jersey. The NJ Division of Taxation statewide sales-tax rate is 6.625% on most tangible personal property. Clippers, blades, and grooming products are generally taxable. Most clothing is exempt; Beauty tools and grooming items are not clothing.

The current live gate accepts integer basis points only. 6.625% is 662.5 basis points and cannot be stored as an integer `BEAUTY_TAX_BPS`. Founder must approve:

1. Pickup jurisdiction and pickup location
2. Whether every listed Beauty product is taxable
3. The integer basis-point value to configure, or a later code change that can represent 6.625%

Until that approval, leave `BEAUTY_TAX_MODE` and `BEAUTY_TAX_BPS` unset. Live checkout stays closed.

## Live PayPal marketplace capabilities

Verify the existing Beauty app. Do not request new credentials and do not reuse booking `PAYPAL_*`.

Public PayPal requirements for live partner fees:

- Approved marketplace/platform partner
- REST app Platform Fee / `PARTNER_FEE` enabled
- Seller onboarding requests `PAYMENT`, `REFUND`, and `PARTNER_FEE`
- Live API caller account has a confirmed bank account for daily fee settlement
- Live credentials exchanged against `https://api-m.paypal.com`

This turn could not complete a credentialed live check. Local live Beauty credentials are absent. Render Environment was not opened. Founder admin config on d8ui and production returned `authentication_required`. d8ui public checkout remains sandbox with live checkout closed.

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

Unsigned POST currently returns 400 `webhook_not_verified` on both hosts. On this candidate, live webhook handling stays closed until `BEAUTY_LIVE_CHECKOUT_ENABLED=1`. Signed live delivery therefore remains a later activation step after Founder release approval. Do not enable live checkout in this preparation turn.

## Final activation checklist

Complete only after Founder approval of each gated item. Keep automatic deployment off. Keep live checkout disabled until the last Founder release action.

- [ ] GitHub `workflow` scope granted and Linux Ubuntu regression green
- [ ] Dedicated Beauty production database created after cost approval
- [ ] `BEAUTY_DATABASE_URL` set on production and different from `DATABASE_URL`
- [ ] Production Beauty SQL applied only to that dedicated database
- [ ] Real catalog loaded; sandbox test products removed from production Beauty data
- [ ] Existing live Beauty PayPal app capabilities verified without new credentials
- [ ] Live Beauty credentials remain `BEAUTY_PAYPAL_*` and differ from booking `PAYPAL_*`
- [ ] `BEAUTY_PAYPAL_ENV=live` only after Founder approval
- [ ] Live seller authorization verified for each production seller
- [ ] Live partner fee and refund capabilities confirmed on the existing Beauty app
- [ ] Live Beauty webhook registered; `BEAUTY_PAYPAL_WEBHOOK_ID` set
- [ ] Founder-approved tax mode and integer basis points configured
- [ ] Candidate deployed to production only after Founder deploy approval
- [ ] Signed live webhook delivery verified
- [ ] `BEAUTY_LIVE_CHECKOUT_ENABLED=1` only after final Founder release approval

## Hold

Do not merge PR #42 from this packet. Do not deploy production. Do not apply production SQL. Do not enable live checkout. Preserve certified sandbox records on d8ui.
