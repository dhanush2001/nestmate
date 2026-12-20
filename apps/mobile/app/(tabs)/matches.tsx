import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { MatchRow, Profile } from '@nestmate/shared';
import { useApp, useBackend } from '../../src/lib/auth';
import { colors, serif } from '../../src/lib/theme';
import { Screen, Title } from '../../src/components/ui';
import { Photo } from '../../src/components/Photo';
import { TrustBadge } from '../../src/components/TrustBadges';

type Row = MatchRow & { other?: Profile; photo?: string };

function ago(iso: string | null) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export default function Matches() {
  const backend = useBackend();
  const { profile } = useApp();
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const list = (await backend.myMatches()).filter((m: MatchRow) => !m.ended_at);
    const ids = list.map((m) => m.other_id);
    const [people, photos] = await Promise.all([Promise.all(ids.map((i) => backend.getProfile(i))), backend.photos(ids)]);
    const byId = Object.fromEntries(people.filter((p): p is Profile => !!p).map((p) => [p.id, p]));
    setRows(list
      .map((m) => ({ ...m, other: byId[m.other_id], photo: photos[m.other_id]?.find((x) => x.kind === 'profile')?.url }))
      .filter((r) => r.other));
    setLoading(false);
  }, [backend]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Live updates: new matches and new messages (RLS limits events to my own).
  useEffect(() => backend.subscribeInbox(load), [backend, load]);

  return (
    <Screen scroll={false}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <Title sub="People who liked you back. Only matches can message you.">Matches</Title>
      </View>
      {loading ? <ActivityIndicator color={colors.green} /> : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.match_id}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
          ListEmptyComponent={
            <Text style={{ color: colors.muted, marginTop: 20, lineHeight: 21 }}>
              No matches yet. Like people in Discover — when they like you back, they&apos;ll show up here.
            </Text>
          }
          renderItem={({ item }) => {
            const o = item.other!;
            const preview = item.last_body
              ? `${item.last_sender === profile?.id ? 'You: ' : ''}${item.last_body}`
              : 'New match — say hi!';
            return (
              <Pressable onPress={() => router.push({ pathname: '/chat/[matchId]', params: { matchId: item.match_id } })}
                style={({ pressed }) => ({ flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line, opacity: pressed ? 0.7 : 1 })}>
                <Photo url={item.photo} id={o.id} name={o.display_name} style={{ width: 60, height: 60, borderRadius: 30 }} fontSize={22} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ fontFamily: serif, fontSize: 18, color: colors.ink }}>{o.display_name}</Text>
                    {o.id_verified && <TrustBadge p={o} />}
                  </View>
                  <Text numberOfLines={1} style={{ color: item.unread ? colors.ink : colors.muted, fontWeight: item.unread ? '700' : '400', marginTop: 2 }}>{preview}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{ago(item.last_at ?? item.created_at)}</Text>
                  {item.unread > 0 && (
                    <View style={{ backgroundColor: colors.coral, borderRadius: 10, minWidth: 20, paddingHorizontal: 6, paddingVertical: 2 }}>
                      <Text style={{ color: colors.white, fontSize: 12, fontWeight: '700', textAlign: 'center' }}>{item.unread}</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}
