import { Link } from 'react-router-dom';
import '../styles/beautyIp.css';

export default function BeautyIpPolicy() {
  return (
    <main className="beauty-ip">
      <p className="beauty-ip__eyebrow">IFCDC BEAUTY SUPPLY MARKETPLACE</p>
      <h1>Intellectual property and counterfeit reporting policy</h1>
      <p>IFCDC Beauty Supply accepts reports of suspected counterfeit goods and intellectual property infringement without requiring an account. Each accepted complaint receives a unique case reference. Notices are sent to <a href="mailto:service@ifcdc.org">service@ifcdc.org</a>.</p>
      <p><Link to="/beauty-supply/report-ip">Report Counterfeit or IP Infringement</Link> · <Link to="/beauty-supply">Return to the store</Link></p>

      <h2>What you can report</h2>
      <ul>
        <li>Suspected counterfeit or otherwise inauthentic Beauty Supply goods</li>
        <li>Trademark misuse, including unauthorized use of a brand name or logo</li>
        <li>Copyright complaints about copied photographs, packaging, or other protected works</li>
        <li>Patent or other intellectual property complaints that identify the listing and the right claimed</li>
      </ul>

      <h2>How to submit a complaint</h2>
      <p>Use the public reporting form. Include your name, contact email, the rights holder, the listing or product, a description of the right, and a good-faith statement. Do not send payment-card numbers, passwords, or unrelated personal records.</p>

      <h2>Review and enforcement</h2>
      <p>AURA may categorize a complaint and notify the Founder. AURA does not remove listings or suspend sellers. Only an authorized human administrator may remove an infringing listing or suspend a seller, and each action requires a documented reason and an audit record.</p>

      <h2>Privacy</h2>
      <p>Reporter contact details are used to investigate the complaint and are not published on the storefront. Public confirmation shows only the case reference. Administrators with Super Admin access can review the complaint, evidence notes, seller responses, and resolution history.</p>

      <h2>Copyright notice-and-takedown</h2>
      <p>This policy is an operational reporting channel for the Beauty Supply Marketplace. IFCDC has not verified a U.S. Copyright Office designated-agent registration for DMCA notice-and-takedown, and this page does not claim DMCA safe-harbor protection. Copyright complaints received here will still be reviewed by an authorized administrator. Separate legal steps may be required before any DMCA safe-harbor representation is made, including designated-agent registration, a published agent address, repeat-infringer handling, and a counter-notice process.</p>

      <h2>Contact</h2>
      <p>Questions about a submitted case may be sent to <a href="mailto:service@ifcdc.org">service@ifcdc.org</a> with the case reference.</p>
    </main>
  );
}
