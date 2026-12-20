'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { REPORT_REASONS } from '@nestmate/shared';
import { Turnstile, TURNSTILE_SITE_KEY } from '@/client/Turnstile';

type Report = { id: string; reporter: string; reported: string; reason: string; details: string | null; status: string; created_at: string };
type Person = { id: string; display_name: string; age: number; area: string; mode: string; status: string; id_verified: boolean };
type Access = { roles: string[]; permissions: string[]; mfa: boolean };
type Staff = { user_id: string; email: string; role: string; granted_at: string; expires_at: string | null; reason: string | null };

const reasonLabel = Object.fromEntries(REPORT_REASONS.map((r) => [r.value, r.label]));

export default function Admin() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_DEMO_MODE === '1') {
    return (
      <main className="wrap" style={{ maxWidth: 520 }}>
        <div className="brand">nestmate admin</div>
        <p className="muted">The staff console needs the live backend. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (and turn off demo mode) to use it.</p>
        <a className="btn primary" href="/app">Open the web app</a>
      </main>
    );
  }
  return <AdminConsole />;
}

function AdminConsole() {
  const supabase = useMemo(() => createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    // sessionStorage: the admin session ends when the tab closes
    { auth: { persistSession: true, storageKey: 'nestmate-admin', storage: typeof window !== 'undefined' ? window.sessionStorage : undefined } },
  ), []);
  const [session, setSession] = useState<Session | null>(null);
  const [aal, setAal] = useState<'aal1' | 'aal2' | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (!session) { setAal(null); return; }
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => setAal((data?.currentLevel as 'aal1' | 'aal2') ?? 'aal1'));
  }, [session, supabase]);

  if (!session) return <SignIn supabase={supabase} />;
  if (aal === null) return <main className="wrap"><p className="muted">Loading…</p></main>;
  if (aal !== 'aal2') return <Mfa supabase={supabase} onDone={() => setAal('aal2')} />;
  return <Console supabase={supabase} session={session} />;
}

type SB = SupabaseClient;

function SignIn({ supabase }: { supabase: SB }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [captcha, setCaptcha] = useState('');
  return (
    <main className="wrap" style={{ maxWidth: 420 }}>
      <div className="brand">nestmate admin</div>
      <p className="muted">Step 1 of 2 — sign in with your staff email. Step 2 is your authenticator app.</p>
      {!sent ? (
        <form onSubmit={async (e) => {
          e.preventDefault(); setErr('');
          const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, captchaToken: captcha || undefined } });
          if (error) setErr('Could not send a code.'); else setSent(true);
        }}>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <div style={{ marginTop: 12 }}><Turnstile onToken={setCaptcha} /></div>
          <button className="btn primary" disabled={!!TURNSTILE_SITE_KEY && !captcha}>Send code</button>
        </form>
      ) : (
        <form onSubmit={async (e) => {
          e.preventDefault(); setErr('');
          const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
          if (error) setErr('That code is wrong or expired.');
        }}>
          <input inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code from email" />
          <button className="btn primary" style={{ marginTop: 12 }}>Continue</button>
        </form>
      )}
      {err && <p className="err">{err}</p>}
    </main>
  );
}

