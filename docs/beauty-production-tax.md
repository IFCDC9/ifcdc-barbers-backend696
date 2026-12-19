# Beauty live tax configuration

Live checkout stays closed. This file prepares the tax settings for Founder approval. It does not set Render variables.

## Required live settings

- `BEAUTY_TAX_MODE=configured_bps`
- `BEAUTY_TAX_BPS`: integer from 0 to 2000
- Tax applies to the product subtotal only
- Shipping remains pickup-only and zero
- A product refund returns product price plus tax collected on those products
- Buyer fee and seller commission are not customer tax lines

Sandbox orders continue to use simulated zero tax.

## Candidate jurisdiction

IFCDC pickup sales in New Jersey are subject to the statewide 6.625% sales-tax rate on most tangible personal property, unless a listed product is exempt. The Founder still needs to confirm the real pickup location and product taxability.

## Integer basis-point limit

The live gate stores tax as integer basis points. 6.625% equals 662.5 basis points, which the current gate rejects. Do not set `BEAUTY_TAX_BPS` until the Founder approves either an integer rate or a later code change that can represent 6.625%.

Leave both tax variables unset until that approval.
