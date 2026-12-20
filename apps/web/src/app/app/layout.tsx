'use client';
import './app.css';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AppProvider, useApp } from '@/client/AppContext';
import { Icon } from '@/client/ui';

/**
 * Access gate (mirrors the database rules): signed in → has a profile →
 * email + phone confirmed → the app. ID verification is prompted separately.
 */
function Gate({ children }: { children: ReactNode }) {
  const { backend, session, profile, loading } = useApp();
  const path = usePathname();
  const router = useRouter();
  const [unread, setUnread] = useState(0);

  let need: string | null = null;
  if (!loading) {
    if (!session) need = '/app/sign-in';
    else if (!profile) need = '/app/onboarding';
    else if (!profile.email_verified || !profile.phone_verified) need = '/app/verify';
  }
  const allowed: Record<string, string[]> = {
    '/app/sign-in': ['/app/sign-in'],
    '/app/onboarding': ['/app/onboarding', '/app/edit'],
    '/app/verify': ['/app/verify', '/app/edit'],
  };
  const redirectTo = loading ? null
    : need && !allowed[need].includes(path) ? need
    : !need && (path === '/app/sign-in' || path === '/app/onboarding') ? '/app' : null;

  useEffect(() => { if (redirectTo) router.replace(redirectTo); }, [redirectTo, router]);

  // Unread badge on the Matches tab.
  useEffect(() => {
    if (!backend || need) return;
    const load = () => backend.myMatches().then((m) => setUnread(m.reduce((n, x) => n + (x.ended_at ? 0 : x.unread), 0))).catch(() => {});
    load();
    return backend.subscribeInbox(load);
  }, [backend, need, path]);

  if (loading || redirectTo) {
    return <div className="nm-scroll" style={{ display: 'grid', placeItems: 'center' }}><span className="nm-logo">nestmate</span></div>;
  }

  if (profile?.status === 'banned') {
    return (
      <div className="nm-scroll">
        <h1 className="nm-h1">Your account is suspended</h1>
        <p className="nm-sub">This account was suspended for breaking our community rules or failing age verification.</p>
        <button className="nm-btn nm-btn-ghost" onClick={() => backend?.signOut()}>Sign out</button>
      </div>
    );
  }

  const inApp = !need && !path.startsWith('/app/chat/') && !path.startsWith('/app/edit') && !path.startsWith('/app/verify');
  const tab = (href: string, label: string, icon: 'cards' | 'chat' | 'user', count = 0) => {
    const on = href === '/app' ? path === '/app' : path.startsWith(href);
    return (
      <Link href={href} className={`nm-tab ${on ? 'on' : ''}`} aria-current={on ? 'page' : undefined}>
        <Icon name={icon} size={22} />{label}{count > 0 && <span className="nm-count">{count}</span>}
      </Link>
    );
  };

  return (
    <>
      {inApp && (
        <div className="nm-topbar">
          <span className="nm-logo">nestmate</span>
          {backend?.mode === 'demo' && <span className="nm-demo-pill" title="Sample data stored only in this browser">Demo data</span>}
        </div>
      )}
      {children}
      {inApp && (
        <nav className="nm-tabs" aria-label="Main">
          {tab('/app', 'Discover', 'cards')}
          {tab('/app/matches', 'Matches', 'chat', unread)}
          {tab('/app/me', 'Me', 'user')}
        </nav>
      )}
    </>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <div className="nm-root">
        <aside className="nm-side">
          <span className="nm-logo">nestmate</span>
          <h1>Find a roommate you can actually trust.</h1>
          <p>A dating-style app for roommates. Have a room or need one, swipe through verified people, and chat only when you both say yes.</p>
          <ul>
            <li><Icon name="shield" /> <span><strong>Verified people.</strong> Email and phone for everyone, plus government ID and live-selfie checks.</span></li>
            <li><Icon name="heart" /> <span><strong>Compatibility you can see.</strong> Sleep, cleanliness, guests, pets, budget and dates, with the reasons shown.</span></li>
            <li><Icon name="lock" /> <span><strong>Private by design.</strong> Likes are private. Messages unlock only after a mutual match.</span></li>
            <li><Icon name="warn" /> <span><strong>Scam protection.</strong> Report and block anywhere, plus warnings for common rental-scam requests.</span></li>
          </ul>
        </aside>
        <main className="nm-phone">
          <Gate>{children}</Gate>
        </main>
      </div>
    </AppProvider>
  );
}
