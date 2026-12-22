import {createRequire} from 'node:module';
import {beautyRefundTerms} from './client/src/lib/beautyOrderPricing.js';
import {sandboxPurchaseUnits,cents,usd} from './beautySandboxPaymentContract.js';
const {buildCaptureRefundBody} = createRequire(import.meta.url)('./paypalRefund.cjs');
export function refundRequestBody(row){
 const amount=Number(row.amount_cents),fee=Number(row.platform_fee_cents);
 if(!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(fee)||fee<0||fee>amount)throw Error('refund_request_invalid');
 // Product refunds use the working Barbers capture-refund body: amount and note.
 // Omitting payment_instruction lets PayPal reverse a proportional share of the
 // captured platform fee. The retained amount is verified from the refund response.
 // PayPal rejects an explicit platform_fees amount with PLATFORM_FEE_NOT_ENABLED
 // when that permission is absent, so product refunds do not send that field.
 // A stored seller-commission refund still names the original fee and is not rewritten.
 const body=buildCaptureRefundBody({amount:amount/100,currency:'USD',note:'IFCDC sandbox refund'});
 body.amount=usd(amount);
 body.custom_id=row.request_id;
 body.invoice_id=row.request_id;
 if(fee>0)body.payment_instruction={platform_fees:[{amount:usd(fee)}]};
 return body;
}
export const PUBLIC_REFUND_ISSUES=new Set(['PLATFORM_FEE_NOT_ENABLED','REFUND_IS_RESTRICTED','platform_fee_reversed','platform_fee_not_proportional','platform_fee_retention_unverified','platform_fee_unproven','amount_mismatch','custom_id_mismatch','capture_link_mismatch','refund_id_mismatch']);
// A missing breakdown is not evidence of a zero fee. An explicit 0.00 amount, or a present empty fee list, is.
function explicitFeeCents(breakdown){
 if(!breakdown||!Object.prototype.hasOwnProperty.call(breakdown,'platform_fees'))return null;
 const fees=breakdown.platform_fees;
 if(!Array.isArray(fees))return null;
 if(fees.length===0)return 0;
 if(fees.length!==1)return null;
 try{return cents(fees[0].amount);}catch{return null;}
}
export function proportionalPlatformFeeCents(originalFeeCents,refundAmountCents,captureGrossCents){
 if(!Number.isSafeInteger(originalFeeCents)||originalFeeCents<0)return null;
 if(!Number.isSafeInteger(refundAmountCents)||refundAmountCents<=0)return null;
 if(!Number.isSafeInteger(captureGrossCents)||captureGrossCents<=0||refundAmountCents>captureGrossCents)return null;
 // A full capture refund returns the original fee. Partial shares use integer
 // half-up rounding to the nearest cent, so a non-divisible proportion is not guessed
 // with floating point and is not left unverified solely because it is fractional.
 if(refundAmountCents===captureGrossCents)return originalFeeCents;
 const product=BigInt(originalFeeCents)*BigInt(refundAmountCents);
 const gross=BigInt(captureGrossCents);
 const rounded=Number((product*2n+gross)/(gross*2n));
 if(!Number.isSafeInteger(rounded)||rounded<0||rounded>originalFeeCents)return null;
 return rounded;
}
export function verifySandboxRefund(data,row,capture,source={}){
 const fee=Number(row.platform_fee_cents);
 const base={id:typeof data?.id==='string'&&/^[A-Z0-9]{5,64}$/.test(data.id)?data.id:null,providerStatus:typeof data?.status==='string'?data.status:null,amountCents:null,platformFeeCents:null,reportedPlatformFeeCents:null,capturePlatformFeeCents:null,originalPlatformFeeCents:null,returnedPlatformFeeCents:null,retainedPlatformFeeCents:null,feeReconciled:false,status:'review_required',issue:null};
 const hold=issue=>({...base,issue,status:data?.status==='PENDING'&&issue!=='amount_mismatch'&&issue!=='custom_id_mismatch'&&issue!=='capture_link_mismatch'&&issue!=='refund_id_mismatch'?'pending':'review_required'});
 if(!base.id)return hold('refund_id_mismatch');
 if(data.custom_id!==row.request_id)return hold('custom_id_mismatch');
 let amountCents;try{amountCents=cents(data.amount);}catch{return hold('amount_mismatch');}
 base.amountCents=amountCents;
 if(amountCents!==Number(row.amount_cents))return hold('amount_mismatch');
 if(row.provider_refund_id&&row.provider_refund_id!==data.id)return hold('refund_id_mismatch');
 const up=data.links?.find(l=>l.rel==='up'&&l.method==='GET')?.href;
 let u;try{u=new URL(up);}catch{return hold('capture_link_mismatch');}
 const apiHosts=source.environment==='live'?['api-m.paypal.com','api.paypal.com']:['api-m.sandbox.paypal.com','api.sandbox.paypal.com'];
 if(u.protocol!=='https:'||!apiHosts.includes(u.hostname)||u.username||u.password||u.port||u.pathname!=='/v2/payments/captures/'+row.capture_id)return hold('capture_link_mismatch');
 const reported=explicitFeeCents(data.seller_payable_breakdown);
 base.reportedPlatformFeeCents=reported;
 base.capturePlatformFeeCents=explicitFeeCents(capture?.seller_receivable_breakdown);
 const moneyStatus=data.status==='COMPLETED'?'completed':data.status==='PENDING'?'pending':'review_required';
 if(fee>0){
  if(reported===fee){
   const done=moneyStatus==='completed';
   return {...base,platformFeeCents:fee,originalPlatformFeeCents:fee,returnedPlatformFeeCents:done?fee:null,retainedPlatformFeeCents:done?0:null,feeReconciled:done,status:moneyStatus,issue:null};
  }
  return {...base,status:moneyStatus==='completed'?'review_required':moneyStatus,issue:'platform_fee_unproven'};
 }
 // Product refund: the customer amount can be complete while the fee is reconciled separately.
 // Original fee comes from the capture recorded at payment, not from the post-refund capture breakdown.
 const original=Number(source.originalPlatformFeeCents),gross=Number(source.captureGrossCents);
 const expected=proportionalPlatformFeeCents(original,amountCents,gross);
 base.originalPlatformFeeCents=Number.isSafeInteger(original)?original:null;
 let issue=null,retained=null,feeReconciled=false;
 if(reported===null||expected===null)issue='platform_fee_retention_unverified';
 else if(reported!==expected)issue='platform_fee_not_proportional';
 else{feeReconciled=moneyStatus==='completed';retained=original-reported;}
 return {...base,platformFeeCents:0,returnedPlatformFeeCents:reported,retainedPlatformFeeCents:feeReconciled?retained:null,feeReconciled,status:moneyStatus,issue:feeReconciled?null:issue};
}


