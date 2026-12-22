import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiGet, apiPut, apiUrl, fetchWithTimeout } from '../lib/api.js';
import { getBearerAuthHeaders, getStoredToken, getStoredUser } from '../lib/authHeaders.js';
import { BEAUTY_CATEGORIES } from '../lib/beautyCatalog.js';
import { productFromBeautyForm } from '../lib/beautyAdmin.js';
import '../styles/beautyManage.css';

const blank = () => ({imageUrl:'',name:'',brand:'',sellerId:'',category:BEAUTY_CATEGORIES[0],price:'',stock:'0',shipping:false,pickup:true,pickupLocation:'',independentBrand:false,status:'draft',revenueModel:'resale',cost:'',commission:''});
const money = cents => (cents / 100).toFixed(2);
const moneyReport = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format((Number(cents)||0)/100);

export default function BeautySellerDesk() {
  const user = getStoredUser();
  const [desk,setDesk]=useState(null),[form,setForm]=useState(blank),[editing,setEditing]=useState(null);
  const [busy,setBusy]=useState(true),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [revenue,setRevenue]=useState(null);
  const field = e => setForm(f=>({...f,[e.target.name]:e.target.type==='checkbox'?e.target.checked:e.target.value}));

  async function load() {
    setBusy(true);setError('');
    try {
      const result=await apiGet('/api/beauty/seller/desk',{headers:getBearerAuthHeaders()});
      setDesk(result);setForm({...blank(),sellerId:result.seller.id,brand:result.seller.name});
      setEditing(null);setMessage('Seller desk loaded. Products stay in draft until the Founder publishes them.');
      try { setRevenue(await apiGet('/api/beauty/seller/revenue',{headers:getBearerAuthHeaders()})); } catch { setRevenue(null); }
    } catch {
      setError('Seller desk is available after the Founder accepts your application. Sign in with the same account you used to apply.');
    } finally { setBusy(false); }
  }
  useEffect(()=>{void load();},[]);

  async function save(products) {
    setBusy(true);setError('');
    try {
      const saved=await apiPut('/api/beauty/seller/products',{revision:desk.revision,products},getBearerAuthHeaders());
      setDesk(saved);setEditing(null);setForm({...blank(),sellerId:saved.seller.id,brand:saved.seller.name});
      setMessage('Inventory saved as drafts. The Founder publishes approved products. Live checkout stays closed.');
    } catch {
      setError('Save failed. Reload the desk and reapply your changes. You can only edit your own products.');
    } finally { setBusy(false); }
  }

  function addProduct(e) {
    e.preventDefault();setError('');
    try {
      const product=productFromBeautyForm({...form,sellerId:desk.seller.id,status:'draft'},[desk.seller],editing);
      const products=editing?desk.products.map(p=>p.id===editing?product:p):[...desk.products,product];
      void save(products);
    } catch(err){setError(err.message);}
  }

  async function uploadPhoto(file) {
    if(!file)return;
    setBusy(true);setError('');
    try {
      const body=new FormData();body.append('photo',file);
      const res=await fetchWithTimeout(apiUrl('/api/beauty/seller/photos'),{method:'POST',headers:getBearerAuthHeaders(),body,timeoutMs:30000});
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'photo_upload_unavailable');
      setForm(f=>({...f,imageUrl:data.imageUrl}));
      setMessage('Photograph uploaded. Add or save the product to keep it.');
    } catch {
      setError('Photograph upload failed. Use a JPEG, PNG, or WebP image up to 2 MB.');
    } finally { setBusy(false); }
  }

  if(!getStoredToken()) {
    return <main className="beauty-manage"><h1>Seller desk</h1><p>Sign in to prepare products and inventory. Live checkout stays closed.</p><Link to="/login">Sign in</Link></main>;
  }

  return <main className="beauty-manage">
    <header>
      <p className="beauty-manage__eyebrow">IFCDC BEAUTY MARKETPLACE</p>
      <h1>Seller desk</h1>
      <p>Prepare your products, photographs, pickup details and inventory. The Founder approves publication. Checkout stays closed. There is no seller subscription fee. Approved sales use a 5% commission. Buyers pay one $2.50 platform fee per order.</p>
      <p>{user?.email}</p>
      <Link to="/beauty-supply">View storefront</Link>
    </header>
    <div role="status">{busy?'Working…':message}</div>
    {error&&<p role="alert" className="beauty-manage__error">{error}</p>}
    <div className="beauty-manage__actions"><button disabled={busy} onClick={()=>void load()}>Reload desk</button></div>
    {desk&&<>
      <section><h2>{desk.seller.name}</h2><p>Status: {desk.seller.status}. {desk.products.length} products · {desk.products.reduce((n,p)=>n+(p.stock||0),0)} units in stock.</p></section>
      <section><h2>Your revenue</h2>{revenue?<p>Paid orders {revenue.paidOrderCount||0} · gross {moneyReport(revenue.seller?.grossSalesCents)} · commission {moneyReport(revenue.seller?.commissionCents)} · net {moneyReport(revenue.seller?.netCents)}. Subscription fees {moneyReport(revenue.sellerSubscriptionFeeCents)}.</p>:<p>Revenue appears after paid Beauty orders. Live checkout remains closed.</p>}</section>
      <section><h2>{editing?'Edit product':'Add product'}</h2>
        <form className="beauty-manage__form" onSubmit={addProduct}>
          <label>Product name<input name="name" required maxLength={200} value={form.name} onChange={field}/></label>
          <label>Brand<input name="brand" required maxLength={200} value={form.brand} onChange={field}/></label>
          <label>Product photo URL (HTTPS)<input name="imageUrl" type="text" maxLength={2000} placeholder="https://… or uploaded photo" value={form.imageUrl} onChange={field}/></label>
          <label>Upload photograph<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value='';void uploadPhoto(file);}}/></label>
          {form.imageUrl&&<p><img src={form.imageUrl} alt="Product preview" width="120" height="120" onError={e=>{e.currentTarget.hidden=true;}}/></p>}
          <label>Category<select name="category" value={form.category} onChange={field}>{BEAUTY_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Retail price (USD)<input required name="price" inputMode="decimal" value={form.price} onChange={field}/></label>
          <label>Available stock<input required name="stock" inputMode="numeric" value={form.stock} onChange={field}/></label>
          <label>Public pickup address<input required maxLength={500} name="pickupLocation" value={form.pickupLocation} onChange={field}/></label>
          <button disabled={busy}>{editing?'Save product draft':'Add product draft'}</button>
        </form>
      </section>
      <section><h2>Your products</h2>{!desk.products.length&&<p>No products yet. Add real inventory only.</p>}
        {desk.products.map(p=><article key={p.id}><small>{p.status}</small><h3>{p.name}</h3><p>${money(p.priceCents)} · {p.stock} in stock</p>{p.pickupLocation&&<p>Pickup: {p.pickupLocation}</p>}<button type="button" onClick={()=>{setEditing(p.id);setForm({imageUrl:p.imageUrl||'',name:p.name,brand:p.brand,sellerId:p.sellerId,category:p.category,price:money(p.priceCents),stock:String(p.stock),shipping:false,pickup:true,pickupLocation:p.pickupLocation||'',independentBrand:p.independentBrand,status:'draft',revenueModel:p.revenueModel||'resale',cost:'',commission:''});}}>Edit {p.name}</button></article>)}
      </section>
    </>}
  </main>;
}
