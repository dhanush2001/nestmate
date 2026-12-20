import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Dimensions, Modal, PanResponder, Pressable, Text, View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { compatibility, type ListingMode, type Profile } from '@nestmate/shared';
import { useApp, useBackend } from '../../src/lib/auth';
import { friendlyError } from '../../src/lib/backend';
import { colors, formatDate, money, serif } from '../../src/lib/theme';
import { Button, Screen } from '../../src/components/ui';
import { Photo } from '../../src/components/Photo';
import { TrustBadge } from '../../src/components/TrustBadges';

const W = Dimensions.get('window').width;
const SWIPE = W * 0.28;

type Candidate = Profile & { photo?: string; score: number };

export default function Discover() {
  const backend = useBackend();
  const { profile } = useApp();
  const router = useRouter();
  const tabs = useMemo<{ mode: ListingMode; label: string }[]>(() => profile?.mode === 'has_room'
    ? [{ mode: 'needs_room', label: 'People looking' }]
    : [{ mode: 'has_room', label: 'Rooms' }, { mode: 'needs_room', label: 'Co-seekers' }], [profile?.mode]);
  const [tab, setTab] = useState<ListingMode>(tabs[0].mode);
  const [idOnly, setIdOnly] = useState(false);
  const [deck, setDeck] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [match, setMatch] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true); setErr('');
    let rows: Profile[];
    try { rows = await backend.getCandidates(tab, idOnly); }
    catch (x) { setErr(friendlyError(x)); setLoading(false); return; }
    const photos = await backend.photos(rows.map((r) => r.id));
    const ranked = rows
      .map((r) => ({ ...r, photo: photos[r.id]?.find((p) => p.kind === 'profile')?.url ?? photos[r.id]?.[0]?.url, score: compatibility(profile, r).score }))
      .sort((a, b) => b.score - a.score);
    setDeck(ranked);
    setLoading(false);
  }, [backend, profile, tab, idOnly]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const top = deck[0];
  const pos = useRef(new Animated.ValueXY()).current;
  const rotate = pos.x.interpolate({ inputRange: [-W, 0, W], outputRange: ['-12deg', '0deg', '12deg'] });
  const likeOpacity = pos.x.interpolate({ inputRange: [0, SWIPE], outputRange: [0, 1], extrapolate: 'clamp' });
  const nopeOpacity = pos.x.interpolate({ inputRange: [-SWIPE, 0], outputRange: [1, 0], extrapolate: 'clamp' });

  const decide = useCallback(async (c: Candidate, liked: boolean) => {
    setDeck((d) => d.filter((x) => x.id !== c.id));
    pos.setValue({ x: 0, y: 0 });
    try {
      if (liked) {
        const m = await backend.like(c.id);
        if (m) setMatch({ id: m, name: c.display_name });
      } else {
        await backend.pass(c.id);
      }
    } catch (x) { setErr(friendlyError(x)); }
  }, [pos, backend]);

  const fly = useCallback((dir: 1 | -1) => {
    if (!top) return;
    Animated.timing(pos, { toValue: { x: dir * W * 1.4, y: 0 }, duration: 220, useNativeDriver: false })
      .start(() => decide(top, dir === 1));
  }, [top, pos, decide]);

  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8,
    onPanResponderMove: (_e, g) => pos.setValue({ x: g.dx, y: g.dy * 0.2 }),
    onPanResponderRelease: (_e, g) => {
      if (g.dx > SWIPE) fly(1);
      else if (g.dx < -SWIPE) fly(-1);
      else Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: false, friction: 6 }).start();
    },
  }), [pos, fly]);

  return (
    <Screen scroll={false}>
      <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontFamily: serif, fontStyle: 'italic', fontSize: 28, color: colors.green }}>nestmate</Text>
          {backend.mode === 'demo' && (
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#8a3420', backgroundColor: colors.coral2, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' }}>DEMO DATA</Text>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          {tabs.map((t) => (
            <Pressable key={t.mode} onPress={() => setTab(t.mode)}
              style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: tab === t.mode ? colors.ink : colors.white, borderWidth: 1, borderColor: colors.line }}>
              <Text style={{ fontWeight: '700', color: tab === t.mode ? colors.white : colors.ink }}>{t.label}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setIdOnly(!idOnly)}
            style={{ flexDirection: 'row', gap: 4, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: idOnly ? colors.green : colors.white, borderWidth: 1, borderColor: idOnly ? colors.green : colors.line }}>
            <Ionicons name="shield-checkmark" size={14} color={idOnly ? colors.white : colors.green} />
            <Text style={{ fontWeight: '700', color: idOnly ? colors.white : colors.ink }}>ID-verified only</Text>
          </Pressable>
        </View>
      </View>

      <View style={{ flex: 1, padding: 16 }}>
        {loading ? (
          <ActivityIndicator style={{ marginTop: 80 }} color={colors.green} />
        ) : err ? (
          <View style={{ padding: 20 }}>
            <Text style={{ color: '#A6381F', marginBottom: 12 }}>{err}</Text>
            <Button label="Try again" onPress={load} />
          </View>
        ) : !top ? (
          <View style={{ alignItems: 'center', marginTop: 60, paddingHorizontal: 24 }}>
            <Ionicons name="home-outline" size={48} color={colors.muted} />
            <Text style={{ fontFamily: serif, fontSize: 24, color: colors.ink, marginTop: 12 }}>You&apos;re all caught up</Text>
            <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 8, lineHeight: 20 }}>
              New people join every day. Widening your age range or turning off “ID-verified only” shows more.
            </Text>
            <View style={{ height: 16 }} />
            <Button label="Refresh" kind="ghost" onPress={load} />
          </View>
        ) : (
          <>
            {deck[1] && (
              <View style={{ position: 'absolute', top: 16, left: 16, right: 16, bottom: 96 }} pointerEvents="none">
                <Card c={deck[1]} style={{ top: 8, left: 0, right: 0, bottom: 0, transform: [{ scale: 0.96 }] }} />
              </View>
            )}
            <Animated.View {...responder.panHandlers}
              style={{ position: 'absolute', top: 16, left: 16, right: 16, bottom: 96, transform: [{ translateX: pos.x }, { translateY: pos.y }, { rotate }] }}>
              <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/profile/[id]', params: { id: top.id, from: 'discover' } })}>
                <Card c={top} style={{ top: 0, left: 0, right: 0, bottom: 0 }} />
                <Animated.Text style={[stamp, { left: 24, borderColor: colors.green, color: colors.green, opacity: likeOpacity }]}>LIKE</Animated.Text>
                <Animated.Text style={[stamp, { right: 24, borderColor: colors.coral, color: colors.coral, opacity: nopeOpacity }]}>PASS</Animated.Text>
              </Pressable>
            </Animated.View>
            <View style={{ position: 'absolute', bottom: 16, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 28 }}>
              <RoundButton icon="close" color={colors.coral} label="Pass" onPress={() => fly(-1)} />
              <RoundButton icon="information" color={colors.ink} label="Details" small
                onPress={() => router.push({ pathname: '/profile/[id]', params: { id: top.id, from: 'discover' } })} />
              <RoundButton icon="heart" color={colors.green} label="Like" onPress={() => fly(1)} />
            </View>
          </>
        )}
      </View>

      <Modal visible={!!match} transparent animationType="fade" onRequestClose={() => setMatch(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(30,42,37,0.85)', justifyContent: 'center', padding: 28 }}>
          <Text style={{ fontFamily: serif, fontSize: 40, color: colors.white, textAlign: 'center' }}>It&apos;s a match!</Text>
          <Text style={{ color: colors.white, textAlign: 'center', marginVertical: 14, fontSize: 16 }}>
            You and {match?.name} both want to talk. Say hi and set up a video call or a visit.
          </Text>
          <Button label="Send a message" kind="coral" onPress={() => { const m = match!; setMatch(null); router.push({ pathname: '/chat/[matchId]', params: { matchId: m.id } }); }} />
          <View style={{ height: 10 }} />
          <Button label="Keep browsing" kind="ghost" textColor={colors.white} style={{ borderColor: 'rgba(255,255,255,0.4)' }} onPress={() => setMatch(null)} />
        </View>
      </Modal>
    </Screen>
  );
}

