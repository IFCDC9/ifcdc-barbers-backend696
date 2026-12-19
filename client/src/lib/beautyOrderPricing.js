// New orders: one $2.50 buyer fee plus a 5% seller commission on the product subtotal.
export const BEAUTY_PLATFORM_FEE_CENTS = 250;
export const BEAUTY_COMMISSION_BPS = 500;
export const BEAUTY_PRICING_POLICY = 'buyer_fee_seller_commission_v1';
export const HISTORICAL_FLAT_POLICY = 'flat_buyer_fee_v2';
export const BEAUTY_REFUND_POLICY = 'proportional_platform_fee_v1';
const FLAT_REFUND_POLICIES = new Set(['proportional_platform_fee_v1','product_subtotal_only_v1']);
export function orderCommissionCents(subtotalCents,itemCount){
 if(!Number.isSafeInteger(subtotalCents)||subtotalCents<0||!Number.isSafeInteger(itemCount)||itemCount<0)throw Error('Invalid basket');
 if(itemCount<=0||subtotalCents<=0)return 0;
 return Number((BigInt(subtotalCents)*BigInt(BEAUTY_COMMISSION_BPS)+5000n)/10000n);
}
export function beautyBagTotals(subtotalCents,itemCount){
 if(!Number.isSafeInteger(subtotalCents)||subtotalCents<0||!Number.isSafeInteger(itemCount)||itemCount<0)throw Error('Invalid basket');
 const platformFeeCents=itemCount>0?BEAUTY_PLATFORM_FEE_CENTS:0;
 const commissionCents=orderCommissionCents(subtotalCents,itemCount);
 const sellerNetCents=subtotalCents-commissionCents;
 const totalBeforeTaxShippingCents=subtotalCents+platformFeeCents;
 const platformRevenueCents=platformFeeCents+commissionCents;
 if(sellerNetCents<0||!Number.isSafeInteger(totalBeforeTaxShippingCents)||!Number.isSafeInteger(platformRevenueCents))throw Error('Invalid basket');
 return {pricingPolicy:BEAUTY_PRICING_POLICY,refundPolicy:BEAUTY_REFUND_POLICY,commissionPayer:'seller',subtotalCents,commissionCents,buyerPlatformFeeCents:platformFeeCents,sellerCommissionCents:commissionCents,sellerNetCents,platformRevenueCents,platformFeeCents,totalBeforeTaxShippingCents};
}
export function customerRefundLabel(status){
 return {none:'No refund',requested:'Refund requested',pending:'Refund pending',review_required:'Refund under review',completed:'Refund completed',external_review:'Refund under review'}[status]||'Refund status unavailable';
}
export function beautyRefundTerms(quote){
 const taxCents=Number.isSafeInteger(quote?.taxOnProductsCents)?quote.taxOnProductsCents:(Number.isSafeInteger(quote?.taxCents)&&quote.taxCents>0?quote.taxCents:0);
 if(quote?.pricingPolicy===HISTORICAL_FLAT_POLICY){
  if(!FLAT_REFUND_POLICIES.has(quote.refundPolicy)||quote.platformFeeCents!==250||quote.commissionCents!==0||quote.commissionPayer!=='none'||!Number.isSafeInteger(quote.subtotalCents)||quote.subtotalCents<=0||quote.totalBeforeTaxShippingCents!==quote.subtotalCents+250)throw Error('refund_policy_invalid');
  return {refundPolicy:quote.refundPolicy,refundAmountCents:quote.subtotalCents+taxCents,originalPlatformFeeCents:250,buyerPlatformFeeCents:250,sellerCommissionCents:0,retainedPlatformFeeCents:null,returnedPlatformFeeCents:null,platformFeeTreatment:'paypal_proportional'};
 }
 if(quote?.pricingPolicy===BEAUTY_PRICING_POLICY){
  const commission=orderCommissionCents(quote.subtotalCents,1);
  if(quote.refundPolicy!==BEAUTY_REFUND_POLICY||quote.platformFeeCents!==250||quote.commissionCents!==commission||quote.commissionPayer!=='seller'||quote.platformRevenueCents!==250+commission||!Number.isSafeInteger(quote.subtotalCents)||quote.subtotalCents<=0||quote.totalBeforeTaxShippingCents!==quote.subtotalCents+250)throw Error('refund_policy_invalid');
  return {refundPolicy:quote.refundPolicy,refundAmountCents:quote.subtotalCents+taxCents,originalPlatformFeeCents:250+commission,buyerPlatformFeeCents:250,sellerCommissionCents:commission,retainedPlatformFeeCents:null,returnedPlatformFeeCents:null,platformFeeTreatment:'paypal_proportional'};
 }
 if(quote?.pricingPolicy!=='seller_commission_v1')throw Error('refund_policy_invalid');
 return {refundPolicy:'legacy_full_payment',refundAmountCents:quote.totalBeforeTaxShippingCents,originalPlatformFeeCents:0,retainedPlatformFeeCents:0,returnedPlatformFeeCents:null,platformFeeTreatment:'legacy_full_payment'};
}
export function reconciledFeeAmounts(row){
 const num=v=>v==null||v===''?null:Number(v);
 const retained=num(row?.retained_platform_fee_cents),returned=num(row?.returned_platform_fee_cents);
 return {retainedPlatformFeeCents:Number.isInteger(retained)?retained:null,returnedPlatformFeeCents:Number.isInteger(returned)?returned:null};
}
