# Beauty production catalog management

Prepared 19 Dec 2026. Live checkout stays closed. This packet does not load inventory, publish products, create a database, or change Barbers booking or AURA payments.

Approved pricing remains:

- `$2.50` buyer platform fee
- `5%` seller commission on the product subtotal
- No seller subscription fee
- Policy `buyer_fee_seller_commission_v1`

## Current catalog state

- Production public catalog still lists sandbox test products with stock 0 and `checkoutEnabled: false`.
- d8ui still lists the certified sandbox test product. That sandbox catalog stays on d8ui.
- No real Beauty seller or product list has been supplied.
- Production `/beauty-supply` remains unavailable on the current production commit.

Do not copy d8ui sandbox catalog rows into production. Do not publish sandbox test products as live inventory.

## Intake and validation

1. Keep `docs/beauty-production-catalog-draft.json` and `docs/beauty-production-catalog-intake.json` empty until the Founder supplies real sellers and products.
2. Record each real seller and product in the intake file using the Manage Store contract.
3. Validate locally before any database write:

```powershell
node scripts/validate-beauty-production-catalog.mjs docs/beauty-production-catalog-intake.json
```

The validator checks catalog shape, approved pricing, pickup requirements, and sandbox-test markers. It does not save the catalog.

## Seller registration and Manage Store

Public seller registration is `/beauty-supply/sell`. Applications require sign-in and bind the account email. Applications stay `pending` until the Founder accepts or declines them. Accepting an application creates a `pending` seller and publishes no products.

Accepted sellers use `/beauty-supply/seller` to prepare draft products, upload JPEG, PNG, or WebP photographs up to 2 MB, and set inventory. Seller saves stay `draft` or `archived`. Sellers cannot publish, and they cannot edit another seller's products. Concurrent saves fail closed until reload.

Founder Manage Store remains the publication path. Auth stays on the Barbers database. Catalog writes use `BEAUTY_DATABASE_URL`.

1. Start from the empty production catalog created by `scripts/migrations/beauty-catalog.sql`.
2. Review seller applications, or add each real seller. New sellers start `pending`.
3. Add products as `draft` with retail price, stock, category, HTTPS photo URL, and pickup address.
4. Approve a seller only after Founder review.
5. Publish a product only when the seller is `approved` and the public pickup address is real.
6. Save the catalog. Concurrent saves fail closed until reload.
7. Confirm the public catalog shows only approved sellers and published products, and that wholesale cost is hidden.
8. Use the inventory, pickup, and revenue panels to track stock, pickup readiness, buyer fees, seller commission, and settlement. Seller subscription fees stay `$0`.

Product photos may use HTTPS URLs or uploaded Beauty photographs stored in the dedicated Beauty database and served from `/api/beauty/photos/<uuid>`. No paid object storage is provisioned. The public production storefront hides leftover sandbox test listings. d8ui keeps the certified sandbox catalog.

Seller PayPal onboarding stays unavailable until partner authorization and the production BN code are issued. Catalog drafts can be prepared before that authorization. Live checkout stays closed either way.

## Required catalog fields

- Seller `status`: `pending`, `approved`, or `suspended`
- Product `status`: `draft`, `published`, or `archived`
- Product `revenueModel`: `resale` or `commission`
- Categories: Clippers & trimmers, Blades & accessories, Hair care, Beard & shaving, Skin & beauty, Braids & locs, Salon essentials
- Live published products require pickup and a public `pickupLocation`
- Published products require an approved seller
- Public catalog hides wholesale cost and commission

## Hold

Do not load production inventory until the dedicated Beauty database exists and Founder deploy approval is given. Do not enable live checkout from catalog publication.
