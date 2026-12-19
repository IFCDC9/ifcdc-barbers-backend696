import {BEAUTY_PRICING_POLICY,customerRefundLabel} from '../lib/beautyOrderPricing.js';
import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {apiUrl,fetchWithTimeout} from '../lib/api.js';
import {getStoredToken,getStoredUser,getBearerAuthHeaders} from '../lib/authHeaders.js';
import '../styles/beautyCustomerCheckout.css';
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
const sandboxLabels={reserved:'Reserved · not paid',paypal_created:'Awaiting payment approval',capture_pending:'Verifying payment',review_required:'Payment needs review',paid:'Test payment verified',cancelled:'Cancelled'};
const liveLabels={reserved:'Reserved · not paid',paypal_created:'Awaiting PayPal approval',capture_pending:'Verifying payment',review_required:'Payment needs review',paid:'Payment verified',cancelled:'Cancelled'};
const errors={fee_policy_acceptance_required:'Review and accept the current platform-fee policy before reserving.',authentication_required:'Sign in again to access your orders.',active_account_required:'An active account is required.',customer_trial_not_enabled:'This account is not enabled for checkout.',sandbox_checkout_disabled:'Checkout is paused. No new payment was submitted.',live_checkout_not_ready:'Live checkout is not ready. No payment was submitted.',sandbox_active_order_limit:'You have three unfinished orders. View your orders and resolve them before reserving more.',sandbox_order_expired:'This reservation expired. Cancel the unpaid order before starting another.',sandbox_pickup_only:'Choose products available for pickup. Shipping is not included.',sandbox_limit_100_usd:'Keep the total at or below $100, including the $2.50 fee.',paypal_approval_required:'Open PayPal, approve the payment, then verify it here.',seller_not_authorized:'The seller is not ready for this payment. Contact the store.',order_not_found:'This order is not available to your account.',capture_must_be_reconciled:'Payment may have started. Check payment status before doing anything else.',order_key_conflict:'This saved request belongs to a different bag. Reload your orders before continuing.','Invalid basket':'Availability changed. Refresh the store and review your bag.'};
export default function BeautyCustomerCheckout({items}){
 const token=getStoredToken();
 const [accepted,setAccepted]=useState(false);
 const [eligible,setEligible]=useState(false),[live,setLive]=useState(false),[orders,setOrders]=useState([]),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const pending=useRef(null),mounted=useRef(true);
 const labels=live?liveLabels:sandboxLabels;
 async function request(path,method='GET',body){
  const started=getStoredToken();if(!started)throw Error('authentication_required');
  const res=await fetchWithTimeout(apiUrl('/api/beauty/customer-sandbox'+path),{method,timeoutMs:90000,headers:{...getBearerAuthHeaders(),'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body||{})}:{})});
  const data=await res.json();if(started!==getStoredToken()||!mounted.current)throw Error('session_changed');
  if(!res.ok)throw Error(data.error||'checkout_unavailable');return data;
 }
 useEffect(()=>{
  mounted.current=true;setAccepted(false);setOrders([]);setEligible(false);setLive(false);setMessage('');pending.current=null;
  let active=true;
  if(token)request('/config').then(async config=>{
   if(!active)return;setEligible(config.eligible===true);setLive(config.liveCheckoutEnabled===true);
   const data=await request('/orders');if(active)setOrders(data.orders);
   if(active&&new URLSearchParams(window.location.search).has('beautySandbox'))setMessage(config.liveCheckoutEnabled?'Returned from PayPal. Your payment is confirmed only when your order shows Payment verified.':'Returned from PayPal. Your payment is confirmed only when your order shows Test payment verified.');
  }).catch(()=>{if(active)setMessage('Checkout unavailable. Real customer payments are not open.');});
  return()=>{active=false;mounted.current=false;};
 },[token]);
 async function run(action,id){
  if(busy)return;setBusy(true);setMessage(live?'Updating your order…':'Updating your test order…');
  try{
   let data;
   if(action==='reserve'){
    if(!accepted)throw Error('fee_policy_acceptance_required');
    if(!items.length)throw Error('Choose a pickup product first.');
    const sorted=items.map(x=>({productId:x.productId,quantity:x.quantity})).sort((a,b)=>a.productId.localeCompare(b.productId));
    const user=getStoredUser();if(!user?.id)throw Error('authentication_required');
    const key='ifcdc.beauty.sandbox.request.'+user.id;
    const fingerprint=BEAUTY_PRICING_POLICY+JSON.stringify(sorted);
    if(!pending.current){try{pending.current=JSON.parse(sessionStorage.getItem(key)||'null');}catch{}}
    if(pending.current&&pending.current.fingerprint!==fingerprint)throw Error('Finish or cancel your saved order before changing this checkout request.');
    if(!pending.current){pending.current={fingerprint,requestKey:crypto.randomUUID()};sessionStorage.setItem(key,JSON.stringify(pending.current));}
    data=await request('/orders','POST',{items:sorted,requestKey:pending.current.requestKey,pricingPolicy:BEAUTY_PRICING_POLICY,acceptFeePolicy:accepted});
   }else data=await request(action==='list'?'/orders':'/orders/'+id+'/'+action,action==='list'?'GET':'POST');
   if(data.orders)setOrders(data.orders);else if(data.order)setOrders(old=>[data.order,...old.filter(o=>o.id!==data.order.id)]);
   setMessage(data.order?.status==='paid'?(live?'Payment verified. Check your pickup status below.':'Test payment verified. Check your pickup status below.'):data.order?.status==='capture_pending'||data.order?.status==='review_required'?'Payment is being checked. Keep this order and check its status; do not pay again.':action==='list'?(live?'Your orders are up to date.':'Your test orders are up to date.'):(live?'Order updated.':'Test order updated.'));
  }catch(e){setMessage(errors[e.message]||(['Choose a pickup product first.','Finish or cancel your saved order before changing this checkout request.','Finish or cancel your saved test order before changing this checkout request.'].includes(e.message)?e.message:'This request could not be confirmed. Reload your orders before retrying; do not create a duplicate payment.'));}
  finally{if(mounted.current)setBusy(false);}
 }
 function startAnother(){
  if(!window.confirm(live?'Start a separate order? Check that your previous order is paid or cancelled first.':'Start a separate sandbox order? Check that your previous order is paid or cancelled first.'))return;
  try{sessionStorage.removeItem('ifcdc.beauty.sandbox.request.'+getStoredUser()?.id);}catch{}
  pending.current=null;setMessage(live?'Ready for a separate order. Review your bag before reserving.':'Ready for a separate test order. Review your bag before reserving.');
 }
 return <section className="beauty-customer-checkout" aria-label="Checkout and my orders">
  <h3>Checkout &amp; my orders</h3>
  <p>{live?'Pay with PayPal. Buyers pay one $2.50 platform fee. Sellers pay a 5% commission on the product subtotal. Tax is added to the product subtotal. A product refund returns the product price and collected tax, and PayPal reverses a proportional share of the captured IFCDC platform amount.':'Real customer payments are not open yet. Buyers pay one $2.50 platform fee. Sellers pay a 5% commission on the product subtotal. A product refund returns the product price, and PayPal reverses a proportional share of the captured IFCDC platform amount. Live tax is shown only after production checkout is enabled.'}</p>
  {!token?<p><Link to="/login">Sign in</Link> to view your orders.</p>:<>
   {!eligible&&<p>Checkout is closed. You can still refresh existing orders and pickup status.</p>}
   {eligible&&<div className="beauty-customer-checkout__notice"><strong>{live?'PayPal checkout':'Sandbox trial · test money only'}</strong><p>{live?'Pickup only. Maximum $100 including one $2.50 buyer platform fee and applicable tax. Sellers pay a 5% commission on the product subtotal. A product refund returns the product price and collected tax. PayPal reverses a proportional share of the captured IFCDC platform amount, and IFCDC retains the remainder.':'Pickup only. Maximum $100 including one $2.50 buyer platform fee. Sellers pay a 5% commission on the product subtotal. A product refund returns the product price. PayPal reverses a proportional share of the captured IFCDC platform amount, and IFCDC retains the remainder. Tax and shipping are simulated as zero. Use a separate PayPal sandbox buyer account. Your app sign-in stays the same.'}</p><p>Reserving holds stock for this order. An expired reservation must be explicitly cancelled before stock is released.</p></div>}
   <fieldset disabled={busy}>
    {eligible&&<><label><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> I understand a product refund returns the product price{live?' and collected tax':''}, and PayPal reverses a proportional share of the captured IFCDC platform amount.</label><button type="button" disabled={!items.length||!accepted} onClick={()=>run('reserve')}>{live?'Reserve order from bag':'Reserve test order from bag'}</button></>}
    <button type="button" onClick={()=>run('list')}>{live?'Refresh my orders':'Refresh my test orders'}</button>
    {orders.map(o=><article key={o.id}>
     <h4>{o.sandbox===false?'Order':'Test order'} {o.id.slice(0,8)}</h4><p>{labels[o.status]||'Status unavailable'} · Pickup: {o.pickupStatus} · {customerRefundLabel(o.refundStatus)}</p>
     {o.refundStatus==='completed'&&<p>{Number.isInteger(o.retainedPlatformFeeCents)&&Number.isInteger(o.returnedPlatformFeeCents)?`Refund completed: ${money(o.refundAmountCents)}. Platform fee retained: ${money(o.retainedPlatformFeeCents)}. PayPal returned ${money(o.returnedPlatformFeeCents)} of the ${money(o.originalPlatformFeeCents)} fee.`:'Refund completed. The retained platform fee is not confirmed yet.'} Pickup stays halted.</p>}
     {o.refundStatus==='review_required'&&<p>The refund is under review. Pickup stays halted.</p>}
     {o.refundStatus!=='completed'&&o.refundStatus!=='review_required'&&(o.reviewRequired||o.refundStatus!=='none'||o.pickupStatus==='halted')&&<p>Order on hold. Contact the store before pickup.</p>}
     <ul>{o.quote.lines.map(l=><li key={l.productId}>{l.name} × {l.quantity}<br/>Pickup location: {l.pickupLocation||'Confirm with the store'}</li>)}</ul>
     <p>Products {money(o.quote.subtotalCents)} · buyer fee {money(o.quote.platformFeeCents)}{Number.isInteger(o.quote.commissionCents)?` · seller commission ${money(o.quote.commissionCents)}`:''}{Number.isInteger(o.quote.taxCents)?` · tax ${money(o.quote.taxCents)}`:''}</p><strong>{o.sandbox===false?'Total':'Test total'} {money(o.quote.totalCents)}</strong><p>{o.platformFeeTreatment==='paypal_proportional'?`Product refund amount: ${money(o.refundAmountCents)}. A product refund returns the product price${o.quote.taxCents? ' and collected tax':''}. PayPal reverses a proportional share of the ${money(o.originalPlatformFeeCents)} captured IFCDC platform amount. IFCDC retains the remainder after PayPal confirms it.`:"Historical order: original pricing and full-payment refund terms retained."}</p>
     {['reserved','paypal_created'].includes(o.status)&&<p>Reservation expires {new Date(o.expiresAt).toLocaleString()}</p>}
     {eligible&&o.status==='reserved'&&<button type="button" onClick={()=>run('prepare',o.id)}>{live?'Continue to PayPal':'Continue to test payment'}</button>}
     {eligible&&o.status==='paypal_created'&&<>{o.approvalUrl&&<p><a href={o.approvalUrl}>{live?'Pay with PayPal':'Approve test payment on PayPal'}</a></p>}<button type="button" onClick={()=>run('capture',o.id)}>{live?'Verify and complete payment':'Verify and complete test payment'}</button></>}
     {['capture_pending','review_required'].includes(o.status)&&<><button type="button" onClick={()=>run('reconcile',o.id)}>Check payment status</button>{eligible&&<button type="button" onClick={()=>run('retryCapture',o.id)}>Retry existing payment verification</button>}</>}
     {['reserved','paypal_created'].includes(o.status)&&<button type="button" onClick={()=>{if(window.confirm(live?'Cancel this unpaid reservation? Payment state is checked before stock is released.':'Cancel this unpaid test reservation? Payment state is checked before stock is released.'))run('cancel',o.id);}}>{live?'Cancel unpaid order':'Cancel unpaid test order'}</button>}
     {o.status==='paid'&&o.refundStatus==='none'&&!o.reviewRequired&&o.pickupStatus!=='halted'&&<p>{o.pickupStatus==='collected'?'Pickup recorded as collected.':o.pickupStatus==='ready'?'Ready for pickup at the listed location.':'The store is preparing your pickup.'}</p>}
    </article>)}
    {eligible&&orders.some(o=>['paid','cancelled'].includes(o.status))&&<button type="button" onClick={startAnother}>{live?'Start a separate order':'Start a separate test order'}</button>}
   </fieldset>
  </>}
  <p role="status" aria-live="polite">{busy?'Please wait…':message}</p>
 </section>;
}
