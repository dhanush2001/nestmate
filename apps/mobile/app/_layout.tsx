import { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../src/lib/auth';
import { registerForPush, onNotificationTap } from '../src/lib/push';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { colors, serif } from '../src/lib/theme';
import { Button } from '../src/components/ui';

/**
 * Access gate: signed in → has a profile → email & phone confirmed → app.
 * (The database enforces the same rules; this just routes people.)
 */
function Gate() {
  const { backend, session, profile, loading } = useApp();
  const segments = useSegments();
  const router = useRouter();
  const first = segments[0] as string | undefined;

  useEffect(() => {
    if (loading) return;
    let need: string | null = null;
    if (!session) need = 'sign-in';
    else if (!profile) need = 'onboarding';
    else if (!profile.email_verified || !profile.phone_verified) need = 'verify';

    const allowed: Record<string, string[]> = {
      'sign-in': ['sign-in'],
      onboarding: ['onboarding', 'profile-edit'],
      verify: ['verify', 'profile-edit'],
    };
    if (need && !allowed[need].includes(first ?? '')) router.replace(`/${need}`);
    else if (!need && (first === 'sign-in' || first === 'onboarding' || first === undefined)) router.replace('/discover');
  }, [session, profile, loading, first, router]);

  // Push notifications once the person is fully signed in; taps open the chat.
  const ready = !loading && !!profile && profile.email_verified && profile.phone_verified;
  useEffect(() => {
    if (!ready || !backend) return;
    registerForPush(backend);
    return onNotificationTap((url) => router.push(url as never));
  }, [ready, backend, router]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <Text style={{ fontFamily: serif, fontStyle: 'italic', fontSize: 36, color: colors.green }}>nestmate</Text>
        <ActivityIndicator style={{ marginTop: 16 }} color={colors.green} />
      </View>
    );
  }

  if (profile?.status === 'banned') {
    return (
      <View style={{ flex: 1, padding: 28, justifyContent: 'center', backgroundColor: colors.bg }}>
        <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink }}>Your account is suspended</Text>
        <Text style={{ color: colors.muted, marginVertical: 12, lineHeight: 21 }}>
          This account was suspended for breaking our community rules or failing age verification.
          If you think this is a mistake, contact support from the email on your account.
        </Text>
        <Button label="Sign out" kind="ghost" onPress={() => backend?.signOut()} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="profile/[id]" options={{ presentation: 'modal' }} />
      <Stack.Screen name="chat/[matchId]" />
      <Stack.Screen name="profile-edit" />
      <Stack.Screen name="settings" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <AppProvider>
          <StatusBar style="dark" />
          <Gate />
        </AppProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
