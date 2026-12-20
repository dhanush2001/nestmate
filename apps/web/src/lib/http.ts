import 'server-only';

export function json(data: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });
}

export const errors = {
  unauthorized: () => json({ error: 'unauthorized' }, 401),
  forbidden: () => json({ error: 'forbidden' }, 403),
  badRequest: (msg = 'bad request') => json({ error: msg }, 400),
  conflict: (msg: string) => json({ error: msg }, 409),
  tooMany: (retryAfter: number) => json({ error: 'too many requests' }, 429, { 'retry-after': String(retryAfter) }),
  server: () => json({ error: 'internal error' }, 500),
};

/**
 * Best-effort fixed-window limiter, per server instance.
 * Serverless instances don't share memory, so this is a first line of defence;
 * put Vercel WAF rate-limit rules (or Upstash Redis) in front for hard limits.
 * The database enforces its own limits on likes, messages and reports.
 */
const buckets = new Map<string, { count: number; reset: number }>();
export function rateLimit(key: string, limit: number, windowMs: number): number | null {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    }
    return null;
  }
  b.count += 1;
  return b.count > limit ? Math.ceil((b.reset - now) / 1000) : null;
}

export function clientIp(req: Request): string {
  return req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
}
