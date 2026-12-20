'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, useBackend } from '@/client/AppContext';
import { Button, Card, Field, Icon, InfoRow } from '@/client/ui';
import type { DemoBackend } from '@nestmate/shared/client';

export default function Settings() {
  const backend = useBackend();
  const { session, profile, refresh } = useApp();
  const router = useRouter();
  const [blocks, setBlocks] = useState<{ blocked: string; created_at: string }[]>([]);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => setBlocks(await backend.blocks()), [backend]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="nm-scroll">
      <button className="nm-back" onClick={() => router.back()} aria-label="Back"><Icon name="back" size={26} /></button>
      <h1 className="nm-h1" style={{ marginBottom: 16 }}>Account & privacy</h1>

      <Card>
        <h2 className="nm-h2">Sign-in</h2>
        <InfoRow label="Email" value={session?.email ?? '—'} />
        <InfoRow label="Phone" value={session?.phone ? `•••• ${session.phone.slice(-4)}` : 'Not added'} />
        <div className="nm-stack" style={{ marginTop: 12 }}>
          <Button kind="ghost" onClick={() => backend.signOut(false)}>Sign out</Button>
          <Button kind="ghost" onClick={() => backend.signOut(true)}>Sign out of all devices</Button>
        </div>
      </Card>

      <Card>
        <h2 className="nm-h2">Notifications</h2>
        <label className="nm-row" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={profile?.notify_messages !== false}
            onChange={async (e) => { await backend.setNotifyMessages(e.target.checked); await refresh(); }} />
          <span>Push notifications for new matches and messages (mobile app). Notifications never show message text.</span>
        </label>
      </Card>

      <Card>
        <h2 className="nm-h2">Blocked ({blocks.length})</h2>
        {blocks.length === 0 ? <p className="nm-muted" style={{ margin: 0 }}>You haven’t blocked anyone.</p> : blocks.map((b) => (
          <div key={b.blocked} className="nm-info">
            <span>Blocked on {new Date(b.created_at).toLocaleDateString()}</span>
            <button className="nm-link-danger" style={{ margin: 0, color: 'var(--green)' }} onClick={async () => { await backend.unblock(b.blocked); load(); }}>Unblock</button>
          </div>
        ))}
      </Card>

      <Card>
        <h2 className="nm-h2">Your data</h2>
        <p className="nm-muted" style={{ margin: 0 }}>
          Your phone and email are never shown to other members. ID scans are processed by Stripe and redacted after the check;
          we only keep whether you passed and that you’re 18+. Photos are private and served through short-lived links.
        </p>
      </Card>

      {backend.mode === 'demo' && (
        <Card>
          <h2 className="nm-h2">Demo</h2>
          <p className="nm-muted">Start over with a fresh demo: new sign-up, sample people and empty chats.</p>
          <Button kind="ghost" onClick={() => { (backend as DemoBackend).reset(); router.replace('/app/sign-in'); }}>Reset demo</Button>
        </Card>
      )}

      <Card className="danger">
        <h2 className="nm-h2">Delete account</h2>
        <p className="nm-muted">Permanently deletes your profile, photos, matches and messages. This can’t be undone.</p>
        <Field label="Type DELETE to confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoCapitalize="characters" />
        {err && <p className="nm-error">{err}</p>}
        <Button kind="danger" loading={busy} disabled={confirm !== 'DELETE'} onClick={async () => {
          setBusy(true); setErr('');
          try { await backend.deleteAccount(); router.replace('/app/sign-in'); }
          catch (x) { setErr((x as Error).message); }
          finally { setBusy(false); }
        }}>Delete my account</Button>
      </Card>
    </div>
  );
}
