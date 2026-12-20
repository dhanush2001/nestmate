import { useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { REPORT_REASONS } from '@nestmate/shared';
import { friendlyError } from '../lib/backend';
import { useBackend } from '../lib/auth';
import { colors, serif } from '../lib/theme';
import { Button, Field } from './ui';

/** Report and/or block. Blocking hides both people from each other immediately. */
export function ReportSheet({ visible, targetId, name, onClose, onDone }: {
  visible: boolean; targetId: string; myId?: string; name: string;
  onClose: () => void; onDone: () => void;
}) {
  const backend = useBackend();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(alsoReport: boolean) {
    setBusy(true);
    try {
      if (alsoReport) {
        if (!reason) { Alert.alert('Pick a reason', 'Choose what happened so our team can review it.'); return; }
        await backend.report(targetId, reason, details.trim() || null);
      }
      await backend.block(targetId);
      Alert.alert(alsoReport ? 'Thanks for reporting' : 'Blocked',
        alsoReport ? `We've blocked ${name} for you and our team will review the report.` : `You won't see ${name} again.`);
      onDone();
    } catch (e) {
      Alert.alert('Could not complete', friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: 20 }}>
        <Text style={{ fontFamily: serif, fontSize: 26, color: colors.ink, marginTop: 8 }}>Report or block {name}</Text>
        <Text style={{ color: colors.muted, marginVertical: 10 }}>
          Reports are confidential — {name} won&apos;t know who reported them. If you&apos;re in danger, contact local emergency services.
        </Text>
        {REPORT_REASONS.map((r) => (
          <Pressable key={r.value} onPress={() => setReason(r.value)}
            style={{ paddingVertical: 14, paddingHorizontal: 14, borderRadius: 12, marginBottom: 8,
              borderWidth: 1, borderColor: reason === r.value ? colors.green : colors.line,
              backgroundColor: reason === r.value ? colors.green2 : colors.white }}>
            <Text style={{ fontWeight: '600', color: colors.ink }}>{r.label}</Text>
          </Pressable>
        ))}
        <Field label="Details (optional)" value={details} onChangeText={setDetails} multiline maxLength={1000}
          placeholder="What happened? e.g. asked for a deposit before showing the room" />
        <Button label="Report and block" kind="danger" loading={busy} onPress={() => submit(true)} />
        <View style={{ height: 10 }} />
        <Button label="Just block" kind="ghost" disabled={busy} onPress={() => submit(false)} />
        <View style={{ height: 10 }} />
        <Button label="Cancel" kind="ghost" disabled={busy} onPress={onClose} />
      </View>
    </Modal>
  );
}
