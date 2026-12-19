import {D8UI_RENDER_SERVICE_ID, PRODUCTION_RENDER_SERVICE_ID} from './beautySandboxClientServe.js';
import {beautyLiveTaxMilliPercent,beautyTaxCentsFromMilli,formatBeautyTaxRate} from './client/src/lib/beautyTax.js';

const bookingId=env=>String(env.PAYPAL_CLIENT_ID||'').trim();
const bookingSecret=env=>String(env.PAYPAL_CLIENT_SECRET||env.PAYPAL_SECRET||'').trim();
const beautyId=env=>String(env.BEAUTY_PAYPAL_CLIENT_ID||'').trim();
const beautySecret=env=>String(env.BEAUTY_PAYPAL_CLIENT_SECRET||'').trim();

export function beautyCredentialsSeparated(env=process.env){
 const left=beautyId(env),right=bookingId(env),leftSecret=beautySecret(env),rightSecret=bookingSecret(env);
 if(left&&right&&left===right)return false;
 if(leftSecret&&rightSecret&&leftSecret===rightSecret)return false;
 return true;
}

export function beautyTaxQuote(subtotalCents,env=process.env,mode='sandbox',options={}){
 if(!Number.isSafeInteger(subtotalCents)||subtotalCents<0)throw Error('Invalid basket');
 if(mode!=='live')return {taxCents:0,shippingCents:0,taxTreatment:'simulated_zero_tax_sandbox_only',taxOnProductsCents:0,taxOnBuyerFeeCents:0};
 const milliPercent=beautyLiveTaxMilliPercent(env);
 if(!Number.isSafeInteger(milliPercent))throw Error('tax_treatment_unconfigured');
 const buyerFeeCents=Number.isSafeInteger(options.buyerFeeCents)&&options.buyerFeeCents>0?options.buyerFeeCents:0;
 // NJ sales price includes charges necessary to complete the sale. The $2.50 buyer
 // fee is taxed with the products. Seller commission is not an extra buyer line.
 const taxOnProductsCents=beautyTaxCentsFromMilli(subtotalCents,milliPercent);
 const taxOnBuyerFeeCents=buyerFeeCents?beautyTaxCentsFromMilli(buyerFeeCents,milliPercent):0;
 const taxCents=taxOnProductsCents+taxOnBuyerFeeCents;
 if(!Number.isSafeInteger(taxCents)||taxCents<0)throw Error('tax_treatment_unconfigured');
 const taxMode=String(env.BEAUTY_TAX_MODE||'').trim();
 return {taxCents,shippingCents:0,taxTreatment:taxMode,taxRate:formatBeautyTaxRate(milliPercent),taxMilliPercent:milliPercent,
  taxBps:milliPercent%10===0?milliPercent/10:null,taxOnProductsCents,taxOnBuyerFeeCents,taxableBaseCents:subtotalCents+buyerFeeCents};
}

export function beautyCheckoutReadiness(provider,env=process.env){
 const serviceId=String(env.RENDER_SERVICE_ID||'').trim();
 const sandbox=env.BEAUTY_SANDBOX_CHECKOUT_ENABLED==='1'&&provider?.config?.configured===true&&provider.config.environment==='sandbox';
 const liveRequested=env.BEAUTY_LIVE_CHECKOUT_ENABLED==='1';
 const blockers=[];
 if(liveRequested){
  if(serviceId===D8UI_RENDER_SERVICE_ID)blockers.push('sandbox_service');
  if(provider?.config?.configured!==true||provider.config.environment!=='live')blockers.push('live_credentials');
  if(!beautyCredentialsSeparated(env))blockers.push('booking_credentials_reused');
  const beautyDb=String(env.BEAUTY_DATABASE_URL||'').trim(),bookingDb=String(env.DATABASE_URL||'').trim();
  if(!beautyDb)blockers.push('beauty_database_missing');
  else if(bookingDb&&beautyDb===bookingDb)blockers.push('beauty_database_not_separated');
  try{beautyTaxQuote(1000,env,'live');}catch{blockers.push('tax_treatment_unconfigured');}
  if(!String(env.BEAUTY_PAYPAL_WEBHOOK_ID||'').trim())blockers.push('webhook_unconfigured');
 }
 const live=liveRequested&&blockers.length===0;
 return {sandbox,live,liveCheckoutEnabled:live,blockers,mode:live?'live':sandbox?'sandbox':null};
}

export function assertBeautyCheckout(provider,env=process.env){
 const ready=beautyCheckoutReadiness(provider,env);
 if(ready.mode)return ready;
 if(env.BEAUTY_LIVE_CHECKOUT_ENABLED==='1')throw Error('live_checkout_not_ready');
 throw Error('sandbox_checkout_disabled');
}

// Production and other non-sandbox services hide leftover sandbox test listings.
// d8ui keeps them. A local sandbox trial may show them only when checkout is explicitly enabled.
export function beautyHideSandboxListings(env=process.env){
 const serviceId=String(env.RENDER_SERVICE_ID||'').trim();
 if(serviceId===D8UI_RENDER_SERVICE_ID)return false;
 if(serviceId===PRODUCTION_RENDER_SERVICE_ID||serviceId)return true;
 return String(env.BEAUTY_SANDBOX_CHECKOUT_ENABLED||'').trim()!=='1';
}

export function beautyPayPalHosts(environment){
 return environment==='live'
  ?{approval:['www.paypal.com','paypal.com'],api:['api-m.paypal.com','api.paypal.com']}
  :{approval:['www.sandbox.paypal.com','sandbox.paypal.com'],api:['api-m.sandbox.paypal.com','api.sandbox.paypal.com']};
}