const stamp = {
  position: 'absolute' as const, top: 28, fontSize: 30, fontWeight: '900' as const,
  borderWidth: 4, borderRadius: 10, paddingHorizontal: 10, letterSpacing: 2,
};

function RoundButton({ icon, color, onPress, label, small }: {
  icon: keyof typeof Ionicons.glyphMap; color: string; onPress: () => void; label: string; small?: boolean;
}) {
  const size = small ? 48 : 64;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center',
        shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4, opacity: pressed ? 0.8 : 1, alignSelf: 'center' })}>
      <Ionicons name={icon} size={small ? 22 : 30} color={color} />
    </Pressable>
  );
}

function Card({ c, style }: { c: Candidate; style?: object }) {
  const room = c.mode === 'has_room';
  return (
    <View style={[{
      position: 'absolute', left: 0, right: 0, bottom: 80, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.card,
      shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 6,
    }, style]}>
      <Photo url={c.photo} id={c.id} name={c.display_name} style={{ flex: 1 }} fontSize={96} />
      <View style={{ position: 'absolute', top: 14, right: 14, backgroundColor: colors.white, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
        <Text style={{ fontWeight: '800', color: c.score >= 75 ? colors.green : c.score >= 50 ? colors.gold : colors.coral }}>{c.score}% match</Text>
      </View>
      <View style={{ padding: 16, backgroundColor: colors.card }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: serif, fontSize: 26, color: colors.ink }}>{c.display_name}, {c.age}</Text>
          <TrustBadge p={c} />
        </View>
        <Text style={{ color: colors.muted, marginTop: 2 }}>
          {[c.occupation, c.organization].filter(Boolean).join(' · ') || c.gender}
        </Text>
        <View style={{ flexDirection: 'row', gap: 14, marginTop: 10, flexWrap: 'wrap' }}>
          <Meta icon="cash" text={room ? `${money(c.rent)}/mo · ${c.room_type ?? ''}` : `Up to ${money(c.budget_max)}/mo`} />
          <Meta icon="location" text={c.area} />
          <Meta icon="calendar" text={room ? `From ${formatDate(c.available_from)}` : `Move-in ${formatDate(c.move_in)}`} />
        </View>
      </View>
    </View>
  );
}

function Meta({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={icon} size={14} color={colors.green} />
      <Text style={{ color: colors.ink, fontSize: 14 }}>{text}</Text>
    </View>
  );
}
