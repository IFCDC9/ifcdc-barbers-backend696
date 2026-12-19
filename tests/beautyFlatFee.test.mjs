import test from 'node:test';
import assert from 'node:assert/strict';
import {beautyBagTotals,beautyRefundTerms,BEAUTY_PRICING_POLICY,HISTORICAL_FLAT_POLICY} from '../client/src/lib/beautyOrderPricing.js';
import {quoteBeautyOrder} from '../beautyOrderService.js';
import {sandboxPurchaseUnits,verifySandboxOrder,usd,cents} from '../beautySandboxPaymentContract.js';
import {createRequire} from 'node:module';
import {sandboxRefundTargets,refundRequestBody,verifySandboxRefund,proportionalPlatformFeeCents} from '../beautySandboxRefundContract.js';
const {buildCaptureRefundBody} = createRequire(import.meta.url)('../paypalRefund.cjs');
const catalog={sellers:[{id:'a',name:'A',status:'approved'},{id:'b',name:'B',status:'approved'}],products:[{id:'one',sellerId:'a',name:'One',brand:'Test',status:'published',category:'Hair care',priceCents:1000,stock:2,fulfillment:['pickup'],pickupLocation:'Test location'},{id:'two',sellerId:'b',name:'Two',brand:'Test',status:'published',category:'Hair care',priceCents:500,stock:2,fulfillment:['pickup'],pickupLocation:'Test location'}]};
const order=(multi=false)=>({id:'order-id',paypal_order_id:'PAYPAL1',bindings:[{sellerId:'a',merchantId:'SELLER1'},{sellerId:'b',merchantId:'SELLER2'}],quote:quoteBeautyOrder(catalog,[{productId:'one',quantity:1},...(multi?[{productId:'two',quantity:1}]:[])])});
const historicalFlat=()=>({id:'order-id',paypal_order_id:'PAYPAL1',bindings:[{sellerId:'a',merchantId:'SELLER1'}],quote:{pricingPolicy:HISTORICAL_FLAT_POLICY,refundPolicy:'proportional_platform_fee_v1',commissionPayer:'none',subtotalCents:1000,commissionCents:0,sellerNetCents:1000,platformRevenueCents:250,platformFeeCents:250,totalBeforeTaxShippingCents:1250,sellerAllocations:[{sellerId:'a',grossCents:1000,commissionCents:0,netBeforeProcessingCents:1000}]}});
const captures=o=>sandboxPurchaseUnits(o,'PARTNER1').map((u,i)=>({capture_id:'CAPTURE'+i,seller_id:u.reference_id,details:{sellerId:u.reference_id,merchantId:u.payee.merchant_id,grossCents:cents(u.amount),platformFeeCents:u.payment_instruction.platform_fees?cents(u.payment_instruction.platform_fees[0].amount):0}}));
test('live product refund returns product tax and keeps buyer-fee tax with the retained fee',()=>{
 const o=order();
 o.quote={...o.quote,taxCents:83,taxOnProductsCents:66,taxOnBuyerFeeCents:17,taxRate:'6.625'};
 assert.equal(beautyRefundTerms(o.quote).refundAmountCents,1066);
 const units=sandboxPurchaseUnits(o,'PARTNER1');
 assert.equal(cents(units[0].amount),1250+83);
 const liveCaptures=units.map((u,i)=>({capture_id:'CAPTURE'+i,seller_id:u.reference_id,details:{sellerId:u.reference_id,merchantId:u.payee.merchant_id,grossCents:cents(u.amount),platformFeeCents:u.payment_instruction.platform_fees?cents(u.payment_instruction.platform_fees[0].amount):0}}));
 assert.equal(sandboxRefundTargets(o,liveCaptures,'PARTNER1')[0].amountCents,1066);
});
test('one buyer fee, 5% seller commission, and product refund totals',()=>{
 assert.deepEqual(beautyRefundTerms(order().quote),{refundPolicy:'proportional_platform_fee_v1',refundAmountCents:1000,originalPlatformFeeCents:300,buyerPlatformFeeCents:250,sellerCommissionCents:50,retainedPlatformFeeCents:null,returnedPlatformFeeCents:null,platformFeeTreatment:'paypal_proportional'});
 const q=beautyBagTotals(1000,1);assert.equal(q.totalBeforeTaxShippingCents,1250);assert.equal(q.sellerNetCents,950);assert.equal(q.commissionCents,50);assert.equal(q.buyerPlatformFeeCents,250);assert.equal(q.platformRevenueCents,300);assert.equal(q.refundPolicy,'proportional_platform_fee_v1');
 assert.equal(beautyBagTotals(0,0).platformFeeCents,0);assert.equal(beautyBagTotals(0,0).commissionCents,0);
});
test('historical zero-commission quotes keep the certified $10 refund terms',()=>{
 const o=historicalFlat();
 assert.deepEqual(beautyRefundTerms(o.quote),{refundPolicy:'proportional_platform_fee_v1',refundAmountCents:1000,originalPlatformFeeCents:250,buyerPlatformFeeCents:250,sellerCommissionCents:0,retainedPlatformFeeCents:null,returnedPlatformFeeCents:null,platformFeeTreatment:'paypal_proportional'});
 assert.equal(beautyRefundTerms({...o.quote,refundPolicy:'product_subtotal_only_v1'}).refundAmountCents,1000);
 const units=sandboxPurchaseUnits(o,'PARTNER1');assert.equal(cents(units[0].amount),1250);assert.equal(cents(units[0].payment_instruction.platform_fees[0].amount),250);
});
test('multi-seller allocations collect one buyer fee, split commission, and refund product proceeds only',()=>{
 const o=order(true),units=sandboxPurchaseUnits(o,'PARTNER1'),targets=sandboxRefundTargets(o,captures(o),'PARTNER1');
 assert.equal(o.quote.commissionCents,75);assert.equal(o.quote.platformRevenueCents,325);
 assert.equal(units.reduce((n,u)=>n+cents(u.amount),0),1750);
 assert.equal(units.filter(u=>u.payment_instruction.platform_fees).length,2);
 assert.equal(units.reduce((n,u)=>n+cents(u.payment_instruction.platform_fees[0].amount),0),325);
 assert.equal(units.find(u=>u.reference_id==='a').payment_instruction.platform_fees[0].payee.merchant_id,'PARTNER1');
 assert.equal(targets.reduce((n,t)=>n+t.amountCents,0),1500);assert.ok(targets.every(t=>t.platformFeeCents===0));
 for(const t of targets){
  const body=refundRequestBody({amount_cents:t.amountCents,platform_fee_cents:t.platformFeeCents,request_id:'request'});
  const barber=buildCaptureRefundBody({amount:t.amountCents/100,currency:'USD',note:'IFCDC sandbox refund'});
  assert.equal(body.payment_instruction,undefined);
  assert.equal(body.amount.value,usd(t.amountCents).value);
  assert.equal(body.amount.value,barber.amount.value);
  assert.equal(body.note_to_payer,barber.note_to_payer);
  assert.equal(body.custom_id,'request');
 }
});
test('new capture verification records buyer fee and seller commission separately',()=>{
 const o=order(true),units=sandboxPurchaseUnits(o,'PARTNER1');
 for(const [i,u] of units.entries()){const fee=u.payment_instruction.platform_fees||[];u.payments={captures:[{id:'CAPTURE'+i,status:'COMPLETED',final_capture:true,amount:u.amount,seller_receivable_breakdown:{gross_amount:u.amount,paypal_fee:usd(25),platform_fees:fee,net_amount:usd(cents(u.amount)-25-(fee[0]?cents(fee[0].amount):0))}}]};}
 const verified=verifySandboxOrder({id:o.paypal_order_id,intent:'CAPTURE',status:'COMPLETED',purchase_units:units},o,'PARTNER1',{captured:true});
 assert.equal(verified.reduce((n,c)=>n+c.platformFeeCents,0),325);assert.equal(verified.reduce((n,c)=>n+c.buyerPlatformFeeCents,0),250);assert.equal(verified.reduce((n,c)=>n+c.sellerCommissionCents,0),75);assert.equal(verified.reduce((n,c)=>n+c.netCents,0),1375);
});
test('unexpected fee refunds, wrong policy, and mismatched capture cannot be accepted',()=>{
 const o=order();assert.equal(o.quote.pricingPolicy,BEAUTY_PRICING_POLICY);
 for(const change of [{platformFeeCents:150},{commissionCents:20},{commissionCents:0},{refundPolicy:'other'},{totalBeforeTaxShippingCents:1150}])assert.throws(()=>sandboxPurchaseUnits({...o,quote:{...o.quote,...change}},'PARTNER1'));
 const wrong=captures(o);wrong[0].details.grossCents=1150;assert.throws(()=>sandboxRefundTargets(o,wrong,'PARTNER1'));
 const row={capture_id:'CAPTURE0',request_id:'request',amount_cents:1000,platform_fee_cents:0};
 const response={id:'REFUND1',custom_id:'request',status:'COMPLETED',amount:usd(1000),links:[{rel:'up',method:'GET',href:'https://api-m.sandbox.paypal.com/v2/payments/captures/CAPTURE0'}]};
 const capture={status:'PARTIALLY_REFUNDED',amount:usd(1250),seller_receivable_breakdown:{platform_fees:[{amount:usd(240)}]}};
 const source={originalPlatformFeeCents:300,captureGrossCents:1250};
 const proven={...response,seller_payable_breakdown:{platform_fees:[{amount:usd(240)}],net_amount:usd(760)}};
 const verified=verifySandboxRefund(proven,row,capture,source);
 assert.equal(verified.status,'completed');assert.equal(verified.feeReconciled,true);assert.equal(verified.retainedPlatformFeeCents,60);assert.equal(verified.returnedPlatformFeeCents,240);assert.equal(verified.originalPlatformFeeCents,300);assert.equal(verified.reportedPlatformFeeCents,240);
 const zero=verifySandboxRefund({...response,seller_payable_breakdown:{platform_fees:[{amount:usd(0)}]}},row,capture,source);
 assert.equal(zero.status,'completed');assert.equal(zero.issue,'platform_fee_not_proportional');assert.equal(zero.retainedPlatformFeeCents,null);assert.equal(zero.feeReconciled,false);
 const missing=verifySandboxRefund(response,row,capture,source);
 assert.equal(missing.status,'completed');assert.equal(missing.issue,'platform_fee_retention_unverified');assert.equal(missing.retainedPlatformFeeCents,null);
 assert.equal(verifySandboxRefund(proven,row,capture).issue,'platform_fee_retention_unverified');
 assert.equal(verifySandboxRefund({...response,seller_payable_breakdown:{platform_fees:[{amount:usd(300)}]}},row,capture,source).issue,'platform_fee_not_proportional');
 assert.equal(verifySandboxRefund({...proven,amount:usd(1250)},row,capture,source).issue,'amount_mismatch');
});
test('proportional fee uses integer half-up cents and keeps the certified $10 share exact',()=>{
 assert.equal(proportionalPlatformFeeCents(250,1000,1250),200);
 assert.equal(proportionalPlatformFeeCents(300,1000,1250),240);
 assert.equal(proportionalPlatformFeeCents(250,1250,1250),250);
 assert.equal(proportionalPlatformFeeCents(0,500,500),0);
 assert.equal(proportionalPlatformFeeCents(250,500,750),167);
 assert.equal(proportionalPlatformFeeCents(1,1,2),1);
 assert.equal(proportionalPlatformFeeCents(250,1000.5,1250),null);
 assert.equal(proportionalPlatformFeeCents(250,1300,1250),null);
 const row={capture_id:'CAPTURE0',request_id:'request',amount_cents:500,platform_fee_cents:0};
 const response={id:'REFUND1',custom_id:'request',status:'COMPLETED',amount:usd(500),links:[{rel:'up',method:'GET',href:'https://api-m.sandbox.paypal.com/v2/payments/captures/CAPTURE0'}]};
 const capture={status:'PARTIALLY_REFUNDED',amount:usd(750)};
 const source={originalPlatformFeeCents:250,captureGrossCents:750};
 const rounded=verifySandboxRefund({...response,seller_payable_breakdown:{platform_fees:[{amount:usd(167)}]}},row,capture,source);
 assert.equal(rounded.status,'completed');assert.equal(rounded.feeReconciled,true);assert.equal(rounded.returnedPlatformFeeCents,167);assert.equal(rounded.retainedPlatformFeeCents,83);
 const truncated=verifySandboxRefund({...response,seller_payable_breakdown:{platform_fees:[{amount:usd(166)}]}},row,capture,source);
 assert.equal(truncated.status,'completed');assert.equal(truncated.issue,'platform_fee_not_proportional');assert.equal(truncated.retainedPlatformFeeCents,null);assert.equal(truncated.feeReconciled,false);
});
test('invalid saved refund amounts fail before requesting money',()=>{
 for(const change of [{amount_cents:0},{amount_cents:1000.5},{platform_fee_cents:-1},{platform_fee_cents:1001},{platform_fee_cents:'bad'}])assert.throws(()=>refundRequestBody({amount_cents:1000,platform_fee_cents:0,request_id:'request',...change}),/refund_request_invalid/);
});
test('legacy quotes keep the original full-payment refund and fee-return request',()=>{
 const legacy={pricingPolicy:'seller_commission_v1',totalBeforeTaxShippingCents:1150};
 assert.equal(beautyRefundTerms(legacy).refundAmountCents,1150);assert.equal(beautyRefundTerms(legacy).retainedPlatformFeeCents,0);
 const body=refundRequestBody({request_id:'old-request',amount_cents:1150,platform_fee_cents:170});assert.equal(body.amount.value,'11.50');assert.equal(body.payment_instruction.platform_fees[0].amount.value,'1.70');
});
