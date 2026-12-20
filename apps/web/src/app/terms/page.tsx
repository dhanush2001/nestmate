import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Terms of Service — Nestmate' };

// TEMPLATE: have this reviewed by a lawyer before public launch.
export default function Terms() {
  return (
    <main className="wrap" style={{ maxWidth: 760, lineHeight: 1.65 }}>
      <a className="brand" href="/" style={{ textDecoration: 'none' }}>nestmate</a>
      <h1 style={{ fontFamily: 'Georgia, serif' }}>Terms of Service</h1>
      <p className="muted">Last updated: November 8, 2026</p>

      <h2>Who can use Nestmate</h2>
      <p>You must be at least 18, use your real identity, and keep only one account. Don’t use Nestmate if you’ve been removed from it before.</p>

      <h2>What Nestmate is (and isn’t)</h2>
      <p>Nestmate helps people find roommates. We are not a landlord, broker or party to any lease or rental agreement. Verification lowers risk but doesn’t guarantee anyone’s identity, intentions or the condition of a property. Always meet in person, view the room, and sign a written agreement before paying anything.</p>

      <h2>Community rules</h2>
      <ul>
        <li>No fake profiles, impersonation, or listings for rooms you don’t control.</li>
        <li>No asking for money, deposits, gift cards, crypto or ID documents before an in-person viewing.</li>
        <li>No harassment, hate, threats, sexual content or spam.</li>
        <li>No discrimination that breaks fair-housing law. Preferences for a shared living space are allowed only where the law permits.</li>
        <li>Don’t scrape, automate or try to get around our security.</li>
      </ul>
      <p>We may remove content, suspend or ban accounts that break these rules, and report illegal activity to the authorities.</p>

      <h2>Your content</h2>
      <p>You own what you post. You give us permission to host and show it to other members so the service works. You’re responsible for having the right to post your photos.</p>

      <h2>Safety and reports</h2>
      <p>Report anything that feels wrong using “Report or block”. Reports are confidential. In an emergency, contact local emergency services first.</p>

      <h2>Liability</h2>
      <p>Nestmate is provided “as is.” To the extent the law allows, we aren’t liable for disputes between members, rental arrangements, or losses arising from meeting other members.</p>

      <h2>Ending your account</h2>
      <p>You can delete your account at any time in Account &amp; privacy.</p>

      <h2>Contact</h2>
      <p>legal@your-domain.example</p>
      <p><a href="/privacy">Privacy Policy</a> · <a href="/app">Open the app</a></p>
    </main>
  );
}
