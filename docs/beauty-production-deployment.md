# Beauty prelaunch deployment packet

Prepared 19 Dec 2026 for Founder approval. This packet does not deploy production, enable live checkout, merge PR #42, or incur additional hosting costs. Automatic deployment stays off. Barbers booking `PAYPAL_*` and AURA payments stay unchanged.

Approved pricing remains a `$2.50` buyer platform fee, `5%` seller commission, and no seller subscription fee.

## Current hold

- Production service `srv-d6tmai24d50c73cdi0mg` remains on `e80e8254`. `/beauty-supply` is still 404 on that host.
- d8ui sandbox service remains on `99a80a35`. Keep d8ui auto-deploy off.
- Live checkout stays closed until final Founder release approval.
- Dedicated Free Plan project `ifcdc-beauty-marketplace` exists. Local `BEAUTY_DATABASE_URL` uses the Session pooler on port 5432. Production Render does not yet have `BEAUTY_DATABASE_URL`.
- Production SQL, including `beauty-production-photos.sql`, is applied only to that dedicated database.
- The dedicated catalog is empty: revision 0, 0 sellers, 0 products, 0 applications, 0 photographs, 0 orders.
- PayPal partner application submitted 19 Dec 2026 is under review. The production BN code is not issued.
- Real seller and product inventory has not been supplied. Do not publish fictitious products.
- PR #42 remains open. This candidate includes the oversized-photograph 400 response. Linux regression must be green on the commit chosen for deploy.

## Dedicated database verification

Applied only through `BEAUTY_DATABASE_URL`. Barbers `DATABASE_URL` stayed unset locally and was not replaced. Project `vtkxuagevtiwtoheomjt` was not queried.

Verified on 19 Dec 2026:

- Session pooler, port 5432, isolated from the Barbers project, no `app_users` table
- Ten Beauty tables present, including `beauty_product_photos`
- RLS enabled on every Beauty table, with no browser policies
- `PUBLIC`, `anon`, and `authenticated` have no table grants; remaining grantees are `postgres` and `service_role`
- Photograph content types limited to JPEG, PNG, and WebP
- Re-applying `beauty-production-photos.sql` left the table, RLS, and grants intact
- `anon` and `authenticated` photograph reads are denied
- No certified sandbox order IDs are present in the dedicated database

Photograph files are stored as `bytea` in the dedicated Beauty database and served from `/api/beauty/photos/<uuid>`. No paid object storage was provisioned.

## Local prelaunch verification

Isolated test accounts were used. Barbers production auth was not queried. Live checkout stayed closed.

Verified against the dedicated Beauty database:

1. Unauthenticated seller registration and photograph upload return 401.
2. Seller A and Seller B registered. Desks stayed closed until Founder acceptance.
3. Founder accepted both applications and approved both sellers.
4. Customer accounts cannot open the seller desk or Founder catalog.
5. Seller A uploaded a PNG photograph. The stored row is owned by Seller A and created by Seller A's user ID. Public GET returned the same bytes.
6. Non-image files return 400. Files over 2 MB return 400.
7. Seller A created a draft product with that photograph and updated inventory to 3 units. Seller publication is forced back to draft.
8. Seller B cannot edit Seller A's products.
9. Draft products stay off the public storefront until Founder publication.
10. After Founder publication, the storefront showed the approved product and `checkoutEnabled: false`.
11. A stale catalog revision returns 409.
12. Seller terms remain `$2.50` buyer fee, `5%` commission, and `$0` subscription.

Temporary sellers, products, applications, photographs, and audit rows were removed after verification. The dedicated catalog is empty again.

## Prelaunch storefront

After Founder deploy approval, the production candidate can open a prelaunch storefront:

1. Real sellers register at `/beauty-supply/sell` with an authenticated account.
2. The Founder accepts or declines applications in Manage Store.
3. Accepted sellers prepare draft products, JPEG/PNG/WebP photographs up to 2 MB, pickup details, and inventory at `/beauty-supply/seller`.
4. Sellers cannot publish. Founder publication is required.
5. Public shelves show only approved sellers and published products.
6. Live checkout stays closed. Customers can browse and track existing orders.

Do not load sandbox test products into this catalog.

## Deployment checklist

Complete each gated item only after the named Founder approval. Keep `BEAUTY_LIVE_CHECKOUT_ENABLED` unset through the prelaunch deploy.

### Completed before this packet

- [x] Dedicated Free Plan project `ifcdc-beauty-marketplace` created by the Founder
- [x] Local `BEAUTY_DATABASE_URL` entered privately and confirmed different from Barbers `DATABASE_URL`
- [x] Production SQL packet checked with `node scripts/check-beauty-production-sql-packet.mjs`
- [x] Five production SQL files applied only to the dedicated Beauty database
- [x] Browser-role grants revoked on the Beauty tables, including photographs
- [x] Local seller registration, product, photograph, inventory, and Founder approval verified
- [x] Temporary verification records removed; catalog restored to empty
- [ ] PR #42 Linux regression green on the commit to be deployed

### Before any production change

- [ ] Founder deploy approval recorded for that candidate commit
- [ ] Production `BEAUTY_DATABASE_URL` prepared and confirmed different from Barbers `DATABASE_URL`
- [ ] Live Beauty credentials remain `BEAUTY_PAYPAL_*` and are not booking `PAYPAL_*`
- [ ] Production BN code received from PayPal, or seller payment onboarding stays off
- [ ] Real seller and product inventory supplied by the Founder

### Production SQL

Already applied to the dedicated Beauty database, in this order:

1. `scripts/migrations/beauty-catalog.sql`
2. `scripts/migrations/beauty-production-drafts.sql`
3. `scripts/migrations/beauty-production-seller-accounts.sql`
4. `scripts/migrations/beauty-production-checkout.sql`
5. `scripts/migrations/beauty-production-photos.sql`

Do not apply sandbox SQL or certified sandbox order rows. Do not query or alter Barbers project `vtkxuagevtiwtoheomjt` for Beauty catalog data. Re-applying these files is the idempotent recovery path if a later check finds a missing object.

### Prelaunch deploy, after Founder deploy approval

- [ ] Keep automatic deployment off until the Founder chooses the candidate commit
- [ ] Deploy the approved PR #42 commit to production service `srv-d6tmai24d50c73cdi0mg`
- [ ] Set production `BEAUTY_DATABASE_URL` only as part of that approved deploy, and keep it different from `DATABASE_URL`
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
2. If production SQL must be reversed, restore the dedicated Beauty database from backup. The current dedicated catalog is empty and contains no paid Beauty orders.
3. Keep Barbers `DATABASE_URL` unchanged.
4. If `BEAUTY_DATABASE_URL` is removed, production Beauty access fails closed. That is the intended hold.

### After rollback

1. Record the production commit, checkout-config, and whether `BEAUTY_DATABASE_URL` is set.
2. Keep live checkout closed.
3. Do not merge PR #42 as part of rollback.

## Hold

Do not deploy production from this packet. Do not activate live payments. Do not merge PR #42. Do not upgrade the Beauty Free Plan project or add paid storage. Founder approval is required before production deploy, before setting production `BEAUTY_DATABASE_URL`, and before any later live-checkout enablement.
