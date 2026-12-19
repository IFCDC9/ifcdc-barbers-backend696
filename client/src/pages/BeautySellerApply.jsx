import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiPost } from '../lib/api.js';
import { getBearerAuthHeaders, getStoredToken, getStoredUser } from '../lib/authHeaders.js';
import '../styles/beautyManage.css';

export default function BeautySellerApply() {
  const user = getStoredUser();
  const [businessName, setBusinessName] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiPost('/api/beauty/seller-applications', { businessName, contactEmail: user?.email, notes }, getBearerAuthHeaders());
      setMessage('Application received. The Founder will review it. There is no seller subscription fee. Approved sellers pay a 5% commission on the product subtotal. Buyers pay one $2.50 platform fee per order.');
      setBusinessName('');
      setNotes('');
    } catch {
      setError('The application could not be saved. Sign in, check the business name, then retry.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="beauty-manage">
      <header>
        <p className="beauty-manage__eyebrow">IFCDC BEAUTY MARKETPLACE</p>
        <h1>Sell with IFCDC Beauty</h1>
        <p>Register your brand for Founder review. After acceptance you can prepare products, photographs and inventory. Checkout stays closed until production release. Sellers do not pay a subscription fee.</p>
        <Link to="/beauty-supply">Back to the store</Link>
        {' · '}
        <Link to="/beauty-supply/seller">Open seller desk</Link>
      </header>
      {!getStoredToken() ? <p><Link to="/login">Sign in</Link> to submit a seller application with your IFCDC account.</p> : (
        <form className="beauty-manage__form" onSubmit={submit}>
          <label>Business or brand name<input required maxLength={200} value={businessName} onChange={e => setBusinessName(e.target.value)} /></label>
          <label>Account email<input readOnly value={user?.email || ''} /></label>
          <label>Pickup city or notes<textarea maxLength={500} value={notes} onChange={e => setNotes(e.target.value)} /></label>
          <button disabled={busy}>{busy ? 'Sending…' : 'Submit seller application'}</button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="beauty-manage__error">{error}</p>}
    </main>
  );
}
