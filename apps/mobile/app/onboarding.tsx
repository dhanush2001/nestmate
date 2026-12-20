import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, serif } from '../src/lib/theme';
import { Screen, Title } from '../src/components/ui';

export default function Onboarding() {
  const router = useRouter();
  const choices = [
    { mode: 'has_room', icon: 'key', title: 'I have a room', text: 'List your spare room and find someone great to share with.' },
    { mode: 'needs_room', icon: 'search', title: 'I need a room', text: 'Browse rooms, or team up with other seekers to find a place together.' },
  ] as const;
  return (
    <Screen>
      <Title sub="You can switch this later.">What brings you here?</Title>
      {choices.map((c) => (
        <Pressable key={c.mode} onPress={() => router.push({ pathname: '/profile-edit', params: { mode: c.mode } })}
          accessibilityRole="button"
          style={({ pressed }) => ({
            backgroundColor: colors.card, borderRadius: 20, padding: 22, marginBottom: 14,
            borderWidth: 1, borderColor: colors.line, opacity: pressed ? 0.85 : 1,
          })}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.green2, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={c.icon} size={24} color={colors.green} />
          </View>
          <Text style={{ fontFamily: serif, fontSize: 24, color: colors.ink, marginTop: 14 }}>{c.title}</Text>
          <Text style={{ color: colors.muted, marginTop: 6, fontSize: 15, lineHeight: 21 }}>{c.text}</Text>
        </Pressable>
      ))}
    </Screen>
  );
}
