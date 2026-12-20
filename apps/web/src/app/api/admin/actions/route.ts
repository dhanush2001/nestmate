import { z } from 'zod';
import { authenticate } from '@/lib/supabase';
import { errors, json } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('set_status'), userId: z.uuid(), status: z.enum(['active', 'paused', 'banned']), note: z.string().max(500).optional() }),
  z.object({ action: z.literal('resolve_report'), reportId: z.uuid(), outcome: z.enum(['actioned', 'dismissed']) }),
]);

/**
 * POST /api/admin/actions — moderation. Requires an MFA session; the exact
 * permission (users.suspend / users.ban / reports.resolve) and rank rules are
 * enforced inside the database functions, which also write the audit log.
 */
export async function POST(req: Request) {
  const auth = await authenticate(req);
  if (!auth) return errors.unauthorized();
  if (auth.aal !== 'aal2') return json({ error: 'mfa_required' }, 403);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errors.badRequest();
  const b = parsed.data;

  const { error } = b.action === 'set_status'
    ? await auth.db.rpc('admin_set_status', { target: b.userId, new_status: b.status, note: b.note ?? null })
    : await auth.db.rpc('admin_resolve_report', { report_id: b.reportId, outcome: b.outcome });

  if (error) return error.code === '42501' ? json({ error: error.message }, 403) : errors.badRequest(error.message);
  return json({ ok: true });
}
