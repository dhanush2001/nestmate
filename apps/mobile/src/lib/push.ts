import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import type { Backend } from './backend';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
    }),
  });
}

/**
 * Ask for permission (once) and register this device's Expo push token with
 * the backend. Silently does nothing in demo mode, on simulators and on web.
 */
export async function registerForPush(backend: Backend): Promise<void> {
  if (Platform.OS === 'web' || backend.mode === 'demo' || !Device.isDevice) return;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Matches and messages', importance: Notifications.AndroidImportance.HIGH,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
    const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    await backend.registerPushToken(data, Platform.OS === 'ios' ? 'ios' : 'android');
  } catch {
    // Push is best-effort; the app works without it.
  }
}

/** Open the right screen when a notification is tapped. */
export function onNotificationTap(go: (url: string) => void): () => void {
  if (Platform.OS === 'web') return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const url = (r.notification.request.content.data as { url?: string } | undefined)?.url;
    if (typeof url === 'string' && /^\/(chat|profile)\/[\w-]+$/.test(url)) go(url);
  });
  return () => sub.remove();
}
