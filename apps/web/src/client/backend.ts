// The web app uses the shared data layer from @nestmate/shared/client —
// the exact same code as the mobile app.
export type { Backend, SessionInfo, PhotoItem, MatchInfo } from '@nestmate/shared/client';
export { friendlyError } from '@nestmate/shared/client';
import type { Backend } from '@nestmate/shared/client';

let instance: Promise<Backend> | null = null;

/** Demo mode when NEXT_PUBLIC_DEMO_MODE=1 or no Supabase URL is configured. */
export function isDemo() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === '1' || !process.env.NEXT_PUBLIC_SUPABASE_URL;
}

export function getBackend(): Promise<Backend> {
  instance ??= (async () => {
    if (isDemo()) {
      const { DemoBackend } = await import('@nestmate/shared/client');
      const storage = {
        getItem: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
        setItem: (k: string, v: string) => localStorage.setItem(k, v),
        removeItem: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
      };
      return DemoBackend.create(storage);
    }
    const [{ LiveBackend }, { createClient }] = await Promise.all([
      import('@nestmate/shared/client'), import('@supabase/supabase-js'),
    ]);
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'nestmate-web' },
    });
    return new LiveBackend(sb, ''); // API is same-origin on web
  })();
  return instance;
}
