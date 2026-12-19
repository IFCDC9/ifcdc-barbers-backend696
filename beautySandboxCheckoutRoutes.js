import {BEAUTY_PRICING_POLICY} from './client/src/lib/beautyOrderPricing.js';
import {createSandboxOperations} from './beautySandboxOperations.js';
import {createSandboxWebhookStore} from './beautySandboxWebhooks.js';
import express from 'express';
import { getBeautyDbPool } from './db.js';
import { createBeautyPayPalProvider } from './beautySellerPayments.js';
import { createSandboxCheckout,publicSandboxOrder,loadSandboxOrderView } from './beautySandboxCheckout.js';
import { assertBeautyCheckout } from './beautyCheckoutGate.js';
// Mounted only behind the existing Founder JWT + current DB-role middleware.
export function createSandboxCheckoutRouter({getPool=getBeautyDbPool,provider=createBeautyPayPalProvider(),env=process.env}={}){
  const router=express.Router();
  router.use(express.json({limit:'32kb'}));
  const requireCheckout=(_req,res,next)=>{try{assertBeautyCheckout(provider,env);next();}catch(e){res.status(503).json({error:e.message==='live_checkout_not_ready'?'live_checkout_not_ready':'sandbox_checkout_disabled'});}};
  const operations=()=>createSandboxOperations({pool:getPool(),provider,env});
  const webhooks=()=>createSandboxWebhookStore({pool:getPool(),provider,env});
  const service=()=>createSandboxCheckout({pool:getPool(),provider,env});
  function error(res,e){
    const known=['sandbox_refunds_disabled','live_refunds_disabled','live_checkout_not_ready','tax_treatment_unconfigured','verified_payment_required','verified_full_refund_required','platform_fee_unverified','returned_merchandise_required','invalid_fulfillment_state','invalid_fulfillment_transition','refund_not_requested','refund_verification_failed','seller_provider_request_failed','seller_provider_auth_failed','payment_verification_failed','invalid_approval_link','payment_status_unknown','invalid_request_key','Invalid basket','order_key_conflict','sandbox_limit_100_usd','sandbox_pickup_only','too_many_sellers','seller_not_authorized','sandbox_order_expired','paypal_approval_required','capture_must_be_reconciled','inventory_review_required','unexpected_capture_requires_review'];
    if(e.message==='sandbox_order_not_found')return res.status(404).json({error:e.message});
    if(known.includes(e.message))return res.status(409).json({error:e.message});
    return res.status(503).json({error:'sandbox_checkout_unavailable'});
  }
  // Order listing and pickup stay available while checkout is closed. New payments stay gated.
  router.get('/',async(req,res)=>{try{if(provider?.config?.configured!==true)return res.json({orders:[]});res.json({orders:(await service().listForFounder({readable:true})).map(publicSandboxOrder)});}catch(e){error(res,e);}});
  router.post('/',requireCheckout,async(req,res)=>{if(req.body?.pricingPolicy!==BEAUTY_PRICING_POLICY||req.body?.acceptFeePolicy!==true)return res.status(409).json({error:'fee_policy_acceptance_required'});try{res.json({order:publicSandboxOrder(await service().reserve(req.beautyActorId,req.body?.requestKey,req.body?.items))});}catch(e){error(res,e);}});
  router.get('/webhooks',requireCheckout,async(_req,res)=>{try{res.json({webhooks:await webhooks().list()});}catch(e){error(res,e);}});
  router.post('/webhooks/:eventId/retry',requireCheckout,async(req,res)=>{
    if(!/^[A-Za-z0-9_-]{1,128}$/.test(req.params.eventId))return res.status(404).json({error:'webhook_not_found'});
    try{res.json(await webhooks().retry(req.params.eventId));}catch(e){error(res,e);}
  });
  router.post('/:id/:action',async(req,res)=>{
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)||!['prepare','capture','retryCapture','reconcile','cancel','refund','refundCheck','refundRetry','ready','collected','confirmReturn','restock'].includes(req.params.action))return res.status(404).json({error:'sandbox_order_not_found'});
    const pickup=['ready','collected'].includes(req.params.action);
    if(!pickup){try{assertBeautyCheckout(provider,env);}catch(e){return res.status(503).json({error:e.message==='live_checkout_not_ready'?'live_checkout_not_ready':'sandbox_checkout_disabled'});}}
    try{
      const a=req.params.action,id=req.params.id,buyer=await service().ownerForFounder(id,{readable:pickup});
      await (a==='refund'?operations().requestRefund(buyer,id):a==='refundCheck'?operations().processRefund(buyer,id,false):a==='refundRetry'?operations().processRefund(buyer,id,true):pickup?operations().fulfillment(buyer,id,a):a==='confirmReturn'?operations().confirmReturn(buyer,id):a==='restock'?operations().restock(buyer,id):service()[a](buyer,id));
      res.json({order:publicSandboxOrder(await loadSandboxOrderView(getPool(),id))});
    }catch(e){error(res,e);}
  });
  return router;
}
