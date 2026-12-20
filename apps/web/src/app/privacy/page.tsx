import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy Policy — Nestmate' };

// TEMPLATE: describes exactly what this codebase does. Have it reviewed by a
// lawyer for your jurisdiction (e.g. GDPR/CCPA) before public launch, and
// replace the contact details.
export default function Privacy() {
  return (
    <main className="wrap" style={{ maxWidth: 760, lineHeight: 1.65 }}>
      <a className="brand" href="/" style={{ textDecoration: 'none' }}>nestmate</a>
      <h1 style={{ fontFamily: 'Georgia, serif' }}>Privacy Policy</h1>
      <p className="muted">Last updated: November 8, 2026</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> your email address and mobile number, used to sign you in and confirm you’re a real person. Neither is ever shown to other members.</li>
        <li><strong>Profile:</strong> what you choose to share, such as first name, age, gender, school or employer, area, bio, lifestyle answers, room details, budget, dates, preferences and photos.</li>
        <li><strong>Activity:</strong> likes, passes, matches, messages, blocks and reports.</li>
        <li><strong>ID verification (optional):</strong> handled by Stripe Identity. Stripe processes your ID document and selfie. We receive only the result and whether you are 18 or older, then ask Stripe to delete (redact) the ID data.</li>
        <li><strong>Device:</strong> a push-notification token if you allow notifications, and basic error reports (no message content) to fix crashes.</li>
      </ul>

      <h2>How it’s used</h2>
      <ul>
        <li>To show your profile to other verified members and calculate compatibility.</li>
        <li>To deliver messages between people who have both liked each other.</li>
        <li>To keep the community safe: verification, rate limits, reviewing reports, and removing accounts that break the rules.</li>
      </ul>
      <p>We don’t sell your data or use it for advertising.</p>

      <h2>Who can see what</h2>
      <ul>
        <li>Your profile and photos are visible only to members who have confirmed their email and phone, and never to people you’ve blocked.</li>
        <li>Nobody can see who you liked unless you match.</li>
        <li>Messages are visible only to the two people in the conversation. Our trust and safety staff may review content related to a report.</li>
        <li>Photos have location metadata removed before upload and are served through short-lived private links.</li>
      </ul>

      <h2>Service providers</h2>
      <p>Supabase (database, authentication and storage), Vercel (hosting), Stripe (ID verification), Twilio (SMS codes), Expo (push notifications) and Cloudflare (bot protection) process data on our behalf.</p>

      <h2>Your choices</h2>
      <ul>
        <li>Edit or pause your profile at any time.</li>
        <li>Turn notifications off in Account &amp; privacy.</li>
        <li><strong>Delete your account</strong> in Account &amp; privacy. This permanently deletes your profile, photos, matches and messages, and redacts any ID-check data at Stripe.</li>
      </ul>

      <h2>Age</h2>
      <p>Nestmate is only for people 18 and older. Accounts that fail age verification are removed.</p>

      <h2>Contact</h2>
      <p>Questions or requests: privacy@your-domain.example</p>
      <p><a href="/terms">Terms of Service</a> · <a href="/app">Open the app</a></p>
    </main>
  );
}
