import { useState } from 'react';
import { Text, View } from 'react-native';
import { friendlyError } from '../src/lib/backend';
import { useApp, useBackend } from '../src/lib/auth';
import { colors, serif } from '../src/lib/theme';
import { Banner, Button, Field, Screen } from '../src/components/ui';
import { Turnstile, TURNSTILE_SITE_KEY } from '../src/components/Turnstile';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Passwordless email sign-in with a 6-digit code (also confirms the email). */
export default function SignIn() {
  const backend = useBackend();
  const { refresh } = useApp();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [captcha, setCaptcha] = useState('');
  const needCaptcha = backend.mode === 'live' && !!TURNSTILE_SITE_KEY;

  async function sendCode() {
    const e = email.trim().toLowerCase();
    if (!EMAIL.test(e)) return setErr('Enter a valid email address.');
    setBusy(true); setErr('');
    if (needCaptcha && !captcha) { setBusy(false); return setErr('Please complete the check above.'); }
    try { await backend.sendEmailCode(e, captcha || undefined); setStep('code'); }
    catch (x) { setErr(friendlyError(x)); }
    finally { setBusy(false); }
  }

  async function verify() {
    setBusy(true); setErr('');
    try { await backend.verifyEmailCode(email.trim().toLowerCase(), code.trim()); await refresh(); }
    catch (x) { setErr(friendlyError(x)); }
    finally { setBusy(false); }
  }

  return (
    <Screen>
      <View style={{ marginTop: 40, marginBottom: 32 }}>
        <Text style={{ fontFamily: serif, fontStyle: 'italic', fontSize: 40, color: colors.green }}>nestmate</Text>
        <Text style={{ fontFamily: serif, fontSize: 30, color: colors.ink, marginTop: 24, lineHeight: 36 }}>
          Find a roommate you can actually trust.
        </Text>
        <Text style={{ color: colors.muted, marginTop: 10, fontSize: 16, lineHeight: 22 }}>
          Everyone here confirms their email and phone. Look for the ID-verified badge for people who also passed a government ID and selfie check.
        </Text>
      </View>

      {backend.mode === 'demo' && <Banner icon="information-circle" text="Demo mode: sample people stored on this phone. Any email works; the code is any 6 digits (try 123456)." />}
      {step === 'email' ? (
        <>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email"
            keyboardType="email-address" textContentType="emailAddress" placeholder="you@school.edu" error={err} />
          {needCaptcha && <Turnstile onToken={setCaptcha} />}
          <Button label="Send me a code" onPress={sendCode} loading={busy} disabled={needCaptcha && !captcha} />
        </>
      ) : (
        <>
          <Banner text={`We sent a 6-digit code to ${email.trim()}. It expires in 10 minutes.`} icon="mail" />
          <Field label="Code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="123456" error={err} />
          <Button label="Continue" onPress={verify} loading={busy} disabled={code.length !== 6} />
          <View style={{ height: 10 }} />
          <Button label="Use a different email" kind="ghost" onPress={() => { setStep('email'); setCode(''); setErr(''); }} />
        </>
      )}
      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 24, lineHeight: 17 }}>
        You must be 18 or older. By continuing you agree to our Terms and Privacy Policy.
      </Text>
    </Screen>
  );
}
