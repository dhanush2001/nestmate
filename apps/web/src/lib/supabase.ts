import 'server-only';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { env } from './env';

let admin: SupabaseClient | null = null;

/** Service-role client: bypasses RLS. Only for webhook + account deletion. */
export function supabaseAdmin(): SupabaseClient {
  if (!admin) {
    const e = env();
    admin = createClient(e.NEXT_PUBLIC_SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}

/** Client that acts AS the calling user, so database RLS still applies. */
export function supabaseAsUser(accessToken: string): SupabaseClient {
  const e = env();
  return createClient(e.NEXT_PUBLIC_SUPABASE_URL, e.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

export interface AuthedRequest {
  user: User;
  token: string;
  /** Authenticator assurance level: 'aal2' means the session passed MFA. */
  aal: 'aal1' | 'aal2';
  db: SupabaseClient;
}

function jwtClaims(token: string): Record<string, unknown> {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  } catch {
    return {};
  }
}

/**
 * Validates the Supabase JWT with the auth server (signature, expiry, and that
 * the session hasn't been revoked), then reads its claims.
 */
export async function authenticate(req: Request): Promise<AuthedRequest | null> {
  const header = req.headers.get('authorization') ?? '';
  const m = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(header);
  if (!m) return null;
  const token = m[1];
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) return null;
  const claims = jwtClaims(token);
  if (claims.sub !== data.user.id) return null;
  return { user: data.user, token, aal: claims.aal === 'aal2' ? 'aal2' : 'aal1', db: supabaseAsUser(token) };
}

/**
 * Staff gate for admin routes: signed in, MFA-verified session, and holding
 * the named permission. The database re-checks every action independently.
 */
export async function requireStaff(req: Request, permission: string):
  Promise<{ ok: true; auth: AuthedRequest } | { ok: false; status: 401 | 403; error: string }> {
  const auth = await authenticate(req);
  if (!auth) return { ok: false, status: 401, error: 'unauthorized' };
  if (auth.aal !== 'aal2') return { ok: false, status: 403, error: 'mfa_required' };
  const { data, error } = await auth.db.rpc('has_permission', { perm: permission });
  if (error || data !== true) return { ok: false, status: 403, error: 'forbidden' };
  return { ok: true, auth };
}
