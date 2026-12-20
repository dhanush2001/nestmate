import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';

export const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '';

/**
 * Cloudflare Turnstile bot check, rendered in a small WebView. The page is
 * served "from" EXPO_PUBLIC_API_URL so that hostname must be allowed for the
 * site key in the Cloudflare dashboard. Renders nothing when no key is set.
 */
export function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  if (!TURNSTILE_SITE_KEY || Platform.OS === 'web') return null;
  const key = TURNSTILE_SITE_KEY.replace(/[^A-Za-z0-9_-]/g, '');
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script></head>
<body style="margin:0;display:flex;justify-content:center;background:transparent">
<div class="cf-turnstile" data-sitekey="${key}" data-callback="ok" data-expired-callback="exp" data-error-callback="exp"></div>
<script>function ok(t){window.ReactNativeWebView.postMessage(t)}function exp(){window.ReactNativeWebView.postMessage('')}</script>
</body></html>`;
  return (
    <View style={{ height: 72, marginBottom: 12 }}>
      <WebView
        originWhitelist={['https://*']}
        source={{ html, baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'https://localhost' }}
        onMessage={(e) => onToken(e.nativeEvent.data)}
        style={{ backgroundColor: 'transparent' }}
        scrollEnabled={false}
        javaScriptEnabled
      />
    </View>
  );
}
