# Beauty Supply production release candidate

Sandbox certification is accepted. This revision prepares production activation and leaves live payments closed. `BEAUTY_LIVE_CHECKOUT_ENABLED` stays unset. Do not switch `BEAUTY_PAYPAL_ENV` to live, and do not reuse booking `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV`, or `PAYPAL_WEBHOOK_ID`.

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

## Production gates

Live checkout can open only when all of these are true:

1. `BEAUTY_LIVE_CHECKOUT_ENABLED=1`
2. Dedicated live Beauty marketplace credentials are configured
3. Beauty credentials are different from booking PayPal credentials
4. `BEAUTY_DATABASE_URL` is set and is not the Barbers `DATABASE_URL`
5. `BEAUTY_TAX_MODE=configured_bps` and `BEAUTY_TAX_BPS` is an integer from 0 to 2000
6. `BEAUTY_PAYPAL_WEBHOOK_ID` is the live Beauty webhook ID
7. The process is not the d8ui sandbox service

Until those gates pass, customer checkout continues to report that real payments are not open.

## Tax

Sandbox orders keep simulated zero tax. Live orders add tax on the product subtotal only, using integer half-up cents. Shipping stays pickup-only and zero. A product refund returns the product price plus the tax collected on those products. The buyer fee and seller commission are not refunded as customer lines; PayPal reverses the proportional share of the captured IFCDC platform amount.

## Migrations

Apply these only to the dedicated Beauty production database, after Founder approval:

1. `scripts/migrations/beauty-catalog.sql` if the production Beauty catalog is not already on that database
2. `scripts/migrations/beauty-seller-payment-accounts.sql`
3. `scripts/migrations/beauty-production-checkout.sql`

Do not apply `beauty-sandbox-operations.sql` or certified sandbox order rows to production. Do not apply production Beauty SQL to the d8ui sandbox database. Production Barbers booking schema stays on `src/db/migrate.js`.

The current production Barbers catalog still lists sandbox test products and `checkoutEnabled: false`. Replace that catalog with real inventory on the dedicated Beauty production database before any live enablement.

## PayPal live capabilities

Sandbox certification proved proportional platform-fee reversal when the refund omits `payment_instruction`. Live marketplace capabilities were not re-verified in this revision. No new PayPal credentials or permissions were requested. Live seller authorization, partner fee, refund, and webhook verification still need a Founder-approved live check after credentials already on the live Beauty app are confirmed.

## Release rule

Do not enable live payments until production readiness is verified. Do not deploy this candidate to production from this revision. Preserve Barbers booking payments.
