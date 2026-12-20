// The mobile app uses the shared data layer from @nestmate/shared/client —
// the exact same code as the web app, against the same database in live mode.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Backend } from '@nestmate/shared/client';

export type { Backend, SessionInfo, PhotoItem, MatchInfo } from '@nestmate/shared/client';
export { friendlyError } from '@nestmate/shared/client';

export function isDemo() {
  return process.env.EXPO_PUBLIC_DEMO_MODE === '1' || !process.env.EXPO_PUBLIC_SUPABASE_URL;
}

let instance: Promise<Backend> | null = null;

export function getBackend(): Promise<Backend> {
  instance ??= (async () => {
    if (isDemo()) {
      const { DemoBackend } = await import('@nestmate/shared/client');
      return DemoBackend.create(AsyncStorage);
    }
    const [{ LiveBackend }, { supabase }] = await Promise.all([
      import('@nestmate/shared/client'), import('./supabase'),
    ]);
    return new LiveBackend(supabase, process.env.EXPO_PUBLIC_API_URL ?? '');
  })();
  return instance;
}
