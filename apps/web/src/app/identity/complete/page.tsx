import { ReturnToApp } from './return-to-app';

export const dynamic = 'force-static';

/** Stripe's hosted ID check returns here; we bounce straight back into the app. */
export default function IdentityComplete() {
  const deepLink = process.env.MOBILE_RETURN_URL ?? 'nestmate://verify';
  return (
    <main className="wrap" style={{ textAlign: 'center', paddingTop: 80 }}>
      <div className="brand">nestmate</div>
      <h1 style={{ fontFamily: 'Georgia, serif' }}>Thanks — your check is submitted</h1>
      <p className="muted">Results usually arrive within a minute or two. You can head back to the app.</p>
      <ReturnToApp href={deepLink} />
    </main>
  );
}
