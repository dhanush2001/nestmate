import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { compatibility, type Profile } from '@nestmate/shared';
import { useApp, useBackend } from '../../src/lib/auth';
import { friendlyError } from '../../src/lib/backend';
import { colors, formatDate, money, serif } from '../../src/lib/theme';
import { Button, Card, InfoRow, Screen, SectionTitle } from '../../src/components/ui';
import { Photo } from '../../src/components/Photo';
import { TrustBadge, TrustChecklist } from '../../src/components/TrustBadges';
import { ReportSheet } from '../../src/components/ReportSheet';

const W = Dimensions.get('window').width;
const yesNo = (b: boolean | null) => (b == null ? '—' : b ? 'Yes' : 'No');

export default function ProfileDetail() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const backend = useBackend();
  const { profile: me } = useApp();
  const router = useRouter();
  const [p, setP] = useState<Profile | null>(null);
  const [photos, setPhotos] = useState<{ url?: string; kind: string; id: string }[]>([]);
  const [matchId, setMatchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [prof, ph, matches] = await Promise.all([backend.getProfile(id), backend.photos([id]), backend.myMatches()]);
    setP(prof);
    setPhotos(ph[id] ?? []);
    setMatchId(matches.find((x) => x.other_id === id && !x.ended_at)?.match_id ?? null);
    setLoading(false);
  }, [backend, id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <Screen><ActivityIndicator style={{ marginTop: 80 }} color={colors.green} /></Screen>;
  if (!p || !me) {
    return (
      <Screen>
        <Text style={{ fontFamily: serif, fontSize: 24, color: colors.ink }}>This profile isn&apos;t available</Text>
        <Text style={{ color: colors.muted, marginVertical: 10 }}>They may have paused or deleted their profile.</Text>
        <Button label="Go back" kind="ghost" onPress={() => router.back()} />
      </Screen>
    );
  }

  const c = compatibility(me, p);
  const room = p.mode === 'has_room';
  const isMe = p.id === me.id;
  const personal = photos.filter((x) => x.kind === 'profile');
  const roomPhotos = photos.filter((x) => x.kind === 'room');

  async function act(liked: boolean) {
    setBusy(true);
    try {
      if (liked) {
        const data = await backend.like(p!.id);
        if (data) {
          Alert.alert("It's a match!", `You and ${p!.display_name} can now message each other.`, [
            { text: 'Message', onPress: () => router.replace({ pathname: '/chat/[matchId]', params: { matchId: data as string } }) },
            { text: 'Later', onPress: () => router.back() },
          ]);
          return;
        }
      } else {
        await backend.pass(p!.id);
      }
      router.back();
    } catch (e) {
      Alert.alert('Something went wrong', friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll={false}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
          {(personal.length ? personal : [{ id: p.id, url: undefined }]).map((ph) => (
            <Photo key={ph.id} url={ph.url} id={p.id} name={p.display_name} style={{ width: W, height: W * 1.1 }} fontSize={110} />
          ))}
        </ScrollView>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close"
          style={{ position: 'absolute', top: 12, left: 12, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 20, padding: 6 }}>
          <Ionicons name="chevron-down" size={24} color={colors.ink} />
        </Pressable>

        <View style={{ padding: 20 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: serif, fontSize: 32, color: colors.ink }}>{p.display_name}, {p.age}</Text>
            <TrustBadge p={p} />
          </View>
          <Text style={{ color: colors.muted, fontSize: 15, marginTop: 4 }}>
            {[p.gender, p.occupation, p.organization].filter(Boolean).join(' · ')}
          </Text>
          <Text style={{ color: colors.green, fontWeight: '700', marginTop: 6 }}>
            {room ? 'Has a room' : 'Looking for a room'} · {p.area}
          </Text>

          {!isMe && (
            <Card style={{ marginTop: 18 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
                <Text style={{ fontFamily: serif, fontSize: 36, color: c.score >= 75 ? colors.green : c.score >= 50 ? colors.gold : colors.coral }}>{c.score}%</Text>
                <Text style={{ color: colors.muted }}>compatible</Text>
              </View>
              {c.dealbreakers.map((t) => <Line key={t} icon="alert-circle" color={colors.coral} text={t} />)}
              {c.good.map((t) => <Line key={t} icon="checkmark-circle" color={colors.green} text={t} />)}
              {c.concerns.map((t) => <Line key={t} icon="remove-circle" color={colors.gold} text={t} />)}
            </Card>
          )}

          <Card>
            <SectionTitle>Verification</SectionTitle>
            <TrustChecklist p={p} />
          </Card>

          {p.bio ? (
            <Card><SectionTitle>About</SectionTitle><Text style={{ color: colors.ink, fontSize: 15, lineHeight: 22 }}>{p.bio}</Text></Card>
          ) : null}

          {room ? (
            <Card>
              <SectionTitle>The room</SectionTitle>
              {roomPhotos.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                  {roomPhotos.map((ph) => (
                    <Photo key={ph.id} url={ph.url} id={ph.id} name="Room" style={{ width: 160, height: 120, borderRadius: 12, marginRight: 8 }} fontSize={20} />
                  ))}
                </ScrollView>
              )}
              <InfoRow label="Rent" value={`${money(p.rent)}/month`} />
              <InfoRow label="Deposit" value={money(p.deposit)} />
              <InfoRow label="Room type" value={p.room_type ?? '—'} />
              <InfoRow label="Private bathroom" value={yesNo(p.private_bath)} />
              <InfoRow label="Furnished" value={yesNo(p.furnished)} />
              <InfoRow label="Utilities" value={p.utilities ?? '—'} />
              <InfoRow label="Available" value={formatDate(p.available_from)} />
              <InfoRow label="Minimum lease" value={p.min_lease_months ? `${p.min_lease_months} months` : '—'} />
              <InfoRow label="Current roommates" value={p.current_roommates ?? '—'} />
              {p.amenities.length > 0 && <Text style={{ color: colors.ink, marginTop: 10 }}>{p.amenities.join(' · ')}</Text>}
            </Card>
          ) : (
            <Card>
              <SectionTitle>Looking for</SectionTitle>
              <InfoRow label="Budget" value={`${p.budget_min ? `${money(p.budget_min)}–` : 'Up to '}${money(p.budget_max)}/month`} />
              <InfoRow label="Move-in" value={formatDate(p.move_in)} />
              <InfoRow label="Length" value={p.lease_months ? `${p.lease_months} months` : '—'} />
            </Card>
          )}

          <Card>
            <SectionTitle>Lifestyle</SectionTitle>
            <InfoRow label="Sleep" value={p.sleep ?? '—'} />
            <InfoRow label="Cleanliness" value={p.cleanliness ? `${p.cleanliness} / 5` : '—'} />
            <InfoRow label="Noise" value={p.noise ?? '—'} />
            <InfoRow label="Guests" value={p.guests ?? '—'} />
            <InfoRow label="Smoking" value={p.smoking ?? '—'} />
            <InfoRow label="Drinking" value={p.drinking ?? '—'} />
            <InfoRow label="Pets" value={p.pets ?? '—'} />
            <InfoRow label="Home during the day" value={p.wfh ?? '—'} />
            <InfoRow label="Cooking" value={p.cooking ?? '—'} />
            <InfoRow label="Diet" value={p.diet ?? '—'} />
            {p.interests.length > 0 && <Text style={{ color: colors.ink, marginTop: 10 }}>Into: {p.interests.join(', ')}</Text>}
          </Card>

          <Card>
            <SectionTitle>Wants a roommate who is</SectionTitle>
            <InfoRow label="Gender" value={p.pref_gender} />
            <InfoRow label="Age" value={`${p.pref_age_min}–${p.pref_age_max}`} />
            <InfoRow label="Dealbreakers" value={p.dealbreakers.length ? p.dealbreakers.join(', ') : 'None listed'} />
          </Card>

          {!isMe && (
            <Pressable onPress={() => setReport(true)} style={{ alignSelf: 'center', padding: 12 }}>
              <Text style={{ color: '#A6381F', fontWeight: '600' }}>Report or block {p.display_name}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>

      {!isMe && (
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, paddingBottom: 28, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', gap: 10 }}>
          {matchId ? (
            <Button style={{ flex: 1 }} label="Message" icon="chatbubble" onPress={() => router.push({ pathname: '/chat/[matchId]', params: { matchId } })} />
          ) : from === 'discover' ? (
            <>
              <Button style={{ flex: 1 }} label="Pass" kind="ghost" icon="close" disabled={busy} onPress={() => act(false)} />
              <Button style={{ flex: 1 }} label="Like" icon="heart" loading={busy} onPress={() => act(true)} />
            </>
          ) : null}
        </View>
      )}

      <ReportSheet visible={report} targetId={p.id} myId={me.id} name={p.display_name}
        onClose={() => setReport(false)} onDone={() => { setReport(false); router.replace('/discover'); }} />
    </Screen>
  );
}

function Line({ icon, color, text }: { icon: keyof typeof Ionicons.glyphMap; color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 3 }}>
      <Ionicons name={icon} size={16} color={color} />
      <Text style={{ color: colors.ink, fontSize: 14 }}>{text}</Text>
    </View>
  );
}
