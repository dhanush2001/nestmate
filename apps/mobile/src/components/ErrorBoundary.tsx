import { Component, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import { colors, serif } from '../lib/theme';
import { Button } from './ui';

const API = process.env.EXPO_PUBLIC_API_URL;

/** Best-effort crash report to the API's /api/log endpoint (no personal data). */
export function reportError(error: unknown, path?: string) {
  if (!API) return;
  const e = error as { message?: string; stack?: string };
  fetch(`${API}/api/log`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
      message: String(e?.message ?? error).slice(0, 1000),
      stack: e?.stack?.slice(0, 4000),
      path,
      release: '1.0.0',
    }),
  }).catch(() => {});
}

// Also catch errors thrown outside React rendering (event handlers, promises).
const EU = (globalThis as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } }).ErrorUtils;
if (EU) {
  const prev = EU.getGlobalHandler();
  EU.setGlobalHandler((e, fatal) => { reportError(e, fatal ? 'fatal' : 'global'); prev(e, fatal); });
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { reportError(error, 'render'); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 28, backgroundColor: colors.bg }}>
        <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>Something went wrong</Text>
        <Text style={{ color: colors.muted, marginVertical: 12, lineHeight: 21 }}>We’ve been notified. Please try again.</Text>
        <Button label="Try again" onPress={() => this.setState({ failed: false })} />
      </View>
    );
  }
}
