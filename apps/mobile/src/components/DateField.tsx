import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { colors, formatDate } from '../lib/theme';
import { Field, styles } from './ui';

const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Native date picker on iOS/Android; plain YYYY-MM-DD input on web. */
export function DateField({ label, value, onChange }: { label: string; value: string | null | undefined; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  if (Platform.OS === 'web') {
    return <Field label={label} value={value ?? ''} onChangeText={onChange} placeholder="YYYY-MM-DD" maxLength={10} />;
  }
  const date = value ? new Date(`${value}T00:00:00`) : new Date();
  const onPick = (e: DateTimePickerEvent, d?: Date) => {
    if (Platform.OS === 'android') setOpen(false);
    if (e.type === 'set' && d) onChange(toIso(d));
  };
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value ? formatDate(value) : 'not set'}`}
        onPress={() => setOpen((o) => !o)}
        style={[styles.input, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
        <Text style={{ fontSize: 16, color: value ? colors.ink : '#A39B8F' }}>{value ? formatDate(value) : 'Choose a date'}</Text>
        <Ionicons name="calendar" size={18} color={colors.green} />
      </Pressable>
      {open && (
        <DateTimePicker value={date} mode="date" minimumDate={new Date()} onChange={onPick}
          display={Platform.OS === 'ios' ? 'inline' : 'default'} accentColor={colors.green} />
      )}
    </View>
  );
}
