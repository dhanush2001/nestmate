import { useCallback, useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useApp, useBackend } from '../src/lib/auth';
import { friendlyError } from '../src/lib/backend';
import { colors } from '../src/lib/theme';
import { Banner, Button, Card, Field, Screen, SectionTitle, Title } from '../src/components/ui';
import { TrustChecklist } from '../src/components/TrustBadges';

const E164 = /^\+[1-9]\d{7,14}$/;

function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.length === 10) return `+1${digits}`; // assume US/Canada for 10-digit numbers
  return `+${digits}`;
}

export default function Verify() {
  const backend = useBackend();
  const { profile, refresh: refreshProfile } = useApp();
  const [scanning, setScanning] = useState(false);
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [idStatus, setIdStatus] = useState<string | null>(null);

  const loadIdStatus = useCallback(async () => {
    setIdStatus(await backend.idCheckStatus());
  }, [backend]);

  useFocusEffect(useCallback(() => { loadIdStatus(); refreshProfile(); }, [loadIdStatus, refreshProfile]));

  // While Stripe is processing, poll briefly for the result.
  useEffect(() => {
    if (idStatus !== 'processing' || profile?.id_verified) return;
    const t = setInterval(async () => { await loadIdStatus(); await refreshProfile(); }, 5000);
    return () => clearInterval(t);
  }, [idStatus, profile?.id_verified, loadIdStatus, refreshProfile]);

  async function sendSms() {
    const p = normalizePhone(phone);
    if (!E164.test(p)) return setErr('Enter your number with country code, e.g. +1 607 555 0123.');
    setBusy(true); setErr('');
    try { await backend.sendPhoneCode(p); setPhone(p); setSent(true); }
    catch (x) { setErr(friendlyError(x)); }
    finally { setBusy(false); }
  }

  async function confirmSms() {
    setBusy(true); setErr('');
    try { await backend.verifyPhoneCode(phone, code.trim()); await refreshProfile(); }
    catch (x) { setErr(friendlyError(x)); }
    finally { setBusy(false); }
  }

  async function startIdCheck() {
    setBusy(true);
    try {
      if (backend.mode === 'demo') setScanning(true);
      const res = await backend.startIdCheck('app');
      if (res.done) { await refreshProfile(); await loadIdStatus(); return; }
      if (res.url) {
        await WebBrowser.openAuthSessionAsync(res.url, 'nestmate://verify');
        setIdStatus('processing');
        await loadIdStatus();
        await refreshProfile();
      }
    } catch (e) {
      Alert.alert('Could not start ID check', (e as Error).message);
    } finally {
      setBusy(false);
      setScanning(false);
    }
  }

  if (!profile) return null;
  const contactDone = profile.email_verified && profile.phone_verified;

  return (
    <Screen>
      <Title sub="Verified people get more matches — and everyone stays safer.">Verify your account</Title>
      <Card><TrustChecklist p={profile} /></Card>

      {!profile.phone_verified && (
        <Card>
          <SectionTitle>Confirm your phone</SectionTitle>
          {backend.mode === 'demo' && <Banner icon="information-circle" text="Demo mode: no SMS is sent. Enter any number, then any 6-digit code." />}
          {!sent ? (
            <>
              <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad"
                autoComplete="tel" textContentType="telephoneNumber" placeholder="+1 607 555 0123" error={err}
                hint="We text you a code. Your number is never shown on your profile." />
              <Button label="Text me a code" onPress={sendSms} loading={busy} />
            </>
          ) : (
            <>
              <Field label={`Code sent to ${phone}`} value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" error={err} />
              <Button label="Confirm" onPress={confirmSms} loading={busy} disabled={code.length !== 6} />
              <View style={{ height: 8 }} />
              <Button label="Change number" kind="ghost" onPress={() => { setSent(false); setCode(''); }} />
            </>
          )}
        </Card>
      )}

      {contactDone && !profile.id_verified && (
        <Card>
          <SectionTitle>Verify your ID</SectionTitle>
          <Text style={{ color: colors.muted, lineHeight: 20, marginBottom: 12 }}>
            Scan a driver&apos;s license, passport or ID card and take a quick selfie. It&apos;s handled by Stripe Identity —
            Nestmate never stores your ID images; we only keep the result and that you&apos;re 18+.
            You need this to send messages.
          </Text>
          {backend.mode === 'demo' && <Banner icon="information-circle" text="Demo mode: the ID check is simulated and completes automatically." />}
          {scanning ? (
            <Banner icon="scan" text="Checking document and selfie…" />
          ) : idStatus === 'processing' ? (
            <Banner text="We're checking your ID. This usually takes a minute or two." icon="time" />
          ) : idStatus === 'requires_input' ? (
            <Banner tone="warn" icon="alert-circle" text="Your last attempt couldn't be verified. Make sure the photo is sharp and well lit, then try again." />
          ) : null}
          <Button label={idStatus === 'requires_input' ? 'Try again' : 'Start ID check'} icon="id-card"
            onPress={startIdCheck} loading={busy} disabled={idStatus === 'processing'} />
        </Card>
      )}

      {contactDone && (
        <Button label={profile.id_verified ? 'Continue' : 'Skip for now'} kind={profile.id_verified ? 'primary' : 'ghost'}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover'))} />
      )}
    </Screen>
  );
}
