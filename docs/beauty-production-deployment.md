# Beauty production deployment checklist and rollback

Prepared 19 Dec 2026. This packet does not deploy production, apply SQL, provision a database, or enable live checkout. Automatic deployment stays off. Barbers booking `PAYPAL_*` and AURA payments stay unchanged.

Approved pricing remains a `$2.50` buyer platform fee, `5%` seller commission, and no seller subscription fee.

## Current hold

- Production service `srv-d6tmai24d50c73cdi0mg` remains on `e80e8254`.
- d8ui sandbox service remains on `99a80a35`. Keep d8ui auto-deploy off.
- Live checkout stays closed until final Founder release approval.
- Dedicated Beauty production database is not created.
- Production SQL is not applied.
- PayPal partner application submitted 19 Dec 2026 is under review. The production BN code is not issued.
- Real seller and product inventory has not been supplied. Do not publish fictitious products.

## Prelaunch storefront

After Founder deploy approval, and only after the dedicated Beauty database exists, the production candidate can open a prelaunch storefront:

1. Real sellers register at `/beauty-supply/sell` with an authenticated account.
2. The Founder accepts or declines applications in Manage Store.
3. Accepted sellers prepare draft products, JPEG/PNG/WebP photographs up to 2 MB, pickup details, and inventory at `/beauty-supply/seller`.
4. Sellers cannot publish. Founder publication is required.
5. Public shelves show only approved sellers and published products.
6. Live checkout stays closed. Customers can browse and track existing orders.

Do not load sandbox test products into this catalog.

## Deployment checklist

Complete each gated item only after the named Founder approval. Keep `BEAUTY_LIVE_CHECKOUT_ENABLED` unset through the prelaunch deploy.

### Before any production change

- [ ] PR #42 Linux regression is green on the commit to be deployed
- [ ] Founder signs in to the existing Supabase organization and confirms the current plan and invoice
- [ ] Founder approves the exact additional monthly database cost
- [ ] Dedicated Beauty Supabase project created only after that cost approval
- [ ] `BEAUTY_DATABASE_URL` prepared for production and confirmed different from Barbers `DATABASE_URL`
- [ ] Production SQL packet checked with `node scripts/check-beauty-production-sql-packet.mjs`
- [ ] Empty catalog intake still validates with `node scripts/validate-beauty-production-catalog.mjs`
- [ ] Live Beauty credentials remain `BEAUTY_PAYPAL_*` and are not booking `PAYPAL_*`
- [ ] Production BN code received from PayPal, or seller payment onboarding stays off
- [ ] Founder deploy approval recorded for the candidate commit

### Production SQL, after database approval

Apply only to the dedicated Beauty database, in this order:

1. `scripts/migrations/beauty-catalog.sql`
2. `scripts/migrations/beauty-production-drafts.sql`
3. `scripts/migrations/beauty-production-seller-accounts.sql`
4. `scripts/migrations/beauty-production-checkout.sql`
5. `scripts/migrations/beauty-production-photos.sql`

Do not apply sandbox SQL or certified sandbox order rows. Do not query or alter Barbers project `vtkxuagevtiwtoheomjt` for Beauty catalog data.

### Prelaunch deploy, after Founder deploy approval

- [ ] Keep automatic deployment off until the Founder chooses the candidate commit
- [ ] Deploy the approved PR #42 commit to production service `srv-d6tmai24d50c73cdi0mg`
- [ ] Confirm `/beauty-supply` loads
- [ ] Confirm public catalog hides sandbox listings and does not invent products
- [ ] Confirm `liveCheckoutEnabled` is false
- [ ] Confirm seller registration, Founder review, seller desk drafts, photo upload, and inventory save
- [ ] Confirm a seller cannot edit another seller's products
- [ ] Confirm unpublished drafts stay off the public storefront
- [ ] Confirm Founder revenue reports `$2.50` buyer fee policy, `5%` commission, and `$0` subscription fees
- [ ] Leave live PayPal environment, live tax, and live checkout unset until later Founder approvals

### Live checkout, after later Founder release approval

- [ ] PayPal partner authorization and production BN code
- [ ] Read-only live capability check without printing credentials
- [ ] Live webhook ID set as `BEAUTY_PAYPAL_WEBHOOK_ID`
- [ ] Founder-approved tax configured, including exact `6.625%` if that is the approved rate
- [ ] Real published inventory present
- [ ] `BEAUTY_LIVE_CHECKOUT_ENABLED=1` only as the last Founder release action

## Rollback procedure

Use this if a candidate deploy, SQL apply, or later live-checkout enablement must be reversed. Do not recertify sandbox payments. Do not change d8ui certified orders.

### Immediate payment hold

1. Unset `BEAUTY_LIVE_CHECKOUT_ENABLED` on production, or set it to any value other than `1`.
2. Confirm checkout-config reports live checkout closed.
3. Leave booking `PAYPAL_*` and AURA payment settings unchanged.

### Application rollback

1. Keep automatic deployment off.
2. Roll the production service `srv-d6tmai24d50c73cdi0mg` back to the last known good commit `e80e8254`, unless the Founder names a later verified commit.
3. Confirm production `/test` succeeds.
4. Leave d8ui on `99a80a35`. Do not copy production rollback onto the sandbox service.

### Catalog and seller hold

1. Unpublish products or suspend sellers from Founder Manage Store if the candidate remains deployed.
2. Do not delete paid Beauty orders.
3. Do not restock, refund, capture, or reconcile certified sandbox orders `a4454460`, `60c7b74d`, or pending-refund order `d5932177`.

### Database rollback

1. Do not drop the dedicated Beauty project unless the Founder explicitly orders that deletion.
2. If production SQL was applied and must be reversed, restore the dedicated Beauty database from the backup taken immediately before the SQL apply.
3. Keep Barbers `DATABASE_URL` unchanged.
4. If `BEAUTY_DATABASE_URL` is removed, production Beauty access fails closed. That is the intended hold.

### After rollback

1. Record the production commit, checkout-config, and whether `BEAUTY_DATABASE_URL` is set.
2. Keep live checkout closed.
3. Do not merge PR #42 as part of rollback.

## Hold

Do not deploy production from this packet. Do not activate live payments. Do not provision paid infrastructure without Founder approval of the verified organization plan and exact additional monthly cost.
