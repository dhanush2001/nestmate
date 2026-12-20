import { useCallback, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { completeness } from '@nestmate/shared';
import { useApp, useBackend } from '../../src/lib/auth';
import { friendlyError } from '../../src/lib/backend';
import { colors, serif } from '../../src/lib/theme';
import { Banner, Button, Card, Screen, SectionTitle } from '../../src/components/ui';
import { Photo } from '../../src/components/Photo';
import { TrustChecklist } from '../../src/components/TrustBadges';

export default function Me() {
  const backend = useBackend();
  const { profile, refresh: refreshProfile } = useApp();
  const router = useRouter();
  const [photo, setPhoto] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!profile) return;
    refreshProfile();
    backend.photos([profile.id]).then((g) => setPhoto(g[profile.id]?.find((p) => p.kind === 'profile')?.url));
  }, [profile?.id])); // eslint-disable-line react-hooks/exhaustive-deps

  if (!profile) return null;
  const done = completeness(profile);
  const paused = profile.status === 'paused';

  async function togglePause() {
    setBusy(true);
    try { await backend.setPaused(!paused); await refreshProfile(); }
    catch (x) { Alert.alert('Could not update', friendlyError(x)); }
    finally { setBusy(false); }
  }

  return (
    <Screen>
      <View style={{ alignItems: 'center', marginBottom: 18 }}>
        <Photo url={photo} id={profile.id} name={profile.display_name} style={{ width: 120, height: 120, borderRadius: 60 }} fontSize={44} />
        <Text style={{ fontFamily: serif, fontSize: 28, color: colors.ink, marginTop: 10 }}>{profile.display_name}, {profile.age}</Text>
        <Text style={{ color: colors.green, fontWeight: '700' }}>{profile.mode === 'has_room' ? 'Has a room' : 'Looking for a room'} · {profile.area}</Text>
      </View>

      {paused && <Banner tone="warn" icon="pause-circle" text="Your profile is paused. Nobody new can see you until you resume." />}

      <Card>
        <SectionTitle>Profile strength: {done}%</SectionTitle>
        <View style={{ height: 6, backgroundColor: colors.line, borderRadius: 3, marginBottom: 12 }}>
          <View style={{ width: `${done}%`, height: 6, borderRadius: 3, backgroundColor: done >= 80 ? colors.green : colors.gold }} />
        </View>
        <Button label="Edit profile" kind="ghost" icon="create" onPress={() => router.push('/profile-edit')} />
        <View style={{ height: 8 }} />
        <Button label="Preview my profile" kind="ghost" icon="eye" onPress={() => router.push({ pathname: '/profile/[id]', params: { id: profile.id } })} />
      </Card>

      <Card>
        <SectionTitle>Verification</SectionTitle>
        <TrustChecklist p={profile} />
        {!profile.id_verified && (
          <>
            <View style={{ height: 12 }} />
            <Button label="Verify my ID" icon="id-card" onPress={() => router.push('/verify')} />
          </>
        )}
      </Card>

      <Button label={paused ? 'Resume my profile' : 'Pause my profile'} kind="ghost" icon={paused ? 'play' : 'pause'} loading={busy} onPress={togglePause} />
      <View style={{ height: 10 }} />
      <Button label="Account & privacy" kind="ghost" icon="settings" onPress={() => router.push('/settings')} />
    </Screen>
  );
}