// Calculate from the immutable order snapshot, never from today's pricing or browser input.
export function sandboxRefundTargets(order,captures,partnerId){
 const terms=beautyRefundTerms(order.quote),units=sandboxPurchaseUnits(order,partnerId);
 const productRefund=order.quote?.pricingPolicy==='flat_buyer_fee_v2'||order.quote?.pricingPolicy==='buyer_fee_seller_commission_v1';
 if(captures.length!==units.length)throw Error('verified_payment_required');
 const seen=new Set();
 const targets=captures.map(cap=>{
  const unit=units.find(u=>u.reference_id===cap.seller_id),d=cap.details;
  const fee=unit?.payment_instruction.platform_fees?.[0]?.amount;
  if(!unit||seen.has(cap.seller_id)||d.sellerId!==cap.seller_id||d.merchantId!==unit.payee.merchant_id||d.grossCents!==cents(unit.amount)||d.platformFeeCents!==(fee?cents(fee):0))throw Error('verified_payment_required');
  seen.add(cap.seller_id);
  const capturedTax=unit.amount.breakdown.tax_total?cents(unit.amount.breakdown.tax_total):0;
  const productTax=Number.isSafeInteger(order.quote?.taxOnProductsCents)?order.quote.taxOnProductsCents:capturedTax;
  const tax=capturedTax?productTax:0;
  return {captureId:cap.capture_id,merchantId:d.merchantId,amountCents:productRefund?cents(unit.amount.breakdown.item_total)+tax:d.grossCents,platformFeeCents:productRefund?0:d.platformFeeCents};
 });
 if(targets.reduce((n,t)=>n+t.amountCents,0)!==terms.refundAmountCents)throw Error('verified_payment_required');
 return targets;
}
