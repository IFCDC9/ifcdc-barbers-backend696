import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiPost } from '../lib/api.js';
import '../styles/beautyIp.css';

const blank = {
  reporterName: '',
  reporterEmail: '',
  rightsHolder: '',
  complaintType: 'counterfeit',
  listingUrl: '',
  productName: '',
  sellerName: '',
  description: '',
  rightsDescription: '',
  evidenceNotes: '',
  goodFaith: false,
  accuracyStatement: false,
  website: '',
};

export default function BeautyIpReport() {
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const field = (event) => {
    const { name, type, checked, value } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const saved = await apiPost('/api/beauty/ip/complaints', form);
      setReceipt(saved);
      setForm(blank);
    } catch {
      setError('The complaint could not be submitted. Check the required fields and try again. If you already sent several reports, wait and retry later.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="beauty-ip">
      <p className="beauty-ip__eyebrow">IFCDC BEAUTY SUPPLY MARKETPLACE</p>
      <h1>Report Counterfeit or IP Infringement</h1>
      <p>No account is required. After a valid submission you will receive a unique case reference. Notices go to service@ifcdc.org. Read the <Link to="/beauty-supply/ip-policy">intellectual property and counterfeit reporting policy</Link>.</p>
      {receipt ? (
        <section className="beauty-ip__receipt" role="status">
          <h2>Complaint received</h2>
          <p>Case reference: <strong>{receipt.caseRef}</strong></p>
          <p>Keep this reference for follow-up with service@ifcdc.org.</p>
          <button type="button" onClick={() => setReceipt(null)}>Submit another complaint</button>
        </section>
      ) : (
        <form className="beauty-ip__form" onSubmit={submit}>
          <label>Your name<input name="reporterName" required maxLength={120} value={form.reporterName} onChange={field} /></label>
          <label>Your email<input name="reporterEmail" type="email" required maxLength={200} value={form.reporterEmail} onChange={field} /></label>
          <label>Rights holder<input name="rightsHolder" required maxLength={200} value={form.rightsHolder} onChange={field} /></label>
          <label>Complaint type
            <select name="complaintType" value={form.complaintType} onChange={field}>
              <option value="counterfeit">Counterfeit or inauthentic goods</option>
              <option value="trademark">Trademark</option>
              <option value="copyright">Copyright</option>
              <option value="patent">Patent</option>
              <option value="other">Other intellectual property</option>
            </select>
          </label>
          <label>Listing URL<input name="listingUrl" maxLength={500} value={form.listingUrl} onChange={field} placeholder="https://…" /></label>
          <label>Product name<input name="productName" maxLength={200} value={form.productName} onChange={field} /></label>
          <label>Seller name<input name="sellerName" maxLength={200} value={form.sellerName} onChange={field} /></label>
          <label className="beauty-ip__wide">What is being infringed or why the goods appear counterfeit<textarea name="rightsDescription" required minLength={10} maxLength={2000} value={form.rightsDescription} onChange={field} /></label>
          <label className="beauty-ip__wide">Complaint details<textarea name="description" required minLength={20} maxLength={4000} value={form.description} onChange={field} /></label>
          <label className="beauty-ip__wide">Evidence notes<textarea name="evidenceNotes" maxLength={2000} value={form.evidenceNotes} onChange={field} /></label>
          <label className="beauty-ip__hp" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={field} /></label>
          <label className="beauty-ip__check beauty-ip__wide"><input name="goodFaith" type="checkbox" checked={form.goodFaith} onChange={field} required />I have a good-faith belief that the reported use is not authorized.</label>
          <label className="beauty-ip__check beauty-ip__wide"><input name="accuracyStatement" type="checkbox" checked={form.accuracyStatement} onChange={field} required />I confirm that the information in this complaint is accurate.</label>
          <button disabled={busy}>{busy ? 'Submitting…' : 'Submit complaint'}</button>
        </form>
      )}
      {error && <p role="alert" className="beauty-ip__error">{error}</p>}
    </main>
  );
}
