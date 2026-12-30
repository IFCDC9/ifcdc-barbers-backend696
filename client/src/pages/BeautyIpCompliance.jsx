import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiGet, apiPost } from '../lib/api.js';
import { getBearerAuthHeaders } from '../lib/authHeaders.js';
import '../styles/beautyIp.css';

export default function BeautyIpCompliance() {
  const [complaints, setComplaints] = useState([]);
  const [selected, setSelected] = useState(null);
  const [audit, setAudit] = useState([]);
  const [reason, setReason] = useState('');
  const [sellerResponse, setSellerResponse] = useState('');
  const [productId, setProductId] = useState('');
  const [sellerId, setSellerId] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    setBusy(true);
    setError('');
    try {
      const result = await apiGet('/api/beauty/admin/ip/complaints', { headers: getBearerAuthHeaders() });
      setComplaints(result.complaints || []);
      setMessage('Compliance queue loaded.');
    } catch {
      setError('Unable to load complaints. Sign in with a Super Admin account and retry.');
    } finally {
      setBusy(false);
    }
  }

  async function openCase(caseRef) {
    setBusy(true);
    setError('');
    try {
      const result = await apiGet(`/api/beauty/admin/ip/complaints/${encodeURIComponent(caseRef)}`, { headers: getBearerAuthHeaders() });
      setSelected(result.complaint);
      setAudit(result.audit || []);
      setSellerResponse(result.complaint?.sellerResponse || '');
    } catch {
      setError('Unable to open that case.');
    } finally {
      setBusy(false);
    }
  }

  async function retryNotify() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiPost(`/api/beauty/admin/ip/complaints/${encodeURIComponent(selected.caseRef)}/retry-notify`, {}, getBearerAuthHeaders());
      await openCase(selected.caseRef);
      await load();
      setMessage(result.skipped ? 'Notice already delivered. Duplicate send blocked.' : 'Notice retry recorded.');
    } catch {
      setError('Notice retry failed. The existing case was kept.');
    } finally {
      setBusy(false);
    }
  }

  async function review(status) {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await apiPost(`/api/beauty/admin/ip/complaints/${encodeURIComponent(selected.caseRef)}/review`, { status, reason, sellerResponse }, getBearerAuthHeaders());
      await openCase(selected.caseRef);
      await load();
      setMessage('Review saved.');
    } catch {
      setError('Review was not saved. Enter a documented reason of at least 8 characters.');
    } finally {
      setBusy(false);
    }
  }

  async function removeListing() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await apiPost(`/api/beauty/admin/ip/complaints/${encodeURIComponent(selected.caseRef)}/remove-listing`, { productId, reason }, getBearerAuthHeaders());
      await openCase(selected.caseRef);
      await load();
      setMessage('Listing removed and audit recorded.');
    } catch {
      setError('Listing removal failed. Confirm the product ID and documented reason.');
    } finally {
      setBusy(false);
    }
  }

  async function suspendSeller() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await apiPost(`/api/beauty/admin/ip/complaints/${encodeURIComponent(selected.caseRef)}/suspend-seller`, { sellerId, reason }, getBearerAuthHeaders());
      await openCase(selected.caseRef);
      await load();
      setMessage('Seller suspended and audit recorded.');
    } catch {
      setError('Seller suspension failed. Confirm the seller ID and documented reason.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { void load(); }, []);

  return (
    <main className="beauty-ip">
      <p className="beauty-ip__eyebrow">SUPER ADMIN • BEAUTY COMPLIANCE</p>
      <h1>IP and counterfeit complaints</h1>
      <p>AURA may categorize complaints and notify the Founder. Enforcement decisions stay with an authorized human administrator. <Link to="/admin/beauty-supply">Manage store</Link> · <Link to="/beauty-supply/ip-policy">Public policy</Link></p>
      <div role="status">{busy ? 'Working…' : message}</div>
      {error && <p role="alert" className="beauty-ip__error">{error}</p>}
      <section>
        <h2>Queue</h2>
        {!complaints.length && <p>No complaints yet.</p>}
        <ul className="beauty-ip__queue">
          {complaints.map((item) => (
            <li key={item.caseRef}>
              <button type="button" onClick={() => openCase(item.caseRef)}>{item.caseRef}</button>
              <span>{item.status} · {item.auraCategory} · {item.complaintType}</span>
            </li>
          ))}
        </ul>
      </section>
      {selected && (
        <section>
          <h2>{selected.caseRef}</h2>
          <p>{selected.rightsHolder} · {selected.reporterName} · {selected.reporterEmail}</p>
          <p>{selected.description}</p>
          <p>AURA: {selected.auraCategory} ({selected.auraConfidence}). {selected.auraRationale}</p>
          <p>Notify status: {selected.notifyStatus}. Listing removed: {selected.listingRemoved ? 'yes' : 'no'}. Seller suspended: {selected.sellerSuspended ? 'yes' : 'no'}.</p>
          {selected.notifyStatus !== 'notified' && (
            <button type="button" disabled={busy} onClick={retryNotify}>Retry service@ notice</button>
          )}
          <label>Seller response<textarea maxLength={2000} value={sellerResponse} onChange={(event) => setSellerResponse(event.target.value)} /></label>
          <label>Documented reason<input maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <div className="beauty-ip__actions">
            <button type="button" disabled={busy} onClick={() => review('under_review')}>Mark under review</button>
            <button type="button" disabled={busy} onClick={() => review('awaiting_seller')}>Await seller response</button>
            <button type="button" disabled={busy} onClick={() => review('resolved_no_action')}>Resolve with no listing action</button>
          </div>
          <label>Product ID to remove<input value={productId} onChange={(event) => setProductId(event.target.value)} /></label>
          <button type="button" disabled={busy} onClick={removeListing}>Remove infringing listing</button>
          <label>Seller ID to suspend<input value={sellerId} onChange={(event) => setSellerId(event.target.value)} /></label>
          <button type="button" disabled={busy} onClick={suspendSeller}>Suspend offending seller</button>
          <h3>Audit log</h3>
          <ul>{audit.map((entry, index) => <li key={`${entry.action}-${index}`}>{entry.action}: {entry.reason}</li>)}</ul>
        </section>
      )}
    </main>
  );
}
