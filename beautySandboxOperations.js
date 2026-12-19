import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {loadSandboxOrderView} from './beautySandboxCheckout.js';
import {assertBeautyCheckout} from './beautyCheckoutGate.js';
import {verifySandboxOrder} from './beautySandboxPaymentContract.js';
import {refundRequestBody,verifySandboxRefund,sandboxRefundTargets,PUBLIC_REFUND_ISSUES} from './beautySandboxRefundContract.js';
const {isNonRetryablePayPalRefundIssue} = createRequire(import.meta.url)('./paypalRefund.cjs');
function storedRefundResult(row){
 try{return typeof row?.result==='string'?JSON.parse(row.result):row?.result||null;}catch{return null;}
}
function storedRefundIssue(row){
 const result=storedRefundResult(row);
 return typeof result?.issue==='string'?result.issue:null;
}
function feeReconciled(row){
 return row?.status==='completed'&&storedRefundResult(row)?.feeReconciled===true;
}
export function createSandboxOperations({pool,provider,env=process.env}){
 const scope=[provider.config.clientId,provider.config.partnerId];
 const assertEnabled=()=>assertBeautyCheckout(provider,env);
 async function tx(fn){const c=await pool.connect();try{await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
 async function lock(c,buyer,id){const r=await c.query('SELECT * FROM beauty_sandbox_orders WHERE id=$1::uuid AND buyer_id=$2::uuid AND partner_client_id=$3 AND partner_id=$4 FOR UPDATE',[id,buyer,...scope]);if(!r.rows[0])throw Error('sandbox_order_not_found');return r.rows[0];}
 const event=(c,id,name)=>c.query('INSERT INTO beauty_sandbox_order_events(order_id,event) VALUES($1::uuid,$2)',[id,name]);
 function observation(value){
   if(value&&typeof value==='object'&&Object.prototype.hasOwnProperty.call(value,'httpStatus')&&Object.prototype.hasOwnProperty.call(value,'body'))return value;
   return {httpStatus:value?200:404,debugId:null,issue:null,body:value||null};
 }
 async function readPayPal(path,merchantId){
   try{return observation(await provider.request(path,{merchantId,observe:true}));}
   catch(e){return {httpStatus:null,debugId:null,issue:e.providerIssue||null,body:null,error:e.message};}
 }
 async function checkRefund(c,row,remote,meta={}){
   let result;try{result=verifySandboxRefund(remote,row,meta.capture,{originalPlatformFeeCents:meta.originalPlatformFeeCents,captureGrossCents:meta.captureGrossCents,environment:meta.environment||provider.config.environment});}catch{result={status:'review_required',issue:'refund_verification_failed'};}
   let requestBody=null;try{requestBody=refundRequestBody(row);}catch{requestBody=null;}
   const saved={...result,httpStatus:Number.isInteger(meta.httpStatus)?meta.httpStatus:null,debugId:typeof meta.debugId==='string'?meta.debugId:null,captureHttpStatus:Number.isInteger(meta.captureHttpStatus)?meta.captureHttpStatus:null,captureStatus:typeof meta.capture?.status==='string'?meta.capture.status:null,requestBody};
   // Even a malformed refund response with a returned ID is never blindly retried as a new refund.
   const refundId=row.provider_refund_id || (typeof remote?.id==='string'&&/^[A-Z0-9]{5,64}$/.test(remote.id)?remote.id:null);
   await c.query('UPDATE beauty_sandbox_refunds SET provider_refund_id=COALESCE(provider_refund_id,$2),status=$3,result=$4::jsonb,checked_at=now() WHERE capture_id=$1',[row.capture_id,refundId,saved.status,JSON.stringify(saved)]);
 }
 async function refundSummary(c,order){
   const rows=(await c.query('SELECT * FROM beauty_sandbox_refunds WHERE order_id=$1::uuid',[order.id])).rows;
   const caps=(await c.query('SELECT * FROM beauty_sandbox_captures WHERE order_id=$1::uuid',[order.id])).rows;
   const total=rows.reduce((n,r)=>n+Number(r.amount_cents),0);
   const targets=sandboxRefundTargets(order,caps,provider.config.partnerId);
   const status=rows.length===caps.length&&rows.length>0&&total===targets.reduce((n,t)=>n+t.amountCents,0)&&rows.every(r=>r.status==='completed'&&targets.some(t=>t.captureId===r.capture_id&&t.amountCents===Number(r.amount_cents)&&t.platformFeeCents===Number(r.platform_fee_cents)))?'completed':rows.some(r=>r.status==='review_required')?'review_required':'pending';
   const r=await c.query("UPDATE beauty_sandbox_orders SET refund_status=$2,fulfillment_status='halted' WHERE id=$1::uuid RETURNING *",[order.id,status]);
   const parsed=rows.map(row=>({...row,result:storedRefundResult(row)}));
   const issue=parsed.map(x=>x.result?.issue).find(i=>PUBLIC_REFUND_ISSUES.has(i))||null;
   const feeReady=parsed.length>0&&parsed.every(feeReconciled);
   const sum=key=>feeReady?parsed.reduce((n,row)=>n+Number(row.result[key]),0):null;
   await event(c,order.id,'refund_'+status);return {...r.rows[0],refund_issue:issue,retained_platform_fee_cents:sum('retainedPlatformFeeCents'),returned_platform_fee_cents:sum('returnedPlatformFeeCents')};
 }
 return {
  async requestRefund(buyer,id){
   const ready=assertEnabled();if(ready.mode==='live'?env.BEAUTY_LIVE_REFUNDS_ENABLED!=='1':env.BEAUTY_SANDBOX_REFUNDS_ENABLED!=='1')throw Error(ready.mode==='live'?'live_refunds_disabled':'sandbox_refunds_disabled');
   await tx(async c=>{
    const order=await lock(c,buyer,id);if(order.refund_status!=='none')return;
    if(order.status!=='paid'||order.payment_review)throw Error('verified_payment_required');
    const caps=(await c.query('SELECT * FROM beauty_sandbox_captures WHERE order_id=$1::uuid',[id])).rows;
    if(!caps.length||caps.reduce((n,c)=>n+c.details.grossCents,0)!==order.quote.totalBeforeTaxShippingCents+(Number.isSafeInteger(order.quote.taxCents)?order.quote.taxCents:0))throw Error('verified_payment_required');
    for(const cap of sandboxRefundTargets(order,caps,provider.config.partnerId))await c.query('INSERT INTO beauty_sandbox_refunds(capture_id,order_id,request_id,merchant_id,amount_cents,platform_fee_cents) VALUES($1,$2::uuid,$3::uuid,$4,$5,$6)',[cap.captureId,id,randomUUID(),cap.merchantId,cap.amountCents,cap.platformFeeCents]);
    await c.query("UPDATE beauty_sandbox_orders SET refund_status='requested',fulfillment_status='halted' WHERE id=$1::uuid",[id]);await event(c,id,order.quote.pricingPolicy==='flat_buyer_fee_v2'||order.quote.pricingPolicy==='buyer_fee_seller_commission_v1'?'product_refund_requested_proportional_fee':'full_refund_requested');
   });
   return this.processRefund(buyer,id,true);
  },
  async processRefund(buyer,id,submit=false){
   const ready=assertEnabled();if(submit&&(ready.mode==='live'?env.BEAUTY_LIVE_REFUNDS_ENABLED!=='1':env.BEAUTY_SANDBOX_REFUNDS_ENABLED!=='1'))throw Error(ready.mode==='live'?'live_refunds_disabled':'sandbox_refunds_disabled');
   return tx(async c=>{
    const order=await lock(c,buyer,id);if(order.refund_status==='none')throw Error('refund_not_requested');
    if(order.refund_status==='external_review')return order;
    const refunds=(await c.query('SELECT * FROM beauty_sandbox_refunds WHERE order_id=$1::uuid ORDER BY capture_id',[id])).rows;
    const storedCaps=(await c.query('SELECT * FROM beauty_sandbox_captures WHERE order_id=$1::uuid',[id])).rows;
    if(order.refund_status==='completed'&&refunds.length&&refunds.every(feeReconciled))return refundSummary(c,order);
    for(const row of refunds){
      if(feeReconciled(row))continue;
      let remote,meta={};
      try{
       const stored=storedCaps.find(cap=>cap.capture_id===row.capture_id);
       meta.originalPlatformFeeCents=Number(stored?.details?.platformFeeCents);
       meta.captureGrossCents=Number(stored?.details?.grossCents);
       meta.environment=provider.config.environment;
       const captureRead=await readPayPal('/v2/payments/captures/'+encodeURIComponent(row.capture_id),row.merchant_id);
       meta.capture=captureRead.body;meta.captureHttpStatus=captureRead.httpStatus;
       if(row.provider_refund_id){
        const read=await readPayPal('/v2/payments/refunds/'+encodeURIComponent(row.provider_refund_id),row.merchant_id);
        remote=read.body;meta={...meta,httpStatus:read.httpStatus,debugId:read.debugId};
       }else{
        // Recover a response lost after PayPal created the refund using this immutable custom ID.
        // Seller-scoped captures are visible only to the seller account that owns the order.
        const paypal=await provider.request('/v2/checkout/orders/'+encodeURIComponent(order.paypal_order_id),{merchantId:row.merchant_id});
        const unit=paypal?.purchase_units?.find(u=>u.payee?.merchant_id===row.merchant_id&&u.payments?.captures?.some(x=>x.id===row.capture_id));
        for(const ref of unit?.payments?.refunds || []){
         if(typeof ref.id!=='string'||!/^[A-Z0-9]{5,64}$/.test(ref.id))continue;
         const read=await readPayPal('/v2/payments/refunds/'+ref.id,row.merchant_id);
         if(read.body?.custom_id===row.request_id){remote=read.body;meta={...meta,httpStatus:read.httpStatus,debugId:read.debugId};break;}
        }
        // Recheck never posts. A new refund is only possible for a still-open, retryable row.
        if(!remote&&submit&&row.status!=='review_required'&&row.status!=='completed'&&!isNonRetryablePayPalRefundIssue(storedRefundIssue(row))){
         if(Date.now()-new Date(row.created_at).getTime()>30*60*1000)throw Error('refund_retry_window_expired');
         // Refuse to refund again if the capture already has another refund or a non-completed state.
         const cap=unit?.payments?.captures?.find(x=>x.id===row.capture_id);
         if(!cap||cap.status!=='COMPLETED'||(unit.payments?.refunds||[]).length)throw Error('existing_refund_requires_review');
         const posted=observation(await provider.request('/v2/payments/captures/'+encodeURIComponent(row.capture_id)+'/refund',{method:'POST',requestId:row.request_id,merchantId:row.merchant_id,observe:true,body:refundRequestBody(row)}));
         if(!posted.body){const e=Error('seller_provider_request_failed');e.httpStatus=posted.httpStatus;e.debugId=posted.debugId;if(posted.httpStatus===422&&isNonRetryablePayPalRefundIssue(posted.issue))e.providerIssue=posted.issue;throw e;}
         remote=posted.body;meta={...meta,httpStatus:posted.httpStatus,debugId:posted.debugId};
        }
       }
       if(remote)await checkRefund(c,row,remote,meta);
      }catch(e){
       if(isNonRetryablePayPalRefundIssue(e.providerIssue)){
        await c.query("UPDATE beauty_sandbox_refunds SET status='review_required',result=$2::jsonb,checked_at=now() WHERE capture_id=$1",[row.capture_id,JSON.stringify({issue:e.providerIssue,httpStatus:Number.isInteger(e.httpStatus)?e.httpStatus:null,debugId:typeof e.debugId==='string'?e.debugId:null})]);
       }
       // A timeout is an unknown outcome. Retain the same key and reconcile before any retry.
       if(['refund_retry_window_expired','existing_refund_requires_review'].includes(e.message))await c.query("UPDATE beauty_sandbox_refunds SET status='review_required' WHERE capture_id=$1",[row.capture_id]);
       const known = ['refund_retry_window_expired', 'existing_refund_requires_review',
         'seller_provider_auth_failed', 'seller_provider_request_failed', 'refund_request_invalid'];
       const reason = known.includes(e?.message) ? e.message : 'refund_outcome_unknown';
       console.warn('[beauty-sandbox-refund] unresolved', {
         order: String(id).slice(0, 8), reason,
       });
       await event(c,id,'refund_attempt_unresolved');
      }
    }
    return refundSummary(c,order);
   });
  },
  async fulfillment(buyer,id,target){
   if(provider?.config?.configured!==true)throw Error('sandbox_checkout_disabled');
   if(!['ready','collected'].includes(target))throw Error('invalid_fulfillment_state');
   return tx(async c=>{
    const order=await lock(c,buyer,id);
    if(order.status!=='paid'||order.refund_status!=='none'||order.payment_review)throw Error('verified_payment_required');
    if(order.fulfillment_status===target)return order;
    if((target==='ready'&&order.fulfillment_status!=='processing')||(target==='collected'&&order.fulfillment_status!=='ready'))throw Error('invalid_fulfillment_transition');
    const paypal=await provider.request('/v2/checkout/orders/'+encodeURIComponent(order.paypal_order_id));verifySandboxOrder(paypal,order,provider.config.partnerId,{captured:true});
    const catalog=(await c.query('SELECT catalog FROM beauty_catalog_state WHERE id=1')).rows[0]?.catalog;
    for(const b of order.bindings){
     if(!catalog?.sellers.some(s=>s.id===b.sellerId&&s.status==='approved'))throw Error('seller_not_authorized');
     const account=(await c.query("SELECT * FROM beauty_seller_payment_accounts WHERE seller_id=$1 AND environment=$4 AND partner_client_id=$2 AND partner_id=$3",[b.sellerId,...scope,provider.config.environment])).rows[0];
     const current=account&&await provider.verify(account.tracking_id);if(current?.status!=='account_authorized'||current.merchantId!==b.merchantId)throw Error('seller_not_authorized');
    }
    const r=await c.query('UPDATE beauty_sandbox_orders SET fulfillment_status=$2 WHERE id=$1::uuid RETURNING *',[id,target]);await event(c,id,'pickup_'+target);return r.rows[0];
   });
  },
  async confirmReturn(buyer,id){
   assertEnabled();return tx(async c=>{
    const order=await lock(c,buyer,id);if(order.refund_status!=='completed')throw Error('verified_full_refund_required');
    const rows=(await c.query('SELECT * FROM beauty_sandbox_refunds WHERE order_id=$1::uuid',[id])).rows;
    if(!rows.length||!rows.every(feeReconciled))throw Error('platform_fee_unverified');
    if(order.merchandise_returned)return loadSandboxOrderView(c,id);
    await c.query('UPDATE beauty_sandbox_orders SET merchandise_returned=true WHERE id=$1::uuid',[id]);
    await event(c,id,'returned_merchandise_confirmed');return loadSandboxOrderView(c,id);
   });
  },
  async restock(buyer,id){
   assertEnabled();return tx(async c=>{
    const order=await lock(c,buyer,id);if(order.refund_status!=='completed')throw Error('verified_full_refund_required');
    const rows=(await c.query('SELECT * FROM beauty_sandbox_refunds WHERE order_id=$1::uuid',[id])).rows;
    if(!rows.length||!rows.every(feeReconciled))throw Error('platform_fee_unverified');
    if(!order.merchandise_returned)throw Error('returned_merchandise_required');
    if(order.inventory_restocked)return loadSandboxOrderView(c,id);
    const result=await c.query('SELECT catalog FROM beauty_catalog_state WHERE id=1 FOR UPDATE'),cat=result.rows[0]?.catalog;if(!cat)throw Error('inventory_review_required');
    for(const l of order.quote.lines){const p=cat.products.find(p=>p.id===l.productId&&p.sellerId===l.sellerId);if(!p||!Number.isSafeInteger(p.stock+l.quantity))throw Error('inventory_review_required');p.stock+=l.quantity;}
    await c.query('UPDATE beauty_catalog_state SET catalog=$1::jsonb,revision=revision+1 WHERE id=1',[JSON.stringify(cat)]);
    await c.query('UPDATE beauty_sandbox_orders SET inventory_restocked=true WHERE id=$1::uuid',[id]);await event(c,id,'returned_items_restocked');return loadSandboxOrderView(c,id);
   });
  }
 };
}
