# Beauty Supply production release candidate

Sandbox certification of the previous zero-commission model is accepted. The Founder has accepted the revised model: one $2.50 buyer platform fee plus a 5% seller commission. This revision prepares production activation and leaves live payments closed. `BEAUTY_LIVE_CHECKOUT_ENABLED` stays unset. Do not switch `BEAUTY_PAYPAL_ENV` to live, and do not reuse booking `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV`, or `PAYPAL_WEBHOOK_ID`.

## Certified sandbox safeguards kept

- One $2.50 buyer platform fee per completed order
- 5% seller commission on the product subtotal for new quotes
- Buyer fee and seller commission recorded separately and allocated to IFCDC through PayPal marketplace platform fees
- Product refund returns the product price
- PayPal reverses a proportional platform-amount share, rounded half-up to the nearest cent
- The certified $10 refund of a $12.50 zero-commission capture remains $2.00 returned and $0.50 retained
- A new $10 order captures a $3.00 IFCDC platform amount; a $10 product refund returns $2.40 and retains $0.60
- Restock stays one Founder action after a completed refund, reconciled fee, and confirmed returned merchandise
- Duplicate payment and refund keys stay in place

## Database routing

Barbers authentication stays on `DATABASE_URL`. Beauty catalog, seller accounts, drafts, inventory, payments, and refunds use `BEAUTY_DATABASE_URL` whenever that URL is set, even while live checkout is closed.

- If `BEAUTY_DATABASE_URL` equals `DATABASE_URL`, Beauty data access fails closed.
- The production service `srv-d6tmai24d50c73cdi0mg` does not fall back to the Barbers database.
- The d8ui sandbox service may keep using its isolated `DATABASE_URL` when `BEAUTY_DATABASE_URL` is unset.

## Production gates

Live checkout can open only when all of these are true:

1. `BEAUTY_LIVE_CHECKOUT_ENABLED=1`
2. Dedicated live Beauty marketplace credentials are configured
3. Beauty credentials are different from booking PayPal credentials
4. `BEAUTY_DATABASE_URL` is set and is not the Barbers `DATABASE_URL`
5. `BEAUTY_TAX_MODE=configured_bps` and `BEAUTY_TAX_BPS` is an integer from 0 to 2000
6. `BEAUTY_PAYPAL_WEBHOOK_ID` is the live Beauty webhook ID
7. The process is not the d8ui sandbox service

Until those gates pass, customer checkout continues to report that real payments are not open. When live checkout is enabled, the storefront shows PayPal branding, tax, and the payable total.

## Tax

Sandbox orders keep simulated zero tax. Live orders add tax on the product subtotal only, using integer half-up cents. Shipping stays pickup-only and zero. A product refund returns the product price plus the tax collected on those products. The buyer fee and seller commission are not refunded as customer lines; PayPal reverses the proportional share of the captured IFCDC platform amount.

## Migrations

Apply these only to the dedicated Beauty production database, after Founder approval:

1. `scripts/migrations/beauty-catalog.sql`
2. `scripts/migrations/beauty-production-drafts.sql`
3. `scripts/migrations/beauty-production-seller-accounts.sql`
4. `scripts/migrations/beauty-production-checkout.sql`

Do not apply `beauty-sandbox-operations.sql`, `beauty-order-drafts.sql`, `beauty-seller-payment-accounts.sql`, or certified sandbox order rows to production. Those sandbox files still reference Barbers `app_users` because d8ui keeps auth and Beauty data on one isolated database. Production Beauty tables store Barbers user UUIDs without a cross-database foreign key. Production Barbers booking schema stays on `src/db/migrate.js`.

The current production Barbers catalog still lists sandbox test products and `checkoutEnabled: false`. After `BEAUTY_DATABASE_URL` is set, production Beauty catalog reads the dedicated database. Replace that catalog with real inventory before any live enablement.

## d8ui sandbox deployment

Auto-deploy on d8ui is disabled. After Founder approval of this candidate:

1. Manually deploy `beauty/production-release-candidate` to `ifcdc-barbers-backend696-d8ui` only.
2. Confirm `/api/deploy-info` shows the new commit.
3. Confirm the certified product stock remains 1 and order a4454460 is unchanged.
4. Certify one new $10 order under the 5% model: buyer pays $12.50, capture records $2.50 buyer fee and $0.50 commission, Founder settlement shows gross, commission, processing, and net.

Do not deploy this candidate to production from this revision.

## PayPal live capabilities

Sandbox certification proved proportional platform-fee reversal when the refund omits `payment_instruction`. Public PayPal documentation still requires Marketplace/Platforms enablement for `platform_fees`. Live credentials were not used in this revision, Render Environment was not opened, and no new PayPal credentials or permissions were requested. A Founder-approved live check of seller authorization, partner fee, refund, and webhook verification is still required after the existing live Beauty app credentials are confirmed.

## Production configuration checklist

- [ ] Dedicated Beauty production database created and reachable
- [ ] `BEAUTY_DATABASE_URL` set on production and different from `DATABASE_URL`
- [ ] Production Beauty SQL applied only to that dedicated database
- [ ] Real Beauty catalog loaded; sandbox test products removed from production Beauty data
- [ ] Live Beauty PayPal app credentials set as `BEAUTY_PAYPAL_*`, not booking `PAYPAL_*`
- [ ] `BEAUTY_PAYPAL_ENV=live` only after Founder approval
- [ ] Live seller onboarding verified for each production seller
- [ ] Live partner fee, refund, and webhook capabilities confirmed on the existing Beauty app
- [ ] `BEAUTY_PAYPAL_WEBHOOK_ID` set to the live Beauty webhook
- [ ] `BEAUTY_TAX_MODE=configured_bps` and `BEAUTY_TAX_BPS` configured
- [ ] Linux GitHub Actions regression green
- [ ] d8ui certification of one new 5% commission order completed
- [ ] `BEAUTY_LIVE_CHECKOUT_ENABLED=1` only after final Founder release approval

## Release rule

Do not enable live payments until production readiness is verified. Do not deploy this candidate to production from this revision. Preserve Barbers booking payments and certified historical orders.
