import type Stripe from 'stripe';
import { supabaseAdmin } from '@/lib/supabase';
import { errors, json } from '@/lib/http';
import { ageFromDob, stripe } from '@/lib/stripe';
import { env } from '@/lib/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HANDLED = new Set([
  'identity.verification_session.verified',
  'identity.verification_session.requires_input',
  'identity.verification_session.processing',
  'identity.verification_session.canceled',
]);

/**
 * Stripe webhook. The signature is verified against the raw body, so
 * nobody can forge a "verified" event. Handlers are idempotent.
 */
export async function POST(req: Request) {
  const sig = req.headers.get('stripe-signature');
  if (!sig) return errors.badRequest('missing signature');
  const raw = await req.text();
  if (raw.length > 512 * 1024) return errors.badRequest('payload too large');

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(raw, sig, env().STRIPE_WEBHOOK_SECRET);
  } catch {
    return errors.badRequest('invalid signature');
  }
  if (!HANDLED.has(event.type)) return json({ received: true });

  const session = event.data.object as Stripe.Identity.VerificationSession;
  const userId = session.metadata?.user_id;
  if (!userId) return json({ received: true });

  const admin = supabaseAdmin();
  // Only accept events for the session we issued to this user.
  const { data: row, error: readErr } = await admin
    .from('identity_verifications').select('stripe_session_id').eq('user_id', userId).maybeSingle();
  if (readErr) return errors.server();
  if (!row || row.stripe_session_id !== session.id) return json({ received: true });

  const now = new Date().toISOString();

  if (event.type === 'identity.verification_session.verified') {
    // Fetch the verified date of birth (needs the restricted key's read permission).
    const full = await stripe().identity.verificationSessions.retrieve(session.id, { expand: ['verified_outputs.dob'] });
    const age = ageFromDob(full.verified_outputs?.dob ?? null);
    const adult = age !== null && age >= 18;

    const r1 = await admin.from('identity_verifications').update({
      status: 'verified', age_over_18: adult, last_error_code: null, updated_at: now,
    }).eq('user_id', userId);
    // Under 18 (or DOB unreadable): not allowed on the platform.
    const r2 = adult
      ? await admin.from('profiles').update({ id_verified: true, id_verified_at: now }).eq('id', userId)
      : await admin.from('profiles').update({ id_verified: false, status: 'banned' }).eq('id', userId);
    // A 5xx makes Stripe retry with backoff for up to 3 days; updates are idempotent.
    if (r1.error || r2.error) {
      console.error('identity webhook write failed', { event: event.id, e1: r1.error?.code, e2: r2.error?.code });
      return errors.server();
    }
    // Data minimisation: we only needed the age result; ask Stripe to redact the PII.
    try { await stripe().identity.verificationSessions.redact(session.id); } catch { /* best effort */ }
    return json({ received: true });
  }

  const status = event.type.split('.').pop() as 'requires_input' | 'processing' | 'canceled';
  // Stripe may deliver late or retried events out of order: none of them may undo a verified check.
  const { error } = await admin.from('identity_verifications').update({
    status,
    last_error_code: session.last_error?.code ?? null,
    updated_at: now,
  }).eq('user_id', userId).neq('status', 'verified');
  if (error) return errors.server();
  return json({ received: true });
}