/** TOTP MFA: enroll on first visit, then challenge every sign-in. */
function Mfa({ supabase, onDone }: { supabase: SB; onDone: () => void }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.mfa.listFactors();
      const verified = data?.totp?.find((f) => f.status === 'verified');
      if (verified) { setFactorId(verified.id); return; }
      // Clean up abandoned enrollments, then start a fresh one.
      for (const f of data?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data: en, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Nestmate admin ${new Date().toISOString().slice(0, 10)}` });
      if (error || !en) { setErr('Could not start MFA setup.'); return; }
      setFactorId(en.id); setQr(en.totp.qr_code); setSecret(en.totp.secret);
    })();
  }, [supabase]);

  return (
    <main className="wrap" style={{ maxWidth: 420 }}>
      <div className="brand">nestmate admin</div>
      <h2 style={{ fontFamily: 'Georgia, serif' }}>{qr ? 'Set up two-factor authentication' : 'Enter your authenticator code'}</h2>
      {qr && (
        <>
          <p className="muted">Staff access requires an authenticator app (1Password, Google Authenticator, Authy…). Scan this once:</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="MFA QR code" width={200} height={200} style={{ background: '#fff', borderRadius: 12, padding: 8 }} />
          <p className="muted" style={{ fontSize: 13, wordBreak: 'break-all' }}>Or enter this key: <code>{secret}</code></p>
        </>
      )}
      <form onSubmit={async (e) => {
        e.preventDefault(); setErr('');
        if (!factorId) return;
        const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
        if (error) setErr('That code didn’t work. Check your device clock and try again.');
        else onDone();
      }}>
        <input inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" />
        <button className="btn primary" style={{ marginTop: 12 }} disabled={!factorId}>Verify</button>
      </form>
      {err && <p className="err">{err}</p>}
      <p><button className="btn ghost" style={{ marginTop: 16 }} onClick={() => supabase.auth.signOut()}>Sign out</button></p>
    </main>
  );
}

function Console({ supabase, session }: { supabase: SB; session: Session }) {
  const [view, setView] = useState<'open' | 'actioned' | 'dismissed' | 'staff'>('open');
  const [data, setData] = useState<{ reports: Report[]; people: Person[]; counts: Record<string, number>; access: Access } | null>(null);
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [grant, setGrant] = useState({ email: '', role: 'moderator', days: '90', reason: '' });

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const { data: s } = await supabase.auth.getSession();
    const res = await fetch(path, {
      ...init,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${s.session?.access_token ?? session.access_token}`, ...init.headers },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
    return body;
  }, [session, supabase]);

  const load = useCallback(async () => {
    setErr('');
    try {
      if (view === 'staff') setStaff((await api('/api/admin/roles')).staff);
      else setData(await api(`/api/admin/reports?status=${view}`));
    } catch (e) {
      const m = (e as Error).message;
      setErr(m === 'forbidden' ? 'Your role doesn’t include this.' : m === 'mfa_required' ? 'Please verify with your authenticator again.' : m);
    }
  }, [api, view]);
  useEffect(() => { load(); }, [load]);

  async function act(path: string, body: object) {
    setBusy(true); setErr('');
    try { await api(path, { method: 'POST', body: JSON.stringify(body) }); await load(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  const perms = new Set(data?.access?.permissions ?? []);
  const people = Object.fromEntries((data?.people ?? []).map((p) => [p.id, p]));
  const name = (id: string) => people[id] ? `${people[id].display_name}, ${people[id].age}` : 'Deleted user';

  return (
    <main className="wrap">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="brand">nestmate admin</div>
        <div className="row">
          <span className="muted" style={{ fontSize: 14 }}>{session.user.email} · {(data?.access?.roles ?? []).join(', ')}</span>
          <button className="btn ghost" onClick={() => supabase.auth.signOut({ scope: 'global' })}>Sign out everywhere</button>
        </div>
      </div>
      <div className="row" style={{ margin: '20px 0' }}>
        {(['open', 'actioned', 'dismissed'] as const).map((t) => (
          <button key={t} className={`btn ${view === t ? 'primary' : 'ghost'}`} onClick={() => setView(t)}>{t[0].toUpperCase() + t.slice(1)} reports</button>
        ))}
        {(perms.has('roles.manage') || view === 'staff') && (
          <button className={`btn ${view === 'staff' ? 'primary' : 'ghost'}`} onClick={() => setView('staff')}>Staff & roles</button>
        )}
      </div>
      {err && <p className="err">{err}</p>}

      {view === 'staff' ? (
        <>
          <div className="card" style={{ marginBottom: 20 }}>
            <h3>Grant a role</h3>
            <p className="muted" style={{ marginBottom: 12 }}>The person needs an account first. Grants expire automatically; everything is logged.</p>
            <div className="row">
              <input style={{ flex: 2, minWidth: 200 }} type="email" placeholder="email" value={grant.email} onChange={(e) => setGrant({ ...grant, email: e.target.value })} />
              <select style={{ flex: 1, minWidth: 120 }} value={grant.role} onChange={(e) => setGrant({ ...grant, role: e.target.value })}>
                <option value="moderator">Moderator</option><option value="admin">Admin</option>
              </select>
              <select style={{ flex: 1, minWidth: 120 }} value={grant.days} onChange={(e) => setGrant({ ...grant, days: e.target.value })}>
                <option value="30">30 days</option><option value="90">90 days</option><option value="365">1 year</option><option value="">No expiry</option>
              </select>
            </div>
            <input style={{ marginTop: 10 }} placeholder="Reason (required, kept in the audit log)" value={grant.reason} onChange={(e) => setGrant({ ...grant, reason: e.target.value })} />
            <button className="btn primary" style={{ marginTop: 10 }} disabled={busy || !grant.email || grant.reason.length < 3}
              onClick={() => act('/api/admin/roles', {
                action: 'grant', email: grant.email, role: grant.role, reason: grant.reason,
                expiresAt: grant.days ? new Date(Date.now() + Number(grant.days) * 86_400_000).toISOString() : undefined,
              })}>Grant role</button>
          </div>
          {!staff ? <p className="muted">Loading…</p> : (
            <table>
              <thead><tr><th>Email</th><th>Role</th><th>Granted</th><th>Expires</th><th>Reason</th><th /></tr></thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={`${s.user_id}-${s.role}`}>
                    <td>{s.email}</td><td><span className="pill">{s.role}</span></td>
                    <td>{new Date(s.granted_at).toLocaleDateString()}</td>
                    <td>{s.expires_at ? new Date(s.expires_at).toLocaleDateString() : 'Never'}</td>
                    <td className="muted">{s.reason}</td>
                    <td>{s.role !== 'owner' && s.user_id !== session.user.id && (
                      <button className="btn ghost" disabled={busy} onClick={() => {
                        const reason = window.prompt('Reason for revoking?');
                        if (reason && reason.length >= 3) act('/api/admin/roles', { action: 'revoke', userId: s.user_id, role: s.role, reason });
                      }}>Revoke</button>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      ) : !data ? <p className="muted">Loading…</p> : data.reports.length === 0 ? <p className="muted">No {view} reports.</p> : (
        <table>
          <thead><tr><th>Reported</th><th>Reason</th><th>Reported by</th><th>When</th><th /></tr></thead>
          <tbody>
            {data.reports.map((r) => {
              const p = people[r.reported];
              return (
                <tr key={r.id}>
                  <td>
                    <strong>{name(r.reported)}</strong>
                    {p && <div className="muted">{p.area} · {p.mode === 'has_room' ? 'Has a room' : 'Needs a room'}</div>}
                    {p && <div className="row" style={{ gap: 4, marginTop: 4 }}>
                      <span className={`pill ${p.id_verified ? '' : 'bad'}`}>{p.id_verified ? 'ID verified' : 'No ID check'}</span>
                      <span className={`pill ${p.status !== 'active' ? 'bad' : ''}`}>{p.status}</span>
                      {(data.counts[r.reported] ?? 0) > 1 && <span className="pill bad">{data.counts[r.reported]} reports</span>}
                    </div>}
                  </td>
                  <td>{reasonLabel[r.reason] ?? r.reason}{r.details && <div className="muted">“{r.details}”</div>}</td>
                  <td>{name(r.reporter)}</td>
                  <td>{new Date(r.created_at).toLocaleString()}</td>
                  <td>
                    {r.status === 'open' && (
                      <div className="row" style={{ gap: 6 }}>
                        {perms.has('users.ban') && p?.status !== 'banned' && (
                          <button className="btn danger" disabled={busy} onClick={async () => {
                            await act('/api/admin/actions', { action: 'set_status', userId: r.reported, status: 'banned', note: r.reason });
                            await act('/api/admin/actions', { action: 'resolve_report', reportId: r.id, outcome: 'actioned' });
                          }}>Ban</button>
                        )}
                        {perms.has('users.suspend') && p?.status === 'active' && (
                          <button className="btn ghost" disabled={busy} onClick={async () => {
                            await act('/api/admin/actions', { action: 'set_status', userId: r.reported, status: 'paused', note: r.reason });
                            await act('/api/admin/actions', { action: 'resolve_report', reportId: r.id, outcome: 'actioned' });
                          }}>Suspend</button>
                        )}
                        {perms.has('reports.resolve') && (
                          <button className="btn ghost" disabled={busy}
                            onClick={() => act('/api/admin/actions', { action: 'resolve_report', reportId: r.id, outcome: 'dismissed' })}>Dismiss</button>
                        )}
                      </div>
                    )}
                    {r.status !== 'open' && p?.status === 'banned' && perms.has('users.ban') && (
                      <button className="btn ghost" disabled={busy}
                        onClick={() => act('/api/admin/actions', { action: 'set_status', userId: r.reported, status: 'active', note: 'unban' })}>Unban</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </main>
  );
}
