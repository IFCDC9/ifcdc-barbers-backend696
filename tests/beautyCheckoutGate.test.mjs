import test from 'node:test';
import assert from 'node:assert/strict';
import {beautyCheckoutReadiness,assertBeautyCheckout,beautyTaxQuote,beautyCredentialsSeparated,beautyPayPalHosts,beautyHideSandboxListings} from '../beautyCheckoutGate.js';
import {assertSandboxCheckout} from '../beautySandboxCheckout.js';
import {beautyDatabaseTarget} from '../db.js';

const liveEnv={
 BEAUTY_LIVE_CHECKOUT_ENABLED:'1',
 BEAUTY_PAYPAL_WEBHOOK_ID:'WH-LIVE',
 BEAUTY_TAX_MODE:'configured_bps',
 BEAUTY_TAX_BPS:'600',
 BEAUTY_DATABASE_URL:'postgres://beauty-production',
 DATABASE_URL:'postgres://barbers-production',
 BEAUTY_PAYPAL_CLIENT_ID:'beauty-live',
 BEAUTY_PAYPAL_CLIENT_SECRET:'beauty-secret',
 PAYPAL_CLIENT_ID:'booking-live',
 PAYPAL_CLIENT_SECRET:'booking-secret',
 RENDER_SERVICE_ID:'srv-d6tmai24d50c73cdi0mg'
};
const liveProvider={config:{configured:true,environment:'live'}};
const sandboxProvider={config:{configured:true,environment:'sandbox'}};

test('sandbox checkout stays available and live checkout stays closed by default',()=>{
 assert.equal(beautyCheckoutReadiness(sandboxProvider,{BEAUTY_SANDBOX_CHECKOUT_ENABLED:'1'}).mode,'sandbox');
 assert.equal(beautyCheckoutReadiness(liveProvider,{}).liveCheckoutEnabled,false);
 assert.throws(()=>assertSandboxCheckout(liveProvider,{BEAUTY_SANDBOX_CHECKOUT_ENABLED:'1'}),/sandbox_checkout_disabled/);
 assert.throws(()=>assertBeautyCheckout(liveProvider,{}),/sandbox_checkout_disabled/);
});
test('live checkout stays closed until credentials, database, tax, webhook and service gates pass',()=>{
 assert.equal(beautyCheckoutReadiness(liveProvider,liveEnv).liveCheckoutEnabled,true);
 for(const change of [{BEAUTY_LIVE_CHECKOUT_ENABLED:'0'},{BEAUTY_DATABASE_URL:''},{BEAUTY_DATABASE_URL:liveEnv.DATABASE_URL},{BEAUTY_TAX_MODE:''},{BEAUTY_PAYPAL_WEBHOOK_ID:''},{PAYPAL_CLIENT_ID:liveEnv.BEAUTY_PAYPAL_CLIENT_ID},{RENDER_SERVICE_ID:'srv-d8gn9h77f7vs73evmfgg'}]){
  const ready=beautyCheckoutReadiness(liveProvider,{...liveEnv,...change});
  assert.equal(ready.liveCheckoutEnabled,false);
 }
 assert.equal(beautyCredentialsSeparated({BEAUTY_PAYPAL_CLIENT_ID:'same',PAYPAL_CLIENT_ID:'same'}),false);
 assert.throws(()=>assertBeautyCheckout(liveProvider,{...liveEnv,BEAUTY_TAX_MODE:''}),/live_checkout_not_ready/);
});
test('sandbox tax stays simulated zero and live tax uses integer half-up cents',()=>{
 assert.deepEqual(beautyTaxQuote(1000,{},'sandbox'),{taxCents:0,shippingCents:0,taxTreatment:'simulated_zero_tax_sandbox_only',taxOnProductsCents:0,taxOnBuyerFeeCents:0});
 assert.equal(beautyTaxQuote(1000,liveEnv,'live').taxCents,60);
 assert.equal(beautyTaxQuote(999,{...liveEnv,BEAUTY_TAX_BPS:'1'},'live').taxCents,0);
 assert.equal(beautyTaxQuote(5000,{...liveEnv,BEAUTY_TAX_BPS:'1'},'live').taxCents,1);
 assert.throws(()=>beautyTaxQuote(1000,{BEAUTY_TAX_MODE:'configured_bps'},'live'),/tax_treatment_unconfigured/);
});
test('live tax keeps the exact 6.625 percent rate and integer-cent half-up totals',()=>{
 const rateEnv={...liveEnv,BEAUTY_TAX_MODE:'configured_rate',BEAUTY_TAX_RATE:'6.625',BEAUTY_TAX_BPS:''};
 const products=beautyTaxQuote(1000,rateEnv,'live');
 assert.equal(products.taxRate,'6.625');
 assert.equal(products.taxMilliPercent,6625);
 assert.equal(products.taxBps,null);
 assert.equal(products.taxOnProductsCents,66);
 assert.equal(products.taxCents,66);
 const withFee=beautyTaxQuote(1000,rateEnv,'live',{buyerFeeCents:250});
 assert.equal(withFee.taxOnProductsCents,66);
 assert.equal(withFee.taxOnBuyerFeeCents,17);
 assert.equal(withFee.taxCents,83);
 assert.equal(withFee.taxableBaseCents,1250);
 assert.equal(beautyTaxQuote(100,rateEnv,'live').taxCents,7);
 assert.throws(()=>beautyTaxQuote(1000,{...rateEnv,BEAUTY_TAX_RATE:'6.6251'},'live'),/tax_treatment_unconfigured/);
 assert.equal(beautyCheckoutReadiness(liveProvider,rateEnv).liveCheckoutEnabled,true);
});
test('PayPal hosts stay separated between sandbox and live',()=>{
 assert.deepEqual(beautyPayPalHosts('sandbox').approval,['www.sandbox.paypal.com','sandbox.paypal.com']);
 assert.deepEqual(beautyPayPalHosts('live').api,['api-m.paypal.com','api.paypal.com']);
});
test('sandbox listings stay visible only on d8ui or an explicit local sandbox trial',()=>{
 assert.equal(beautyHideSandboxListings({RENDER_SERVICE_ID:'srv-d8gn9h77f7vs73evmfgg'}),false);
 assert.equal(beautyHideSandboxListings({RENDER_SERVICE_ID:'srv-d6tmai24d50c73cdi0mg'}),true);
 assert.equal(beautyHideSandboxListings({}),true);
 assert.equal(beautyHideSandboxListings({BEAUTY_SANDBOX_CHECKOUT_ENABLED:'1'}),false);
});
test('Beauty database routing uses the dedicated URL even while live checkout is closed',()=>{
 assert.deepEqual(beautyDatabaseTarget({BEAUTY_DATABASE_URL:'postgres://beauty-production',DATABASE_URL:'postgres://barbers-production',BEAUTY_LIVE_CHECKOUT_ENABLED:'0'}),{ok:true,source:'dedicated'});
 assert.deepEqual(beautyDatabaseTarget({RENDER_SERVICE_ID:'srv-d8gn9h77f7vs73evmfgg',DATABASE_URL:'postgres://sandbox'}),{ok:true,source:'sandbox_or_local'});
 assert.deepEqual(beautyDatabaseTarget({RENDER_SERVICE_ID:'srv-d6tmai24d50c73cdi0mg',DATABASE_URL:'postgres://barbers-production'}),{ok:false,error:'beauty_database_missing'});
 assert.deepEqual(beautyDatabaseTarget({BEAUTY_DATABASE_URL:'postgres://same',DATABASE_URL:'postgres://same'}),{ok:false,error:'beauty_database_not_separated'});
});
