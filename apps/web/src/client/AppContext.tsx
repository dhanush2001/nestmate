'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Profile } from '@nestmate/shared';
import { getBackend, type Backend, type SessionInfo } from './backend';
import { installErrorReporting } from './errors';

interface AppState {
  backend: Backend | null;
  session: SessionInfo | null;
  profile: Profile | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AppState>({ backend: null, session: null, profile: null, loading: true, refresh: async () => {} });

export function AppProvider({ children }: { children: ReactNode }) {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshWith = useCallback(async (b: Backend) => {
    const s = await b.getSession();
    setSession(s);
    setProfile(s ? await b.getMyProfile() : null);
  }, []);

  useEffect(() => {
    installErrorReporting();
    let off = () => {};
    let alive = true;
    getBackend().then(async (b) => {
      if (!alive) return;
      setBackend(b);
      await refreshWith(b);
      setLoading(false);
      off = b.onAuthChange(() => { refreshWith(b); });
    });
    return () => { alive = false; off(); };
  }, [refreshWith]);

  const refresh = useCallback(async () => { if (backend) await refreshWith(backend); }, [backend, refreshWith]);

  return <Ctx.Provider value={{ backend, session, profile, loading, refresh }}>{children}</Ctx.Provider>;
}

export const useApp = () => useContext(Ctx);

/** Non-null backend for use inside the gated app. */
export function useBackend(): Backend {
  const { backend } = useApp();
  if (!backend) throw new Error('Backend not ready');
  return backend;
}
