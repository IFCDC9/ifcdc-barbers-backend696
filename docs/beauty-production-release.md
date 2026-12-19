# Beauty Supply production release candidate

The Founder has accepted the 5% seller-commission sandbox certification. Order `60c7b74d-fd09-4f65-8e18-0498b77bdf0b` completed payment, commission allocation, proportional refund reconciliation, merchandise confirmation, and one inventory restock on d8ui commit `99a80a35`. Live payments remain closed. `BEAUTY_LIVE_CHECKOUT_ENABLED` stays unset. Do not switch `BEAUTY_PAYPAL_ENV` to live, and do not reuse booking `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV`, or `PAYPAL_WEBHOOK_ID`. No additional sandbox transactions are required for this certification.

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
5. Live tax is configured as `BEAUTY_TAX_MODE=configured_rate` with exact `BEAUTY_TAX_RATE`, or as integer `configured_bps`
6. `BEAUTY_PAYPAL_WEBHOOK_ID` is the live Beauty webhook ID
7. The process is not the d8ui sandbox service

Until those gates pass, customer checkout continues to report that real payments are not open. When live checkout is enabled, the storefront shows PayPal branding, tax, and the payable total.

## Tax

Sandbox orders keep simulated zero tax. Live orders use the exact configured rate, including 6.625%, and round only the resulting tax to integer half-up cents. Tax applies to the product subtotal and the $2.50 buyer fee. Seller commission is not an extra buyer tax line. Shipping stays pickup-only and zero. A product refund returns the product price plus the tax collected on those products. The buyer fee, tax on that fee, and seller commission are not refunded as customer lines; PayPal reverses the proportional share of the captured IFCDC platform amount.

## Migrations

Apply these only to the dedicated Beauty production database, after Founder approval:

1. `scripts/migrations/beauty-catalog.sql`
2. `scripts/migrations/beauty-production-drafts.sql`
3. `scripts/migrations/beauty-production-seller-accounts.sql`
4. `scripts/migrations/beauty-production-checkout.sql`
5. `scripts/migrations/beauty-production-photos.sql`

Do not apply `beauty-sandbox-operations.sql`, `beauty-order-drafts.sql`, `beauty-seller-payment-accounts.sql`, or certified sandbox order rows to production. Those sandbox files still reference Barbers `app_users` because d8ui keeps auth and Beauty data on one isolated database. Production Beauty tables store Barbers user UUIDs without a cross-database foreign key. Production Barbers booking schema stays on `src/db/migrate.js`.

The current production Barbers catalog still lists sandbox test products and `checkoutEnabled: false`. After this candidate is deployed, the public production storefront hides those sandbox listings and shows real approved products only. After `BEAUTY_DATABASE_URL` is set, production Beauty catalog reads the dedicated database. Replace that catalog with real inventory before any live enablement. The prepared empty catalog files are `docs/beauty-production-catalog-draft.json` and `docs/beauty-production-catalog-intake.json`. Catalog management is in `docs/beauty-production-catalog-management.md`. Real products have not been supplied. Approved pricing remains a $2.50 buyer fee, 5% seller commission, and no seller subscription fee. Seller registration is `/beauty-supply/sell`. Accepted sellers prepare drafts, photographs, and inventory at `/beauty-supply/seller`. The Founder publishes products. Customer order tracking and Founder pickup updates stay available while live checkout is closed. Deployment and rollback steps are in `docs/beauty-production-deployment.md`.

## Certified 5% sandbox order

Read-only verification on 18 Dec 2026, d8ui `99a80a35`:

- Order `60c7b74d-fd09-4f65-8e18-0498b77bdf0b` is paid under `buyer_fee_seller_commission_v1`
- Products $10.00, buyer fee $2.50, seller commission $0.50, capture $12.50, IFCDC platform amount $3.00
- Seller settlement: gross $10.00, commission $0.50, processing $0.93, net $8.57
- Product refund $10.00 completed; PayPal returned $2.40 of the $3.00 platform amount and IFCDC retained $0.60
- Returned merchandise confirmed; inventory restocked once; catalog stock is 1
- Historical order `a4454460-0f5b-49e5-87f5-b2f4b240c24a` remains paid, refunded, restocked, with $2.00 returned and $0.50 retained
- Order `d5932177-1c5b-410c-9c4e-3d175370ff60` remains paid with refund pending and was not retried
- Live checkout remains closed; d8ui checkout-config reports sandbox and simulated zero tax

Do not deploy this candidate to production from this revision. Do not create another sandbox order for this certification.

## PayPal live capabilities

Sandbox certification proved capture with a $3.00 partner fee and proportional reversal of $2.40 on the $10 product refund. The Founder created the dedicated live application IFCDC Beauty Marketplace Live, registered the live webhook, and established the Partner Merchant ID. PayPal is reviewing the partner application submitted 19 Dec 2026. The production BN code is not yet issued. The read-only live capability check is documented in `docs/beauty-live-credential-verification.md`. Local live credentials are absent, so the credentialed call has not run. Live checkout remains closed. Booking `PAYPAL_*` and AURA integrations are unchanged.

## Webhook verification

The d8ui Beauty webhook endpoint rejects unsigned deliveries with `webhook_not_verified`. Live webhook signature verification no longer depends on `BEAUTY_LIVE_CHECKOUT_ENABLED`. Live verification still requires live Beauty credentials, a live Beauty webhook ID in `BEAUTY_PAYPAL_WEBHOOK_ID`, a production host URL, and a signed PayPal delivery. Do not reuse the booking webhook ID. Customer checkout stays closed while webhook readiness is established.

## Production infrastructure preparation

The 18 Dec 2026 infrastructure packet is `docs/beauty-production-infrastructure.md`. Dedicated database configuration, migration order, hosting-cost estimate, empty catalog draft, tax limits, live webhook plan, and the activation checklist are prepared there. Live checkout remains closed. Production SQL is not applied. No new PayPal credentials are requested.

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
- [ ] `BEAUTY_TAX_MODE=configured_bps` and `BEAUTY_TAX_BPS` configured from the Founder-approved rate
- [x] Linux GitHub Actions regression green
- [x] d8ui certification of one new 5% commission order completed
- [ ] `BEAUTY_LIVE_CHECKOUT_ENABLED=1` only after final Founder release approval

Production remains on `e80e8254`. The production catalog still lists sandbox test products with stock 0. After `BEAUTY_DATABASE_URL` is set, replace that catalog with real inventory before live enablement. Tax stays unset until the Founder provides the approved basis-point rate.

## Release rule

Do not enable live payments until production readiness is verified. Do not deploy this candidate to production from this revision. Preserve Barbers booking payments and certified historical orders.
