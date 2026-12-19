# Beauty live tax configuration

Live checkout stays closed. This file records the prepared tax treatment. It does not set Render variables.

## Exact rate

Live tax uses the exact configured rate. The New Jersey statewide rate is 6.625%. That rate is stored as `BEAUTY_TAX_RATE=6.625` with `BEAUTY_TAX_MODE=configured_rate`. The rate is not rounded to 662 or 663 basis points.

Integer-cent transaction math remains half-up:

- $10.00 product subtotal at 6.625% = 66 cents
- $2.50 buyer fee at 6.625% = 17 cents
- Combined live tax on a $10.00 order = 83 cents

`configured_bps` remains available for integer basis-point rates. Sandbox orders continue to use simulated zero tax.

## Product taxability

Current Beauty categories are retail sales of tangible personal property: clippers and trimmers, blades, hair care, beard and shaving, skin and beauty, braids and locs, and salon essentials. New Jersey taxes those goods at 6.625%. Grooming and hygiene products remain taxable. The clothing exemption does not apply to these tools and care products. Pickup in New Jersey is taxable even if the buyer later takes the goods out of state.

## Platform-fee taxability

N.J.S.A. 54:32B-2(oo) defines sales price as the total consideration for the sale, including charges necessary to complete the sale. The $2.50 buyer platform fee is customer consideration for completing the Beauty marketplace sale, so live tax includes that fee.

The 5% seller commission is withheld from seller proceeds. It is not an additional buyer charge, so it is not a separate taxable customer line. The commission remains inside the product price already taxed.

A product refund returns the product price plus tax collected on those products. The buyer fee and the tax collected on that fee stay with the retained platform amount. Seller commission remains a seller-side allocation.

## Hold

Leave live tax variables unset on Render until Founder approval. Do not enable live checkout in this preparation.
