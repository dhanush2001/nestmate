import type { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, serif } from '../lib/theme';

export function Screen({ children, scroll = true, style }: { children: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.pad, style]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      ) : (
        <View style={[{ flex: 1 }, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <View style={{ marginBottom: 18 }}>
      <Text style={styles.title}>{children}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

export function Button({
  label, onPress, kind = 'primary', loading, disabled, icon, style, textColor,
}: {
  label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'coral';
  loading?: boolean; disabled?: boolean; icon?: keyof typeof Ionicons.glyphMap; style?: StyleProp<ViewStyle>; textColor?: string;
}) {
  const bg = kind === 'primary' ? colors.green : kind === 'danger' ? '#A6381F' : kind === 'coral' ? colors.coral : 'transparent';
  const fg = textColor ?? (kind === 'ghost' ? colors.ink : colors.white);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        kind === 'ghost' && { borderWidth: 1, borderColor: colors.line }, style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
          <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor="#A39B8F"
        accessibilityLabel={label}
        {...props}
        style={[styles.input, props.multiline && { minHeight: 96, textAlignVertical: 'top' }, error && { borderColor: colors.coral }]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Chips<T extends string>({
  label, options, value, onChange, multi = false, max,
}: {
  label?: string; options: readonly T[]; value: T | T[] | null | undefined;
  onChange: (v: any) => void; multi?: boolean; max?: number;
}) {
  const selected = (o: T) => (multi ? ((value as T[]) ?? []).includes(o) : value === o);
  return (
    <View style={{ marginBottom: 14 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.chips}>
        {options.map((o) => {
          const on = selected(o);
          return (
            <Pressable
              key={o}
              accessibilityRole={multi ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: on }}
              onPress={() => {
                if (!multi) return onChange(on ? null : o);
                const cur = ((value as T[]) ?? []).slice();
                if (on) onChange(cur.filter((x) => x !== o));
                else if (!max || cur.length < max) onChange([...cur, o]);
              }}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && { color: colors.white }]}>{o}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Scale({ label, value, onChange, low, high }: {
  label: string; value: number | null | undefined; onChange: (n: number) => void; low: string; high: string;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => onChange(n)} accessibilityLabel={`${label} ${n} of 5`}
            style={[styles.scaleDot, value === n && styles.chipOn]}>
            <Text style={[styles.chipText, value === n && { color: colors.white }]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
        <Text style={styles.hint}>{low}</Text><Text style={styles.hint}>{high}</Text>
      </View>
    </View>
  );
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean | null | undefined; onChange: (v: boolean) => void }) {
  return (
    <Chips label={label} options={['Yes', 'No'] as const} value={value == null ? null : value ? 'Yes' : 'No'}
      onChange={(v: 'Yes' | 'No' | null) => onChange(v === 'Yes')} />
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={styles.section}>{children}</Text>;
}

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

export function Banner({ text, tone = 'info', icon = 'shield-checkmark' }: {
  text: string; tone?: 'info' | 'warn'; icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={[styles.banner, tone === 'warn' && { backgroundColor: colors.coral2 }]}>
      <Ionicons name={icon} size={18} color={tone === 'warn' ? '#A6381F' : colors.green} />
      <Text style={[styles.bannerText, tone === 'warn' && { color: '#7A2A17' }]}>{text}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: 20, paddingBottom: 48 },
  title: { fontFamily: serif, fontSize: 30, color: colors.ink, letterSpacing: -0.5 },
  sub: { color: colors.muted, fontSize: 15, marginTop: 6, lineHeight: 21 },
  btn: { borderRadius: radius.pill, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center', minHeight: 50 },
  btnText: { fontWeight: '700', fontSize: 16 },
  label: { fontWeight: '700', color: colors.ink, marginBottom: 6, fontSize: 14 },
  hint: { color: colors.muted, fontSize: 12, marginTop: 4 },
  error: { color: '#A6381F', fontSize: 12, marginTop: 4 },
  input: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  chipOn: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { color: colors.ink, fontWeight: '600', fontSize: 14 },
  scaleDot: { width: 48, height: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, padding: 16, marginBottom: 14 },
  section: { fontFamily: serif, fontSize: 20, color: colors.ink, marginBottom: 10 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  infoLabel: { color: colors.muted, fontSize: 14 },
  infoValue: { color: colors.ink, fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'right', marginLeft: 12 },
  banner: { flexDirection: 'row', gap: 10, backgroundColor: colors.green2, padding: 12, borderRadius: radius.sm, marginBottom: 14, alignItems: 'flex-start' },
  bannerText: { color: colors.green, flex: 1, fontSize: 13, lineHeight: 18 },
});
