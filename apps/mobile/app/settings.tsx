import { useCallback, useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { DemoBackend } from '@nestmate/shared/client';
import { useApp, useBackend } from '../src/lib/auth';
import { friendlyError } from '../src/lib/backend';
import { colors } from '../src/lib/theme';
import { Button, Card, Field, InfoRow, Screen, SectionTitle, Title } from '../src/components/ui';

export default function Settings() {
  const backend = useBackend();
  const { session, profile, refresh } = useApp();
  const router = useRouter();
  const [blocks, setBlocks] = useState<{ blocked: string; created_at: string }[]>([]);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBlocks(await backend.blocks());
  }, [backend]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function unblock(id: string) {
    try { await backend.unblock(id); } catch (x) { Alert.alert('Could not unblock', friendlyError(x)); }
    load();
  }

  async function signOutEverywhere() {
    // Revokes every refresh token for this account (all phones, tablets, browsers).
    try { await backend.signOut(true); } catch (x) { Alert.alert('Could not sign out', friendlyError(x)); }
  }

  async function deleteAccount() {
    setBusy(true);
    try {
      await backend.deleteAccount();
    } catch (e) {
      Alert.alert('Could not delete account', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ marginBottom: 8 }} accessibilityLabel="Back">
        <Ionicons name="chevron-back" size={26} color={colors.ink} />
      </Pressable>
      <Title>Account & privacy</Title>

      <Card>
        <SectionTitle>Sign-in</SectionTitle>
        <InfoRow label="Email" value={session?.email ?? '—'} />
        <InfoRow label="Phone" value={session?.phone ? `•••• ${session.phone.slice(-4)}` : 'Not added'} />
        <View style={{ height: 12 }} />
        <Button label="Sign out" kind="ghost" onPress={() => backend.signOut(false)} />
        <View style={{ height: 8 }} />
        <Button label="Sign out of all devices" kind="ghost" icon="phone-portrait" onPress={signOutEverywhere} />
      </Card>

      <Card>
        <SectionTitle>Notifications</SectionTitle>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: colors.ink, flex: 1 }}>New matches and messages</Text>
          <Switch value={profile?.notify_messages !== false} trackColor={{ true: colors.green }}
            onValueChange={async (v) => { try { await backend.setNotifyMessages(v); await refresh(); } catch (x) { Alert.alert('Could not update', friendlyError(x)); } }} />
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>Notifications never show message text.</Text>
      </Card>

      <Card>
        <SectionTitle>Blocked ({blocks.length})</SectionTitle>
        {blocks.length === 0 ? <Text style={{ color: colors.muted }}>You haven&apos;t blocked anyone.</Text> : blocks.map((b) => (
          <View key={b.blocked} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 }}>
            <Text style={{ color: colors.ink }}>Blocked on {new Date(b.created_at).toLocaleDateString()}</Text>
            <Pressable onPress={() => unblock(b.blocked)}><Text style={{ color: colors.green, fontWeight: '700' }}>Unblock</Text></Pressable>
          </View>
        ))}
      </Card>

      <Card>
        <SectionTitle>Your data</SectionTitle>
        <Text style={{ color: colors.muted, lineHeight: 20 }}>
          Your phone and email are never shown to other members. ID scans are processed by Stripe and redacted after the check —
          we only keep whether you passed and that you&apos;re 18+. Photos are private and served through short-lived links.
        </Text>
      </Card>

      {backend.mode === 'demo' && (
        <Card>
          <SectionTitle>Demo</SectionTitle>
          <Text style={{ color: colors.muted, marginBottom: 10 }}>Start over with a fresh demo: new sign-up, sample people and empty chats.</Text>
          <Button label="Reset demo" kind="ghost" onPress={() => { (backend as DemoBackend).reset(); }} />
        </Card>
      )}

      <Card style={{ borderColor: colors.coral }}>
        <SectionTitle>Delete account</SectionTitle>
        <Text style={{ color: colors.muted, marginBottom: 10, lineHeight: 20 }}>
          Permanently deletes your profile, photos, matches and messages. This can&apos;t be undone.
        </Text>
        <Field label='Type DELETE to confirm' value={confirm} onChangeText={setConfirm} autoCapitalize="characters" />
        <Button label="Delete my account" kind="danger" loading={busy} disabled={confirm !== 'DELETE'} onPress={deleteAccount} />
      </Card>
    </Screen>
  );
}
