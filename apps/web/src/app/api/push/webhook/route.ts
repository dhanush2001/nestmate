import { timingSafeEqual } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase';
import { errors, json } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/push/webhook — called by Supabase Database Webhooks on INSERT into
 * public.matches and public.messages (see README). Authenticated with a shared
 * secret header. Sends Expo push notifications that never include message text.
 */
type Payload =
  | { type: 'INSERT'; table: 'matches'; record: { id: string; user_a: string; user_b: string } }
  | { type: 'INSERT'; table: 'messages'; record: { id: number; match_id: string; sender: string } };

function secretOk(req: Request) {
  const expected = process.env.PUSH_WEBHOOK_SECRET ?? '';
  const got = req.headers.get('x-webhook-secret') ?? '';
  if (expected.length < 24 || got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

export async function POST(req: Request) {
  if (!secretOk(req)) return errors.unauthorized();
  const p = (await req.json().catch(() => null)) as Payload | null;
  if (!p || p.type !== 'INSERT') return json({ ignored: true });
  const db = supabaseAdmin();

  // Who gets notified, and with what text.
  const notes: { userId: string; title: string; body: string; data: Record<string, string> }[] = [];
  if (p.table === 'matches') {
    const { data: people } = await db.from('profiles').select('id, display_name').in('id', [p.record.user_a, p.record.user_b]);
    const name = (id: string) => people?.find((x) => x.id === id)?.display_name ?? 'Someone';
    notes.push(
      { userId: p.record.user_a, title: 'New match!', body: `You and ${name(p.record.user_b)} like each other. Say hi!`, data: { url: `/chat/${p.record.id}` } },
      { userId: p.record.user_b, title: 'New match!', body: `You and ${name(p.record.user_a)} like each other. Say hi!`, data: { url: `/chat/${p.record.id}` } },
    );
  } else if (p.table === 'messages') {
    const { data: m } = await db.from('matches').select('user_a, user_b, ended_at').eq('id', p.record.match_id).maybeSingle();
    if (!m || m.ended_at) return json({ ok: true });
    const recipient = m.user_a === p.record.sender ? m.user_b : m.user_a;
    const { data: sender } = await db.from('profiles').select('display_name').eq('id', p.record.sender).maybeSingle();
    notes.push({ userId: recipient, title: sender?.display_name ?? 'New message', body: 'Sent you a message', data: { url: `/chat/${p.record.match_id}` } });
  } else {
    return json({ ignored: true });
  }

  // Respect preferences and only notify active accounts.
  const ids = [...new Set(notes.map((n) => n.userId))];
  const { data: prefs } = await db.from('profiles').select('id, notify_messages, status').in('id', ids);
  const allowed = new Set((prefs ?? []).filter((x) => x.notify_messages && x.status === 'active').map((x) => x.id));
  const { data: tokens } = await db.from('push_tokens').select('token, user_id').in('user_id', [...allowed]);
  const messages = (tokens ?? []).flatMap((t) => notes
    .filter((n) => n.userId === t.user_id)
    .map((n) => ({ to: t.token, title: n.title, body: n.body, data: n.data, sound: 'default', priority: 'high' })));
  if (!messages.length) return json({ ok: true, sent: 0 });

  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'content-type': 'application/json', accept: 'application/json',
        ...(process.env.EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(batch),
    });
    if (!res.ok) {
      // Nothing sent yet: fail so Supabase retries. After an earlier batch went out, a retry would
      // send it twice, so stop here and report what was sent.
      if (i === 0) return errors.server();
      console.error('push batch failed after a partial send', { status: res.status, sent });
      break;
    }
    const out = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
    // Remove tokens for uninstalled apps.
    const dead = (out.data ?? []).map((r, j) => (r.details?.error === 'DeviceNotRegistered' ? batch[j].to : null)).filter(Boolean) as string[];
    if (dead.length) await db.from('push_tokens').delete().in('token', dead);
    sent += (out.data ?? []).filter((r) => r.status === 'ok').length;
  }
  return json({ ok: true, sent });
}
