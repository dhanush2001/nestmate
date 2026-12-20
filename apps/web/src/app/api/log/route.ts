import { z } from 'zod';
import { clientIp, errors, json, rateLimit } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Body = z.object({
  platform: z.enum(['web', 'ios', 'android']),
  message: z.string().max(1000),
  stack: z.string().max(4000).optional(),
  path: z.string().max(300).optional(),
  release: z.string().max(40).optional(),
});

/**
 * POST /api/log — crash/error reports from the web and mobile apps.
 * Written as structured JSON to the server logs (Vercel → Logs, or a log drain
 * to Datadog/Axiom/etc.). Unauthenticated so it works before sign-in, so it is
 * size-capped, rate-limited, and never stores request bodies beyond these fields.
 */
export async function POST(req: Request) {
  const wait = rateLimit(`log:${clientIp(req)}`, 30, 60_000);
  if (wait) return errors.tooMany(wait);
  const text = await req.text();
  if (text.length > 8_000) return errors.badRequest('too large');
  let raw: unknown = null;
  try { raw = JSON.parse(text); } catch { /* invalid JSON */ }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return errors.badRequest();
  // Strip anything that looks like a token or email before logging.
  const scrub = (s?: string) => s?.replace(/eyJ[A-Za-z0-9._-]{20,}/g, '[jwt]').replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]');
  console.error(JSON.stringify({
    kind: 'client_error', ...parsed.data,
    message: scrub(parsed.data.message), stack: scrub(parsed.data.stack), at: new Date().toISOString(),
  }));
  return json({ ok: true });
}
