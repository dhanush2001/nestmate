import { requireStaff } from '@/lib/supabase';
import { errors, json } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/reports?status=open
 * Requires an MFA session with reports.read. Queries run AS the caller, so
 * database row-level security applies as well.
 */
export async function GET(req: Request) {
  const gate = await requireStaff(req, 'reports.read');
  if (!gate.ok) return json({ error: gate.error }, gate.status);
  const { db } = gate.auth;

  const status = new URL(req.url).searchParams.get('status') ?? 'open';
  if (!['open', 'actioned', 'dismissed'].includes(status)) return errors.badRequest();

  const { data: reports, error } = await db
    .from('reports')
    .select('id, reporter, reported, reason, details, status, created_at')
    .eq('status', status)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) return errors.server();

  const ids = [...new Set((reports ?? []).flatMap((r) => [r.reporter, r.reported]))];
  const { data: people } = ids.length
    ? await db.from('profiles')
        .select('id, display_name, age, area, mode, status, email_verified, phone_verified, id_verified, bio, created_at')
        .in('id', ids)
    : { data: [] };

  const counts: Record<string, number> = {};
  for (const r of reports ?? []) counts[r.reported] = (counts[r.reported] ?? 0) + 1;

  const { data: access } = await db.rpc('iam_my_access').single();
  return json({ reports, people, counts, access });
}
