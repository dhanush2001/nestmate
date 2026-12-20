'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { completeness } from '@nestmate/shared';
import { useApp, useBackend } from '@/client/AppContext';
import { friendlyError } from '@/client/backend';
import { Banner, Button, Card, Icon, Photo, Toast, TrustChecklist } from '@/client/ui';

export default function Me() {
  const backend = useBackend();
  const { profile, refresh } = useApp();
  const router = useRouter();
  const [photo, setPhoto] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    backend.photos([profile.id]).then((g) => setPhoto(g[profile.id]?.find((p) => p.kind === 'profile')?.url));
  }, [backend, profile]);

  if (!profile) return null;
  const done = completeness(profile);
  const paused = profile.status === 'paused';

  return (
    <div className="nm-scroll">
      <div style={{ textAlign: 'center', marginBottom: 18 }}>
        <div className="nm-avatar" style={{ width: 116, height: 116, margin: '0 auto' }}><Photo url={photo} id={profile.id} name={profile.display_name} /></div>
        <h1 className="nm-h1" style={{ marginTop: 10 }}>{profile.display_name}, {profile.age}</h1>
        <div style={{ color: 'var(--green)', fontWeight: 700 }}>{profile.mode === 'has_room' ? 'Has a room' : 'Looking for a room'} · {profile.area}</div>
      </div>
      {paused && <Banner tone="warn" icon="alert">Your profile is paused. Nobody new can see you until you resume.</Banner>}

      <Card>
        <h2 className="nm-h2">Profile strength: {done}%</h2>
        <div className="nm-meter"><div style={{ width: `${done}%`, background: done >= 80 ? 'var(--green)' : 'var(--gold)' }} /></div>
        <div className="nm-stack">
          <Button kind="ghost" onClick={() => router.push('/app/edit')}>Edit profile</Button>
          <Button kind="ghost" onClick={() => router.push(`/app/profile/${profile.id}`)}>Preview my profile</Button>
        </div>
      </Card>

      <Card>
        <h2 className="nm-h2">Verification</h2>
        <TrustChecklist p={profile} />
        {!profile.id_verified && <div style={{ marginTop: 12 }}><Button onClick={() => router.push('/app/verify')}><Icon name="id" /> Verify my ID</Button></div>}
      </Card>

      <div className="nm-stack">
        <Button kind="ghost" loading={busy} onClick={async () => {
          setBusy(true);
          try { await backend.setPaused(!paused); await refresh(); setToast(paused ? 'Your profile is visible again.' : 'Your profile is paused.'); }
          catch (x) { setToast(friendlyError(x)); }
          finally { setBusy(false); }
        }}>{paused ? 'Resume my profile' : 'Pause my profile'}</Button>
        <Button kind="ghost" onClick={() => router.push('/app/settings')}>Account & privacy</Button>
      </div>
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
