// One buyer fee per product checkout; no seller commission on new orders.
export const BEAUTY_PLATFORM_FEE_CENTS = 250;
export const BEAUTY_COMMISSION_BPS = 0;
export const BEAUTY_PRICING_POLICY = 'flat_buyer_fee_v2';
export const BEAUTY_REFUND_POLICY = 'proportional_platform_fee_v1';
const FLAT_REFUND_POLICIES = new Set(['proportional_platform_fee_v1','product_subtotal_only_v1']);
export function beautyBagTotals(subtotalCents,itemCount){
 if(!Number.isSafeInteger(subtotalCents)||subtotalCents<0||!Number.isSafeInteger(itemCount)||itemCount<0)throw Error('Invalid basket');
 const platformFeeCents=itemCount>0?BEAUTY_PLATFORM_FEE_CENTS:0;
 const totalBeforeTaxShippingCents=subtotalCents+platformFeeCents;
 if(!Number.isSafeInteger(totalBeforeTaxShippingCents))throw Error('Invalid basket');
 return {pricingPolicy:BEAUTY_PRICING_POLICY,refundPolicy:BEAUTY_REFUND_POLICY,commissionPayer:'none',subtotalCents,commissionCents:0,sellerNetCents:subtotalCents,platformRevenueCents:platformFeeCents,platformFeeCents,totalBeforeTaxShippingCents};
}
export function customerRefundLabel(status){
 return {none:'No refund',requested:'Refund requested',pending:'Refund pending',review_required:'Refund under review',completed:'Refund completed',external_review:'Refund under review'}[status]||'Refund status unavailable';
}
export function beautyRefundTerms(quote){
 if(quote?.pricingPolicy===BEAUTY_PRICING_POLICY){
  if(!FLAT_REFUND_POLICIES.has(quote.refundPolicy)||quote.platformFeeCents!==250||quote.commissionCents!==0||quote.commissionPayer!=='none'||!Number.isSafeInteger(quote.subtotalCents)||quote.subtotalCents<=0||quote.totalBeforeTaxShippingCents!==quote.subtotalCents+250)throw Error('refund_policy_invalid');
  // The product amount is refunded. PayPal reverses a proportional share of the $2.50 fee.
  // The retained amount is filled from the PayPal refund, not assumed here.
  const taxCents=Number.isSafeInteger(quote.taxCents)&&quote.taxCents>0?quote.taxCents:0;
  return {refundPolicy:quote.refundPolicy,refundAmountCents:quote.subtotalCents+taxCents,originalPlatformFeeCents:250,retainedPlatformFeeCents:null,returnedPlatformFeeCents:null,platformFeeTreatment:'paypal_proportional'};
 }
 if(quote?.pricingPolicy!=='seller_commission_v1')throw Error('refund_policy_invalid');
 return {refundPolicy:'legacy_full_payment',refundAmountCents:quote.totalBeforeTaxShippingCents,originalPlatformFeeCents:0,retainedPlatformFeeCents:0,returnedPlatformFeeCents:null,platformFeeTreatment:'legacy_full_payment'};
}
export function reconciledFeeAmounts(row){
 const num=v=>v==null||v===''?null:Number(v);
 const retained=num(row?.retained_platform_fee_cents),returned=num(row?.returned_platform_fee_cents);
 return {retainedPlatformFeeCents:Number.isInteger(retained)?retained:null,returnedPlatformFeeCents:Number.isInteger(returned)?returned:null};
}
