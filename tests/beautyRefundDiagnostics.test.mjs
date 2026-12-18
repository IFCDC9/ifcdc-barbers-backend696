import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createBeautyPayPalProvider,beautyPaymentConfig} from '../beautySellerPayments.js';
import {publicSandboxOrder} from '../beautySandboxCheckout.js';
const config=beautyPaymentConfig({BEAUTY_PAYPAL_ONBOARDING_ENABLED:'1',BEAUTY_PAYPAL_ENV:'sandbox',BEAUTY_PAYPAL_CLIENT_ID:'app',BEAUTY_PAYPAL_CLIENT_SECRET:'secret',BEAUTY_PAYPAL_PARTNER_ID:'partner',BEAUTY_PAYPAL_BN_CODE:'code'});
test('known platform-fee denial is retained without exposing arbitrary provider data',async()=>{
 for(const [status,issue,expected] of [[422,'PLATFORM_FEE_NOT_ENABLED','PLATFORM_FEE_NOT_ENABLED'],[422,'REFUND_IS_RESTRICTED','REFUND_IS_RESTRICTED'],[500,'PLATFORM_FEE_NOT_ENABLED',undefined],[422,'OTHER',undefined]]){
 const p=createBeautyPayPalProvider({config,fetchImpl:async url=>{const ok=url.endsWith('/token'),payload=ok?{access_token:'token'}:{details:[{issue}],private:'secret customer data'};const response={ok,status:ok?200:status,json:async()=>payload,clone(){return response;}};return response;}});
 await assert.rejects(p.request('/v2/payments/captures/CAPTURE/refund',{method:'POST'}),e=>{assert.equal(e.message,'seller_provider_request_failed');assert.equal(e.providerIssue,expected);assert.ok(!JSON.stringify(e).includes('secret customer'));return true;});
 }
});
test('public order exposes only the allowlisted refund diagnostic',()=>{
 assert.equal(publicSandboxOrder({refund_issue:'PLATFORM_FEE_NOT_ENABLED'}).refundIssue,'PLATFORM_FEE_NOT_ENABLED');
 assert.equal(publicSandboxOrder({refund_issue:'REFUND_IS_RESTRICTED'}).refundIssue,'REFUND_IS_RESTRICTED');
 assert.equal(publicSandboxOrder({refund_issue:'private provider response'}).refundIssue,null);
 assert.equal(publicSandboxOrder({refund_issue:'platform_fee_retention_unverified'}).refundIssue,'platform_fee_retention_unverified');
 assert.equal(publicSandboxOrder({refund_issue:'platform_fee_reversed'}).refundIssue,'platform_fee_reversed');
 assert.equal(publicSandboxOrder({refund_issue:'platform_fee_not_proportional'}).refundIssue,'platform_fee_not_proportional');
 assert.equal(publicSandboxOrder({refund_issue:'amount_mismatch'}).refundIssue,'amount_mismatch');
});
test('the founder retry button is limited to an open refund request',async()=>{
 const src=await readFile(new URL('../client/src/components/BeautySandboxCheckout.jsx',import.meta.url),'utf8');
 assert.match(src,/\['pending','requested'\]\.includes\(o\.refundStatus\)&&<button type="button" onClick=\{\(\)=>run\('refundRetry',o\.id\)\}>Retry same refund request<\/button>/);
});
