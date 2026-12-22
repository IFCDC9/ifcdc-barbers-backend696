# $2.50 buyer fee, 5% seller commission, and product-only refunds

New product quotes use `buyer_fee_seller_commission_v1`: one $2.50 buyer platform fee per order, plus a 5% seller commission on the product subtotal. The commission is rounded half-up once at order level, then split across sellers by largest remainder. Buyer total remains product subtotal plus $2.50. Seller proceeds before PayPal processing equal the product subtotal minus that seller’s commission. Both IFCDC amounts are collected as PayPal marketplace `platform_fees` payable to the partner merchant.

The refund policy is `proportional_platform_fee_v1`. A product refund returns the product price. PayPal reverses a proportional share of each capture’s stored platform amount. On a new $10 product, the buyer pays $12.50, IFCDC’s captured platform amount is $3.00 ($2.50 buyer fee + $0.50 commission), and a $10 refund returns $2.40 of that amount, so IFCDC retains $0.60 after PayPal confirms the returned fee. PayPal processing charges remain provider-controlled and are recorded separately from the buyer fee and seller commission.

Stored `flat_buyer_fee_v2` quotes keep zero commission. The certified $10 refund of a $12.50 capture remains $2.00 returned and $0.50 retained. Stored `seller_commission_v1` quotes keep the original $1.50 buyer fee, 2% commission, and full-payment refund. Existing draft retry keys return the original saved snapshot.

The proportional fee treatment is disclosed in the bag, customer checkout, saved quote, seller payment connection, and Founder refund preview. Customer reservation requires explicit acceptance of the current policy; a stale frontend is rejected before stock reservation. Founder reservation asks for confirmation.

## Install

Keep all marketplace payment flags and credentials in sandbox. Do not apply this revision to production. Production Barbers schema stays on `src/db/migrate.js`. The d8ui boot ensure for `merchandise_returned` runs only when `RENDER_SERVICE_ID` is the isolated sandbox service.

Portable validation:

    node --test tests/beautyFlatFee.test.mjs tests/beautyOrder.test.mjs tests/beautyOrderDrafts.test.mjs tests/beautyCustomerSandbox.test.mjs tests/beautyRoutes.test.mjs tests/beautySandboxCheckout.test.mjs tests/beautySandboxOperations.test.mjs tests/beautyRefundDiagnostics.test.mjs tests/beautySellerPayments.test.mjs tests/beautyCheckoutGate.test.mjs tests/freeAccessPolicy.test.mjs

Optional embedded PostgreSQL checks require the existing optional @electric-sql/pglite installation. They are not production dependencies:

    BEAUTY_CHECKOUT_DB_TESTS=1 node --test --test-concurrency=1 tests/beautyFlatFee.test.mjs tests/beautyFlatFeeDb.test.mjs tests/beautyOrder.test.mjs tests/beautyOrderDrafts.test.mjs tests/beautyCustomerSandbox.test.mjs tests/beautyRoutes.test.mjs tests/beautySandboxCheckout.test.mjs tests/beautySandboxCheckoutDb.test.mjs tests/beautySandboxOperations.test.mjs tests/beautySandboxOperationsDb.test.mjs tests/beautyRefundDiagnostics.test.mjs tests/beautySellerPayments.test.mjs tests/beautyCheckoutGate.test.mjs tests/freeAccessPolicy.test.mjs

PayPal calls in tests are simulated; this is not proof of provider acceptance or live approval.

## Fresh sandbox test after deployment

1. Refresh both Founder and customer pages to load current policy. Use a fresh stocked pickup test product if necessary; do not alter or restore stock held by an unresolved old order.
2. On /beauty-supply, sign in using the already enabled app account. Add a $10 test product, confirm a $2.50 buyer fee, $0.50 seller commission, and a $12.50 total, accept the proportional-fee disclosure, reserve, approve with the separate Personal sandbox PayPal buyer, and verify/capture the payment.
3. On Manage Store, reload orders and confirm seller gross $10.00, commission $0.50, processing cost after capture, net proceeds, buyer fee $2.50, and refund amount $10.00. The retained fee is shown only after PayPal confirms the proportional return.
4. Choose Refund sandbox products and confirm the $10 amount. It refunds every product in this order; arbitrary partial product returns are not introduced here.
5. Recheck the refund if its response is uncertain. The immutable refund request ID is reused, and the original captured order is queried before any retry. No new request body is substituted on an old key.
6. Verify completed refund in both the app and sandbox PayPal Activity. The request body includes amount $10 and omits payment_instruction/platform_fees. A $10 refund of a new $12.50 capture should show $2.40 returned and $0.60 retained. Check the verified refund webhook delivery log.
7. Confirm the returned merchandise, then restock once. Repeating restock must not restore stock twice.

Do not refund, restock, or rewrite certified order a4454460. That certified $10 refund remains $2.00 returned and $0.50 retained.

## Historical orders and recovery

All stored `seller_commission_v1` orders retain their original prices and full-payment/fee-return refund policy. All stored `flat_buyer_fee_v2` orders retain zero commission and the certified proportional $2.50 fee treatment. Existing blocked refund requests retain their amounts, identifiers and review holds. New drafts use current pricing; existing draft retry keys return the original saved snapshot.

The historical quote helper under tests is intentionally frozen at the previous seller-commission policy to test backward compatibility; it is not production pricing. Current, historical flat, and legacy refunds verify expected amounts per capture and per saved policy. A completed product refund means the customer received the product amount. The retained fee is shown only when PayPal reports the proportional return, rounded half-up to the nearest cent with integer arithmetic. A missing fee, or a reported amount that does not match that rounded share, does not invent a retained figure and blocks restock. External refunds still require review and never blindly restock items.

Notifications, seller self-service, actual tax/shipping, chargeback handling, and live-marketplace onboarding remain separate release work. This patch does not open live customer payments or send messages.

Reference: https://developer.paypal.com/api/payments/v2/captures-refund
