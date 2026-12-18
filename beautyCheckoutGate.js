import {D8UI_RENDER_SERVICE_ID} from './beautySandboxClientServe.js';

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

export function beautyTaxQuote(subtotalCents,env=process.env,mode='sandbox'){
 if(!Number.isSafeInteger(subtotalCents)||subtotalCents<0)throw Error('Invalid basket');
 if(mode!=='live')return {taxCents:0,shippingCents:0,taxTreatment:'simulated_zero_tax_sandbox_only'};
 const taxMode=String(env.BEAUTY_TAX_MODE||'').trim();
 const bps=Number(env.BEAUTY_TAX_BPS);
 if(taxMode!=='configured_bps'||!Number.isSafeInteger(bps)||bps<0||bps>2000)throw Error('tax_treatment_unconfigured');
 const taxCents=Number((BigInt(subtotalCents)*BigInt(bps)*2n+10000n)/20000n);
 if(!Number.isSafeInteger(taxCents)||taxCents<0)throw Error('tax_treatment_unconfigured');
 return {taxCents,shippingCents:0,taxTreatment:'configured_bps',taxBps:bps};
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

export function beautyPayPalHosts(environment){
 return environment==='live'
  ?{approval:['www.paypal.com','paypal.com'],api:['api-m.paypal.com','api.paypal.com']}
  :{approval:['www.sandbox.paypal.com','sandbox.paypal.com'],api:['api-m.sandbox.paypal.com','api.sandbox.paypal.com']};
}
