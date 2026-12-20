'use client';
import { useState } from 'react';
import { useApp, useBackend } from '@/client/AppContext';
import { friendlyError } from '@/client/backend';
import { Banner, Button, Field } from '@/client/ui';
import { Turnstile, TURNSTILE_SITE_KEY } from '@/client/Turnstile';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function SignIn() {
  const backend = useBackend();
  const { refresh } = useApp();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const demo = backend.mode === 'demo';
  const [captcha, setCaptcha] = useState('');
  const needCaptcha = !demo && !!TURNSTILE_SITE_KEY;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!EMAIL.test(v)) return setErr('Enter a valid email address.');
    if (needCaptcha && !captcha) return setErr('Please complete the check above.');
    setBusy(true); setErr('');
    try { await backend.sendEmailCode(v, captcha || undefined); setStep('code'); }
    catch (x) { setErr(friendlyError(x)); }
    finally { setBusy(false); }
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await backend.verifyEmailCode(email.trim().toLowerCase(), code); await refresh(); }
    catch (x) { setErr(friendlyError(x)); }
    finally { setBusy(false); }
  }

  return (
    <div className="nm-scroll">
      <div style={{ margin: '28px 0 26px' }}>
        <span className="nm-logo" style={{ fontSize: 40 }}>nestmate</span>
        <h1 className="nm-h1" style={{ fontSize: 32, marginTop: 22 }}>Find a roommate you can actually trust.</h1>
        <p className="nm-sub">Everyone here confirms their email and phone. Look for the <strong>ID-verified</strong> badge for people who also passed a government ID and selfie check.</p>
      </div>
      {demo && <Banner icon="info">Demo mode: sample people, stored only in this browser. Any email works, and the code is any 6 digits (try <strong>123456</strong>).</Banner>}
      {step === 'email' ? (
        <form onSubmit={send}>
          <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@school.edu" error={err} autoFocus />
          {needCaptcha && <Turnstile onToken={setCaptcha} />}
          <Button type="submit" loading={busy} disabled={needCaptcha && !captcha}>Send me a code</Button>
        </form>
      ) : (
        <form onSubmit={verify}>
          <Banner icon="mail">We sent a 6-digit code to {email.trim()}. It expires in 10 minutes.</Banner>
          <Field label="Code" inputMode="numeric" autoComplete="one-time-code" value={code} autoFocus
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456" error={err} />
          <div className="nm-stack">
            <Button type="submit" loading={busy} disabled={code.length !== 6}>Continue</Button>
            <Button type="button" kind="ghost" onClick={() => { setStep('email'); setCode(''); setErr(''); }}>Use a different email</Button>
          </div>
        </form>
      )}
      <p className="nm-hint" style={{ marginTop: 22 }}>You must be 18 or older. By continuing you agree to our <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p>
    </div>
  );
}
