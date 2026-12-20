import { authenticate, supabaseAdmin } from '@/lib/supabase';
import { clientIp, errors, json, rateLimit } from '@/lib/http';
import { stripe } from '@/lib/stripe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * DELETE /api/account — permanently deletes the caller's account:
 * photos in storage, Stripe Identity data (redacted), then the auth user,
 * which cascades to profile, likes, matches, messages and reports filed.
 */
export async function DELETE(req: Request) {
  const wait = rateLimit(`del:${clientIp(req)}`, 5, 60 * 60_000);
  if (wait) return errors.tooMany(wait);

  const auth = await authenticate(req);
  if (!auth) return errors.unauthorized();
  const body = await req.json().catch(() => null) as { confirm?: string } | null;
  if (body?.confirm !== 'DELETE') return errors.badRequest('Send {"confirm":"DELETE"} to confirm.');

  const uid = auth.user.id;
  const admin = supabaseAdmin();

  // 1. Storage objects under <uid>/
  for (;;) {
    const { data: files, error } = await admin.storage.from('photos').list(uid, { limit: 100 });
    if (error) return errors.server();
    if (!files?.length) break;
    const { error: rmErr } = await admin.storage.from('photos').remove(files.map((f) => `${uid}/${f.name}`));
    if (rmErr) return errors.server();
    if (files.length < 100) break;
  }

  // 2. Stripe Identity data
  const { data: idv } = await admin.from('identity_verifications').select('stripe_session_id').eq('user_id', uid).maybeSingle();
  if (idv?.stripe_session_id) {
    try { await stripe().identity.verificationSessions.redact(idv.stripe_session_id); } catch { /* already redacted */ }
  }

  // 3. Auth user (cascades through the schema)
  const { error } = await admin.auth.admin.deleteUser(uid);
  if (error) return errors.server();
  return json({ deleted: true });
}
