import { authenticate, supabaseAdmin } from '@/lib/supabase';
import { clientIp, errors, json, rateLimit } from '@/lib/http';
import { stripe } from '@/lib/stripe';
import { env } from '@/lib/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/identity/session
 * Starts a Stripe Identity check (government ID + live selfie) for the caller.
 * Returns the hosted verification URL the app opens in an in-app browser.
 */
export async function POST(req: Request) {
  const ipWait = rateLimit(`idv-ip:${clientIp(req)}`, 20, 60 * 60_000);
  if (ipWait) return errors.tooMany(ipWait);

  const auth = await authenticate(req);
  if (!auth) return errors.unauthorized();
  const { user } = auth;
  // Web users come back to the web app; mobile users to the page that deep-links into the app.
  const body = (await req.json().catch(() => ({}))) as { returnTo?: string };
  const returnPath = body.returnTo === 'web' ? '/app/verify' : '/identity/complete';

  const userWait = rateLimit(`idv-user:${user.id}`, 5, 60 * 60_000);
  if (userWait) return errors.tooMany(userWait);

  // Must have confirmed email + phone and a profile first (cheap checks before a paid check).
  if (!user.email_confirmed_at || !user.phone_confirmed_at) {
    return errors.badRequest('Verify your email and phone number first.');
  }
  const admin = supabaseAdmin();
  const { data: profile } = await admin.from('profiles').select('id, status, id_verified').eq('id', user.id).maybeSingle();
  if (!profile) return errors.badRequest('Create your profile first.');
  if (profile.status === 'banned') return errors.forbidden();
  if (profile.id_verified) return errors.conflict('Already verified.');

  const s = stripe();
  const { data: existing } = await admin
    .from('identity_verifications').select('stripe_session_id, status').eq('user_id', user.id).maybeSingle();

  // Reuse an open session instead of paying for a new one.
  if (existing && (existing.status === 'requires_input' || existing.status === 'processing')) {
    const prev = await s.identity.verificationSessions.retrieve(existing.stripe_session_id);
    if (prev.status === 'processing') return json({ status: 'processing' });
    if (prev.status === 'requires_input' && prev.url) return json({ status: 'requires_input', url: prev.url });
  }

  const session = await s.identity.verificationSessions.create(
    {
      type: 'document',
      client_reference_id: user.id,
      metadata: { user_id: user.id },
      return_url: `${env().APP_URL}${returnPath}`,
      options: {
        document: {
          allowed_types: ['driving_license', 'passport', 'id_card'],
          require_live_capture: true,
          require_matching_selfie: true,
        },
      },
    },
    // A double click gets the same session. The key also covers the return URL and the previous
    // session, so a retry from the other platform, or after a cancel, isn't refused or handed a dead session.
    { idempotencyKey: `idv-${user.id}-${returnPath}-${existing?.stripe_session_id ?? 'new'}-${Math.floor(Date.now() / 600_000)}` },
  );
  if (!session.url) return errors.server();

  const { error } = await admin.from('identity_verifications').upsert({
    user_id: user.id,
    stripe_session_id: session.id,
    status: 'requires_input',
    last_error_code: null,
    updated_at: new Date().toISOString(),
  });
  if (error) return errors.server();

  return json({ status: 'requires_input', url: session.url });
}
