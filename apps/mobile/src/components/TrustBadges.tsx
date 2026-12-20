import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Profile } from '@nestmate/shared';
import { colors } from '../lib/theme';

type Trust = Pick<Profile, 'email_verified' | 'phone_verified' | 'id_verified'>;

/** Compact badge for cards. */
export function TrustBadge({ p, light = false }: { p: Trust; light?: boolean }) {
  const idv = p.id_verified;
  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
      backgroundColor: idv ? colors.green : light ? 'rgba(255,255,255,0.9)' : colors.green2,
      paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999,
    }}>
      <Ionicons name={idv ? 'shield-checkmark' : 'call'} size={13} color={idv ? colors.white : colors.green} />
      <Text style={{ fontSize: 12, fontWeight: '700', color: idv ? colors.white : colors.green }}>
        {idv ? 'ID verified' : 'Phone verified'}
      </Text>
    </View>
  );
}

/** Full checklist for profile pages. */
export function TrustChecklist({ p }: { p: Trust }) {
  const items: [boolean, string, string][] = [
    [p.email_verified, 'Email confirmed', 'mail'],
    [p.phone_verified, 'Phone number confirmed', 'call'],
    [p.id_verified, 'Government ID + live selfie match', 'id-card'],
  ];
  return (
    <View style={{ gap: 8 }}>
      {items.map(([ok, label, icon]) => (
        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={18} color={ok ? colors.green : colors.muted} />
          <Text style={{ flex: 1, color: ok ? colors.ink : colors.muted, fontSize: 15 }}>{label}</Text>
          <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={ok ? colors.green : colors.line} />
        </View>
      ))}
    </View>
  );
}
