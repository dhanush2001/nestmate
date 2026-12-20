'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { compatibility, type Profile } from '@nestmate/shared';
import { useApp, useBackend } from '@/client/AppContext';
import { friendlyError, type PhotoItem } from '@/client/backend';
import { Button, Card, Icon, InfoRow, Modal, Photo, ReportDialog, Toast, TrustBadge, TrustChecklist, formatDate, money } from '@/client/ui';

const yesNo = (b: boolean | null) => (b == null ? '—' : b ? 'Yes' : 'No');

function Detail() {
  const { id } = useParams<{ id: string }>();
  const from = useSearchParams().get('from');
  const backend = useBackend();
  const { profile: me } = useApp();
  const router = useRouter();
  const [p, setP] = useState<Profile | null>(null);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [matchId, setMatchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [newMatch, setNewMatch] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [prof, ph, matches] = await Promise.all([backend.getProfile(id), backend.photos([id]), backend.myMatches()]);
    setP(prof); setPhotos(ph[id] ?? []);
    setMatchId(matches.find((m) => m.other_id === id && !m.ended_at)?.match_id ?? null);
    setLoading(false);
  }, [backend, id]);
  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="nm-scroll"><div className="nm-empty"><span className="nm-spinner" /></div></div>;
  if (!p || !me) {
    return (
      <div className="nm-scroll">
        <h1 className="nm-h1">This profile isn’t available</h1>
        <p className="nm-sub">They may have paused or deleted their profile.</p>
        <Button kind="ghost" onClick={() => router.back()}>Go back</Button>
      </div>
    );
  }

  const c = compatibility(me, p);
  const isMe = p.id === me.id;
  const room = p.mode === 'has_room';
  const personal = photos.filter((x) => x.kind === 'profile');
  const roomPhotos = photos.filter((x) => x.kind === 'room');

  async function act(liked: boolean) {
    setBusy(true);
    try {
      if (liked) {
        const m = await backend.like(p!.id);
        if (m) { setNewMatch(m); return; }
      } else await backend.pass(p!.id);
      router.push('/app');
    } catch (x) { setToast(friendlyError(x)); }
    finally { setBusy(false); }
  }

  const scoreColor = c.score >= 75 ? 'var(--green)' : c.score >= 50 ? 'var(--gold)' : 'var(--coral)';

  return (
    <div className="nm-scroll">
      <div className="nm-gallery">
        {(personal.length ? personal : [{ id: p.id, url: undefined }]).map((ph) => (
          <div key={ph.id}><Photo url={ph.url} id={p.id} name={p.display_name} /></div>
        ))}
      </div>
      <button className="nm-back" onClick={() => router.back()} aria-label="Back"><Icon name="back" size={26} /></button>
      <div className="nm-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <h1 className="nm-h1" style={{ margin: 0 }}>{p.display_name}, {p.age}</h1>
        <TrustBadge p={p} />
      </div>
      <p className="nm-muted" style={{ margin: '4px 0' }}>{[p.gender, p.occupation, p.organization].filter(Boolean).join(' · ')}</p>
      <p style={{ color: 'var(--green)', fontWeight: 700, margin: '0 0 16px' }}>{room ? 'Has a room' : 'Looking for a room'} · {p.area}</p>

      {!isMe && (
        <Card>
          <div className="nm-row" style={{ alignItems: 'baseline' }}>
            <span className="nm-pct" style={{ color: scoreColor }}>{c.score}%</span><span className="nm-muted" style={{ margin: 0 }}>compatible</span>
          </div>
          {c.dealbreakers.map((t) => <div key={t} className="nm-line bad"><Icon name="alert" size={16} />{t}</div>)}
          {c.good.map((t) => <div key={t} className="nm-line good"><Icon name="check" size={16} />{t}</div>)}
          {c.concerns.map((t) => <div key={t} className="nm-line meh"><Icon name="info" size={16} />{t}</div>)}
        </Card>
      )}

      <Card><h2 className="nm-h2">Verification</h2><TrustChecklist p={p} /></Card>
      {p.bio && <Card><h2 className="nm-h2">About</h2><p style={{ margin: 0, lineHeight: 1.55 }}>{p.bio}</p></Card>}

      {room ? (
        <Card>
          <h2 className="nm-h2">The room</h2>
          {roomPhotos.length > 0 && <div className="nm-thumbs">{roomPhotos.map((ph) => <div key={ph.id}><Photo url={ph.url} id={ph.id} name="Room" /></div>)}</div>}
          <InfoRow label="Rent" value={`${money(p.rent)}/month`} />
          <InfoRow label="Deposit" value={money(p.deposit)} />
          <InfoRow label="Room type" value={p.room_type ?? '—'} />
          <InfoRow label="Private bathroom" value={yesNo(p.private_bath)} />
          <InfoRow label="Furnished" value={yesNo(p.furnished)} />
          <InfoRow label="Utilities" value={p.utilities ?? '—'} />
          <InfoRow label="Available" value={formatDate(p.available_from)} />
          <InfoRow label="Minimum lease" value={p.min_lease_months ? `${p.min_lease_months} months` : '—'} />
          <InfoRow label="Current roommates" value={p.current_roommates ?? '—'} />
          {p.amenities.length > 0 && <p style={{ margin: '10px 0 0' }}>{p.amenities.join(' · ')}</p>}
        </Card>
      ) : (
        <Card>
          <h2 className="nm-h2">Looking for</h2>
          <InfoRow label="Budget" value={`${p.budget_min ? `${money(p.budget_min)}–` : 'Up to '}${money(p.budget_max)}/month`} />
          <InfoRow label="Move-in" value={formatDate(p.move_in)} />
          <InfoRow label="Length" value={p.lease_months ? `${p.lease_months} months` : '—'} />
        </Card>
      )}

      <Card>
        <h2 className="nm-h2">Lifestyle</h2>
        <InfoRow label="Sleep" value={p.sleep ?? '—'} />
        <InfoRow label="Cleanliness" value={p.cleanliness ? `${p.cleanliness} / 5` : '—'} />
        <InfoRow label="Noise" value={p.noise ?? '—'} />
        <InfoRow label="Guests" value={p.guests ?? '—'} />
        <InfoRow label="Smoking" value={p.smoking ?? '—'} />
        <InfoRow label="Drinking" value={p.drinking ?? '—'} />
        <InfoRow label="Pets" value={p.pets ?? '—'} />
        <InfoRow label="Home during the day" value={p.wfh ?? '—'} />
        <InfoRow label="Cooking" value={p.cooking ?? '—'} />
        <InfoRow label="Diet" value={p.diet ?? '—'} />
        {p.interests.length > 0 && <p style={{ margin: '10px 0 0' }}>Into: {p.interests.join(', ')}</p>}
      </Card>

      <Card>
        <h2 className="nm-h2">Wants a roommate who is</h2>
        <InfoRow label="Gender" value={p.pref_gender} />
        <InfoRow label="Age" value={`${p.pref_age_min}–${p.pref_age_max}`} />
        <InfoRow label="Dealbreakers" value={p.dealbreakers.length ? p.dealbreakers.join(', ') : 'None listed'} />
      </Card>

      {!isMe && <button className="nm-link-danger" onClick={() => setReport(true)}>Report or block {p.display_name}</button>}

      {!isMe && (matchId || from === 'discover') && (
        <div className="nm-sticky">
          {matchId ? (
            <Button onClick={() => router.push(`/app/chat/${matchId}`)}><Icon name="chat" /> Message</Button>
          ) : (<>
            <Button kind="ghost" disabled={busy} onClick={() => act(false)}><Icon name="x" /> Pass</Button>
            <Button loading={busy} onClick={() => act(true)}><Icon name="heart" /> Like</Button>
          </>)}
        </div>
      )}

      <ReportDialog open={report} backend={backend} targetId={p.id} name={p.display_name} onClose={() => setReport(false)}
        onDone={(msg) => { setReport(false); setToast(msg); setTimeout(() => router.push('/app'), 1200); }} />
      <Modal open={!!newMatch} onClose={() => router.push('/app')} label="It's a match">
        <div className="nm-match-modal" style={{ margin: -22, padding: 28, borderRadius: 22 }}>
          <h2>It’s a match!</h2>
          <p style={{ opacity: .9 }}>You and {p.display_name} can now message each other.</p>
          <div className="nm-stack" style={{ marginTop: 18 }}>
            <Button kind="coral" onClick={() => router.push(`/app/chat/${newMatch}`)}>Send a message</Button>
            <Button kind="ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)' }} onClick={() => router.push('/app')}>Keep browsing</Button>
          </div>
        </div>
      </Modal>
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}

export default function ProfilePage() {
  return <Suspense fallback={null}><Detail /></Suspense>;
}
