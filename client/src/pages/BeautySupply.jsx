import { Link } from 'react-router-dom';
import { getStoredUser } from '../lib/authHeaders.js';
import '../styles/beautySupply.css';

const PREVIEWS = [
  { src: '/images/beauty-prelaunch/clippers.jpg', title: 'Hair clippers and trimmers', alt: 'Professional hair clippers and trimmers arranged as a promotional preview' },
  { src: '/images/beauty-prelaunch/hair-products.jpg', title: 'Professional hair products', alt: 'Professional hair care products arranged as a promotional preview' },
  { src: '/images/beauty-prelaunch/accessories.jpg', title: 'Barbering accessories', alt: 'Barbering accessories arranged as a promotional preview' },
  { src: '/images/beauty-prelaunch/essentials.jpg', title: 'Beauty essentials', alt: 'Beauty essentials arranged as a promotional preview' },
];

export default function BeautySupply() {
  const user = getStoredUser();
  const canManage = user?.isSuperAdmin === true || user?.role === 'super_admin' || user?.isOwner === true;

  return (
    <section className="ifcdc-beauty ifcdc-beauty--prelaunch" aria-labelledby="beauty-title">
      <div className="ifcdc-beauty__servicebar">
        IFCDC BEAUTY SUPPLY
        <span>Professional beauty and barbering essentials.</span>
      </div>
      <header className="ifcdc-beauty__hero">
        <div>
          <span className="ifcdc-beauty__eyebrow">IFCDC BEAUTY SUPPLY</span>
          <h1 id="beauty-title">COMING SOON</h1>
          <p>Professional beauty and barbering essentials.</p>
        </div>
        <div className="ifcdc-beauty__brand-panel">
          <img className="ifcdc-beauty__glowing-logo" src="/icon-512.png" alt="IFCDC gold ring logo" width="144" height="144" />
          <div className="ifcdc-beauty__actions">
            {canManage ? <Link to="/admin/beauty-supply">Manage store</Link> : null}
            {canManage ? <Link to="/admin/beauty-supply/ip-compliance">IP compliance</Link> : null}
            <Link to="/beauty-supply/report-ip">Report Counterfeit or IP Infringement</Link>
          </div>
        </div>
      </header>
      <div className="ifcdc-beauty__banner">
        <strong>PRELAUNCH PREVIEW</strong>
        <span>Promotional images only. These are not inventory and are not available for purchase.</span>
      </div>
      <div className="ifcdc-beauty__prelaunch-grid">
        {PREVIEWS.map((item) => (
          <article key={item.src}>
            <img src={item.src} alt={item.alt} width="640" height="640" />
            <h2>{item.title}</h2>
            <p>Promotional preview</p>
          </article>
        ))}
      </div>
      <footer className="ifcdc-beauty__partners">
        <div>
          <strong>FOR THE PROFESSIONAL.</strong>
          <p>Clippers, trimmers and essentials for your station.</p>
        </div>
        <div>
          <strong>FOR YOUR EVERYDAY.</strong>
          <p>Hair, beard and beauty care for your routine.</p>
        </div>
        <div>
          <strong>OPENING SOON.</strong>
          <p>The IFCDC Beauty Supply collection is being prepared for launch.</p>
        </div>
        <div>
          <strong>MARKETPLACE COMPLIANCE.</strong>
          <p><Link to="/beauty-supply/report-ip">Report Counterfeit or IP Infringement</Link> · <Link to="/beauty-supply/ip-policy">IP and counterfeit policy</Link></p>
        </div>
      </footer>
    </section>
  );
}
