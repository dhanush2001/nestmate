import { z } from 'zod';
import { requireStaff } from '@/lib/supabase';
import { errors, json } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/admin/roles — staff list (roles.manage + MFA). */
export async function GET(req: Request) {
  const gate = await requireStaff(req, 'roles.manage');
  if (!gate.ok) return json({ error: gate.error }, gate.status);
  const { data, error } = await gate.auth.db.rpc('iam_list_staff');
  if (error) return errors.server();
  return json({ staff: data });
}

const Body = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('grant'),
    email: z.email(),
    role: z.enum(['moderator', 'admin']),
    expiresAt: z.iso.datetime().optional(),
    reason: z.string().min(3).max(500),
  }),
  z.object({
    action: z.literal('revoke'),
    userId: z.uuid(),
    role: z.enum(['moderator', 'admin']),
    reason: z.string().min(3).max(500),
  }),
]);

/** POST /api/admin/roles — grant or revoke a staff role. Owner can't be granted here. */
export async function POST(req: Request) {
  const gate = await requireStaff(req, 'roles.manage');
  if (!gate.ok) return json({ error: gate.error }, gate.status);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errors.badRequest('Invalid input');
  const b = parsed.data;
  const { db } = gate.auth;

  if (b.action === 'grant') {
    const { data: uid, error: findErr } = await db.rpc('iam_find_user', { p_email: b.email });
    if (findErr) return errors.server();
    if (!uid) return errors.badRequest('No account with that email. They need to sign up first.');
    const { error } = await db.rpc('iam_grant_role', {
      target: uid, role_name: b.role, expires: b.expiresAt ?? null, why: b.reason,
    });
    if (error) return json({ error: error.message }, error.code === '42501' ? 403 : 400);
    return json({ ok: true });
  }

  const { error } = await db.rpc('iam_revoke_role', { target: b.userId, role_name: b.role, why: b.reason });
  if (error) return json({ error: error.message }, error.code === '42501' ? 403 : 400);
  return json({ ok: true });
}
