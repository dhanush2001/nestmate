'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, useBackend } from '@/client/AppContext';
import { friendlyError } from '@/client/backend';
import { Banner, Button, Card, Field, Icon, TrustChecklist } from '@/client/ui';

const E164 = /^\+[1-9]\d{7,14}$/;
function normalizePhone(raw: string) {
  const d = raw.replace(/[^\d+]/g, '');
  if (d.startsWith('+')) return d;
  if (d.length === 10) return `+1${d}`;
  return `+${d}`;
}

export default function Verify() {
  const backend = useBackend();
  const { profile, refresh } = useApp();
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [err, setErr] = useState('');
  const [idStatus, setIdStatus] = useState<string | null>(null);
  const demo = backend.mode === 'demo';

  const loadStatus = useCallback(async () => { setIdStatus(await backend.idCheckStatus()); }, [backend]);
  useEffect(() => { loadStatus(); refresh(); }, [loadStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  // After returning from Stripe, poll briefly for the result.
  useEffect(() => {
    if (idStatus !== 'processing' && idStatus !== 'requires_input') return;
    if (profile?.id_verified) return;
    const t = setInterval(async () => { await loadStatus(); await refresh(); }, 5000);
    return () => clearInterval(t);
  }, [idStatus, profile?.id_verified, loadStatus, refresh]);

  if (!profile) return null;
  const contactDone = profile.email_verified && profile.phone_verified;

  async function sendSms(e: React.FormEvent) {
    e.preventDefault();
    const p = normalizePhone(phone);
    if (!E164.test(p)) return setErr('Enter your number with country code, e.g. +1 607 555 0123.');
    setBusy(true); setErr('');
    try { await backend.sendPhoneCode(p); setPhone(p); setSent(true); }
    catch (x) { setErr(friendlyError(x)); }
    finally { setBusy(false); }
  }
  async function confirmSms(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await backend.verifyPhoneCode(phone, code); await refresh(); }
    catch (x) { setErr(friendlyError(x)); }
    finally { setBusy(false); }
  }
  async function startId() {
    setBusy(true); setErr('');
    try {
      if (demo) setScanning(true);
      const res = await backend.startIdCheck('web');
      if (res.url) { window.location.href = res.url; return; }
      await refresh(); await loadStatus();
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); setScanning(false); }
  }

  return (
    <div className="nm-scroll">
      {contactDone && <button className="nm-back" onClick={() => router.back()} aria-label="Back"><Icon name="back" size={26} /></button>}
      <h1 className="nm-h1">Verify your account</h1>
      <p className="nm-sub">Verified people get more matches, and everyone stays safer.</p>
      <Card><TrustChecklist p={profile} /></Card>

      {!profile.phone_verified && (
        <Card>
          <h2 className="nm-h2">Confirm your phone</h2>
          {demo && <Banner icon="info">Demo mode: no SMS is sent. Enter any number, then any 6-digit code.</Banner>}
          {!sent ? (
            <form onSubmit={sendSms}>
              <Field label="Mobile number" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 607 555 0123" error={err} hint="We text you a code. Your number is never shown on your profile." />
              <Button type="submit" loading={busy}>Text me a code</Button>
            </form>
          ) : (
            <form onSubmit={confirmSms}>
              <Field label={`Code sent to ${phone}`} inputMode="numeric" autoComplete="one-time-code" value={code} autoFocus
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} error={err} />
              <div className="nm-stack">
                <Button type="submit" loading={busy} disabled={code.length !== 6}>Confirm</Button>
                <Button type="button" kind="ghost" onClick={() => { setSent(false); setCode(''); }}>Change number</Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {contactDone && !profile.id_verified && (
        <Card>
          <h2 className="nm-h2">Verify your ID</h2>
          <p className="nm-muted">
            Scan a driver’s license, passport or ID card and take a quick selfie. It’s handled by Stripe Identity:
            Nestmate never stores your ID images, only the result and that you’re 18+. You need this to send messages.
          </p>
          {demo && !scanning && <Banner icon="info">Demo mode: the ID check is simulated and completes automatically.</Banner>}
          {scanning ? (
            <div className="nm-scan"><span className="nm-spinner" /><strong>Checking document and selfie…</strong></div>
          ) : (
            <>
              {idStatus === 'processing' && <Banner icon="calendar">We’re checking your ID. This usually takes a minute or two.</Banner>}
              {idStatus === 'requires_input' && <Banner tone="warn" icon="alert">Your last attempt couldn’t be verified. Use a sharp, well-lit photo and try again.</Banner>}
              {err && <p className="nm-error" style={{ marginBottom: 10 }}>{err}</p>}
              <Button onClick={startId} loading={busy} disabled={idStatus === 'processing'}>
                <Icon name="id" /> {idStatus === 'requires_input' ? 'Try again' : 'Start ID check'}
              </Button>
            </>
          )}
        </Card>
      )}

      {contactDone && (
        <Button kind={profile.id_verified ? 'primary' : 'ghost'} onClick={() => router.push('/app')}>
          {profile.id_verified ? 'Continue' : 'Skip for now'}
        </Button>
      )}
    </div>
  );
}
