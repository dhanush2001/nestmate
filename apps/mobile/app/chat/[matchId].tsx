import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { Message, Profile } from '@nestmate/shared';
import { useApp, useBackend } from '../../src/lib/auth';
import { friendlyError } from '../../src/lib/backend';
import { colors, serif } from '../../src/lib/theme';
import { Banner, Button } from '../../src/components/ui';
import { ReportSheet } from '../../src/components/ReportSheet';

/** Words that often show up in rental scams — we show a gentle warning, never block. */
const SCAM_HINTS = /(wire|western union|zelle|venmo|cash ?app|gift ?card|bitcoin|crypto|deposit before|send (the )?money|out of (the )?country|keys? by mail)/i;

export default function Chat() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const backend = useBackend();
  const { profile: me } = useApp();
  const [typing, setTyping] = useState(false);
  const router = useRouter();
  const [other, setOther] = useState<Profile | null>(null);
  const [ended, setEnded] = useState(false);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [needsId, setNeedsId] = useState(false);
  const [report, setReport] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);

  const markRead = useCallback(async () => { await backend.markRead(matchId); }, [backend, matchId]);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    (async () => {
      const m = await backend.getMatch(matchId);
      if (!m) { setLoading(false); return; }
      const [o, history, requireId] = await Promise.all([
        backend.getProfile(m.otherId), backend.messages(matchId), backend.requireIdToMessage(),
      ]);
      if (!alive) return;
      setOther(o);
      setEnded(m.ended);
      // Keep messages that arrived over realtime while the history loaded (they're newer than the snapshot).
      setMsgs((cur) => {
        const seen = new Set(history.map((x) => x.id));
        return [...history, ...cur.filter((x) => !seen.has(x.id))];
      });
      setNeedsId(requireId && !me.id_verified);
      setLoading(false);
      markRead();
    })();

    const off = backend.subscribeMessages(matchId, (m: Message) => {
      setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
      if (m.sender !== me.id) { setTyping(false); markRead(); }
    });
    return () => { alive = false; off(); };
  }, [backend, matchId, me, markRead]);

  async function send() {
    const body = text.trim();
    if (!body || !me) return;
    setSending(true);
    try {
      const m = await backend.sendMessage(matchId, body);
      setText('');
      setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
      if (backend.mode === 'demo') setTimeout(() => setTyping(true), 500);
    } catch (x) {
      Alert.alert('Message not sent', friendlyError(x));
    } finally {
      setSending(false);
    }
  }

  function unmatch() {
    Alert.alert(`Unmatch ${other?.display_name ?? ''}?`, 'You will no longer be able to message each other.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unmatch', style: 'destructive', onPress: async () => {
        await backend.endMatch(matchId);
        router.back();
      } },
    ]);
  }

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}><ActivityIndicator color={colors.green} /></View>;

  const scammy = msgs.some((m) => m.sender !== me?.id && SCAM_HINTS.test(m.body));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={colors.ink} />
        </Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => other && router.push({ pathname: '/profile/[id]', params: { id: other.id } })}>
          <Text style={{ fontFamily: serif, fontSize: 20, color: colors.ink }}>{other?.display_name ?? 'Match'}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{other?.id_verified ? 'ID verified' : 'Phone verified'} · View profile</Text>
        </Pressable>
        <Pressable onPress={() => Alert.alert('Options', undefined, [
          { text: 'Report or block', onPress: () => setReport(true) },
          { text: 'Unmatch', style: 'destructive', onPress: unmatch },
          { text: 'Cancel', style: 'cancel' },
        ])} hitSlop={12} accessibilityRole="button" accessibilityLabel="More options">
          <Ionicons name="ellipsis-horizontal" size={24} color={colors.ink} />
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={listRef}
          data={msgs}
          keyExtractor={(m) => String(m.id)}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          contentContainerStyle={{ padding: 14, gap: 6 }}
          ListHeaderComponent={
            <View>
              <Banner text="Stay safe: video call first, meet at the place in person, and never send a deposit or ID photos before you've seen the room and signed a lease." />
              {scammy && <Banner tone="warn" icon="warning" text="This chat mentions payment methods often used in rental scams. Don't pay anyone you haven't met — report them if something feels off." />}
            </View>
          }
          renderItem={({ item }) => {
            const mine = item.sender === me?.id;
            return (
              <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%' }}>
                <View style={{ backgroundColor: mine ? colors.green : colors.white, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9,
                  borderBottomRightRadius: mine ? 4 : 18, borderBottomLeftRadius: mine ? 18 : 4, borderWidth: mine ? 0 : 1, borderColor: colors.line }}>
                  <Text style={{ color: mine ? colors.white : colors.ink, fontSize: 16, lineHeight: 21 }}>{item.body}</Text>
                </View>
                <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2, alignSelf: mine ? 'flex-end' : 'flex-start' }}>
                  {new Date(item.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                  {mine && item.read_at ? ' · Read' : ''}
                </Text>
              </View>
            );
          }}
          ListFooterComponent={typing ? <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}>{other?.display_name} is typing…</Text> : undefined}
        />

        {ended ? (
          <View style={{ padding: 16 }}><Text style={{ color: colors.muted, textAlign: 'center' }}>This match has ended.</Text></View>
        ) : needsId ? (
          <View style={{ padding: 16, borderTopWidth: 1, borderTopColor: colors.line }}>
            <Text style={{ color: colors.ink, marginBottom: 10, textAlign: 'center' }}>Verify your ID to start messaging. It takes about two minutes.</Text>
            <Button label="Verify my ID" icon="id-card" onPress={() => router.push('/verify')} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: colors.line, alignItems: 'flex-end' }}>
            <TextInput value={text} onChangeText={setText} placeholder="Message" multiline maxLength={2000}
              placeholderTextColor="#A39B8F"
              style={{ flex: 1, backgroundColor: colors.white, borderRadius: 20, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, maxHeight: 120, color: colors.ink }} />
            <Pressable onPress={send} disabled={sending || !text.trim()} accessibilityRole="button" accessibilityLabel="Send"
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? colors.green : colors.line, alignItems: 'center', justifyContent: 'center' }}>
              {sending ? <ActivityIndicator color={colors.white} /> : <Ionicons name="arrow-up" size={22} color={colors.white} />}
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>

      {other && me && (
        <ReportSheet visible={report} targetId={other.id} myId={me.id} name={other.display_name}
          onClose={() => setReport(false)} onDone={() => { setReport(false); router.replace('/matches'); }} />
      )}
    </SafeAreaView>
  );
}
