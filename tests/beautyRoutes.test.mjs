import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, copyFile, mkdir, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import express from 'express';
// Isolate server boot/dependencies; exercise the actual router with injected auth and DB.
test('HTTP catalog routes enforce authentication, current Founder role and conflicts',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'beauty-route-'));
 let server;
 try {
  await writeFile(join(dir,'package.json'),'{"type":"module"}');
  await mkdir(join(dir,'client/src/lib'),{recursive:true});
  for(const file of ['beautyCustomerSandboxRoutes.js','beautySandboxOperations.js','beautySandboxRefundContract.js','beautySandboxWebhooks.js','beautySandboxCheckoutRoutes.js','beautySandboxCheckout.js','beautySandboxPaymentContract.js','beautySellerPayments.js','beautySellerDesk.js','beautySellerRoutes.js','beautyProductPhotos.js','beautyRoutes.js','beautyCatalogService.js','beautyOrderService.js','beautyOrderDrafts.js','beautyCheckoutGate.js','beautySandboxClientServe.js','paypalRefund.cjs','paypalEnv.cjs','publicPublicationPolicy.js','client/src/lib/beautyOrderPricing.js','client/src/lib/beautyCatalog.js','client/src/lib/beautyTax.js'])
   await copyFile(new URL('../'+file,import.meta.url),join(dir,file));
  await writeFile(join(dir,'db.js'),'export const getDbPool = () => {throw Error("unexpected live database access")};export const dbQuery = () => {throw Error("unexpected live database access")};export const getBeautyDbPool = () => {throw Error("unexpected beauty database access")};export const beautyDbQuery = () => {throw Error("unexpected beauty database access")};');
  await writeFile(join(dir,'authRoutes.js'),'export const resolveAuthPayload = () => null;');
  await writeFile(join(dir,'authPlatformJwt.js'),'export const isJwtGlobalSuperScope = u => u?.isSuperAdmin === true;');
  const require=createRequire(import.meta.url);
  const expressDir=dirname(require.resolve('express/package.json'));
  const multerDir=dirname(require.resolve('multer/package.json'));
  await mkdir(join(dir,'node_modules'));await symlink(expressDir,join(dir,'node_modules/express'),process.platform==='win32'?'junction':'dir');
  await symlink(multerDir,join(dir,'node_modules/multer'),process.platform==='win32'?'junction':'dir');
  const {createBeautyRouter}=await import(pathToFileURL(join(dir,'beautyRoutes.js')));
  let role='super_admin', queries=0, revision=0, catalog={sellers:[],products:[],sellerApplications:[]};
  const query=async (sql,args=[])=>{
   queries++;
   if(sql.includes('FROM app_users'))return {rows:[{role,account_status:'active',email:'seller@example.com'}]};
   if(sql.includes('SELECT revision, catalog'))return {rows:[{revision,catalog}]};
   if(sql.includes('UPDATE beauty_catalog_state')){
    if(args[1]!==revision)return {rows:[]};
    catalog=JSON.parse(args[0]);
    revision+=1;
    return {rows:[{revision}]};
   }
   return {rows:[]};
  };
  const app=express();
  app.use(createBeautyRouter({query,resolveToken:t=>t==='founder'?{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',isSuperAdmin:true}:t==='manager'?{id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}:t==='seller'?{id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc'}:null}));
  server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const url=`http://127.0.0.1:${server.address().port}`;
  const request=(path,token,init={})=>fetch(url+path,{...init,headers:{...(token?{Authorization:`Bearer ${token}`} : {}),...init.headers}});
  let res=await request('/api/beauty/catalog');assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');assert.deepEqual((await res.json()).products,[]);
  const checkoutConfig=await request('/api/beauty/checkout-config');assert.equal(checkoutConfig.status,200);const checkout=await checkoutConfig.json();assert.equal(checkout.liveCheckoutEnabled,false);assert.equal(checkout.sandbox,true);assert.equal(checkout.hideSandboxListings,true);assert.equal(checkout.sellerSubscriptionFeeCents,0);assert.equal('secret' in checkout,false);
  assert.equal((await request('/api/beauty/seller-applications',null,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({businessName:'North Chair',contactEmail:'seller@example.com',notes:'Newark pickup'})})).status,401);
  const applied=await request('/api/beauty/seller-applications','seller',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({businessName:'North Chair',contactEmail:'seller@example.com',notes:'Newark pickup'})});
  assert.equal(applied.status,201);assert.equal((await applied.json()).sellerSubscriptionFeeCents,0);
  assert.equal((await request('/api/beauty/orders')).status,401);
  assert.equal((await request('/api/beauty/orders','manager')).status,200);
  assert.equal((await request('/api/beauty/orders/not-a-uuid','manager')).status,404);
  assert.equal((await request('/api/beauty/admin/sandbox-checkout','manager')).status,403);
  assert.equal((await request('/api/beauty/admin/sandbox-checkout/webhooks','manager')).status,403);
  assert.equal((await request('/api/beauty/paypal/sandbox-webhook',null,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'FAKE'})})).status,503);
  assert.equal((await request('/api/beauty/admin/sandbox-checkout')).status,401);
  assert.equal((await request('/api/beauty/admin/sandbox-checkout','founder')).status,200);
  assert.equal((await request('/api/beauty/admin/sandbox-checkout','founder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:[],pricingPolicy:'buyer_fee_seller_commission_v1',acceptFeePolicy:true})})).status,503);
  const before=queries;
  assert.equal((await request('/api/beauty/admin/catalog')).status,401);
  assert.equal((await request('/api/beauty/admin/seller-payments/config','manager')).status,403);
  assert.equal((await request('/api/beauty/admin/catalog','manager')).status,403);assert.equal(queries,before);
  assert.equal((await request('/api/beauty/admin/catalog','founder')).status,200);
  const paymentConfig=await request('/api/beauty/admin/seller-payments/config','founder');assert.equal(paymentConfig.status,200);const pc=await paymentConfig.json();assert.equal(pc.checkoutEnabled,false);assert.equal('secret' in pc,false);
  assert.equal((await request('/api/beauty/admin/seller-payments/missing/start','founder',{method:'POST'})).status,404);
  assert.equal((await request('/api/beauty/admin/seller-payments/missing/refresh','manager',{method:'POST'})).status,403);
  role='user';assert.equal((await request('/api/beauty/admin/catalog','founder')).status,403);
  role='super_admin';
  const adminCatalog=await (await request('/api/beauty/admin/catalog','founder')).json();
  assert.equal(adminCatalog.sellerApplications[0].businessName,'North Chair');
  assert.equal(adminCatalog.inventory.pendingApplicationCount,1);
  const accepted=await request(`/api/beauty/admin/seller-applications/${adminCatalog.sellerApplications[0].id}/accepted`,'founder',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  assert.equal(accepted.status,200);assert.equal((await accepted.json()).sellers[0].status,'pending');
  const revenue=await request('/api/beauty/admin/revenue','founder');assert.equal(revenue.status,200);assert.equal((await revenue.json()).sellerSubscriptionFeeCents,0);
  assert.equal((await request('/api/beauty/admin/catalog','founder',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:0,sellers:[],products:[]})})).status,409);
  assert.equal((await request('/api/beauty/admin/catalog','founder',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:0,sellers:[],products:[{}]})})).status,400);
 } finally {if(server)await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
