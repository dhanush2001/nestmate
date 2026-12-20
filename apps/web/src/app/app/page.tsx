'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { compatibility, type ListingMode, type Profile } from '@nestmate/shared';
import { useApp, useBackend } from '@/client/AppContext';
import { friendlyError } from '@/client/backend';
import { Button, Icon, Modal, Photo, TrustBadge, formatDate, money } from '@/client/ui';

type Candidate = Profile & { photo?: string; score: number };
const SWIPE = 110;

export default function Discover() {
  const backend = useBackend();
  const { profile } = useApp();
  const router = useRouter();
  const tabs = useMemo<{ mode: ListingMode; label: string }[]>(() => profile?.mode === 'has_room'
    ? [{ mode: 'needs_room', label: 'People looking' }]
    : [{ mode: 'has_room', label: 'Rooms' }, { mode: 'needs_room', label: 'Co-seekers' }], [profile?.mode]);
  const [tab, setTab] = useState<ListingMode>(tabs[0].mode);
  const [idOnly, setIdOnly] = useState(false);
  const [deck, setDeck] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [match, setMatch] = useState<{ id: string; name: string } | null>(null);
  const [dx, setDx] = useState(0);
  const [flying, setFlying] = useState<0 | 1 | -1>(0);
  const drag = useRef<{ x: number; id: number } | null>(null);
  const moved = useRef(false);

  useEffect(() => { if (!tabs.some((t) => t.mode === tab)) setTab(tabs[0].mode); }, [tabs, tab]);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true); setErr('');
    try {
      const rows = await backend.getCandidates(tab, idOnly);
      const photos = await backend.photos(rows.map((r) => r.id));
      setDeck(rows
        .map((r) => ({ ...r, photo: photos[r.id]?.find((p) => p.kind === 'profile')?.url ?? photos[r.id]?.[0]?.url, score: compatibility(profile, r).score }))
        .sort((a, b) => b.score - a.score));
    } catch (x) { setErr(friendlyError(x)); }
    finally { setLoading(false); }
  }, [backend, profile, tab, idOnly]);
  useEffect(() => { load(); }, [load]);

  const top = deck[0];

  const decide = useCallback(async (c: Candidate, liked: boolean) => {
    setDeck((d) => d.filter((x) => x.id !== c.id));
    setDx(0); setFlying(0);
    try {
      if (liked) {
        const m = await backend.like(c.id);
        if (m) setMatch({ id: m, name: c.display_name });
      } else await backend.pass(c.id);
    } catch (x) { setErr(friendlyError(x)); }
  }, [backend]);

  const fly = useCallback((dir: 1 | -1) => {
    if (!top || flying) return;
    setFlying(dir);
    setTimeout(() => decide(top, dir === 1), 230);
  }, [top, flying, decide]);

  // Keyboard: ← pass, → like, ↑/Enter details (handy for live demos)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!top || match || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight') fly(1);
      else if (e.key === 'ArrowLeft') fly(-1);
      else if (e.key === 'ArrowUp' || e.key === 'Enter') router.push(`/app/profile/${top.id}?from=discover`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [top, match, fly, router]);

  const x = flying ? flying * 700 : dx;
  const style = { transform: `translateX(${x}px) rotate(${x / 18}deg)`, transition: drag.current ? 'none' : 'transform .23s ease' };

  return (
    <div className="nm-scroll" style={{ paddingTop: 6 }}>
      <div className="nm-filters">
        {tabs.map((t) => (
          <button key={t.mode} className={`nm-chip dark ${tab === t.mode ? 'on' : ''}`} onClick={() => setTab(t.mode)}>{t.label}</button>
        ))}
        <button className={`nm-chip ${idOnly ? 'on' : ''}`} onClick={() => setIdOnly(!idOnly)} aria-pressed={idOnly}>
          <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Icon name="shield" size={14} /> ID-verified only</span>
        </button>
      </div>

      {loading ? (
        <div className="nm-empty"><span className="nm-spinner" /></div>
      ) : err ? (
        <div className="nm-empty"><p className="nm-error">{err}</p><Button onClick={load}>Try again</Button></div>
      ) : !top ? (
        <div className="nm-empty">
          <h2>You’re all caught up</h2>
          <p>New people join every day. Widening your age range or turning off “ID-verified only” shows more.</p>
          <Button kind="ghost" onClick={load}>Refresh</Button>
        </div>
      ) : (
        <>
          <div className="nm-deck">
            {deck[1] && <CardView c={deck[1]} className="back" />}
            <CardView
              c={top}
              style={style}
              className={drag.current ? 'dragging' : ''}
              likeOpacity={Math.max(0, Math.min(1, x / SWIPE))}
              nopeOpacity={Math.max(0, Math.min(1, -x / SWIPE))}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                drag.current = { x: e.clientX, id: e.pointerId }; moved.current = false;
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                const d = e.clientX - drag.current.x;
                if (Math.abs(d) > 5) moved.current = true;
                setDx(d);
              }}
              onPointerUp={() => {
                if (!drag.current) return;
                drag.current = null;
                if (dx > SWIPE) fly(1);
                else if (dx < -SWIPE) fly(-1);
                else { setDx(0); if (!moved.current) router.push(`/app/profile/${top.id}?from=discover`); }
              }}
              onPointerCancel={() => { drag.current = null; setDx(0); }}
            />
            <div className="nm-actions">
              <button className="nm-round pass" aria-label="Pass" onClick={() => fly(-1)}><Icon name="x" size={30} /></button>
              <button className="nm-round small info" aria-label="Details" onClick={() => router.push(`/app/profile/${top.id}?from=discover`)}><Icon name="info" size={22} /></button>
              <button className="nm-round like" aria-label="Like" onClick={() => fly(1)}><Icon name="heart" size={30} /></button>
            </div>
          </div>
          <p className="nm-keys">Drag the card, or use ← → on your keyboard</p>
        </>
      )}

      <Modal open={!!match} onClose={() => setMatch(null)} label="It's a match">
        <div className="nm-match-modal" style={{ margin: -22, padding: 28, borderRadius: 22 }}>
          <h2>It’s a match!</h2>
          <p style={{ opacity: .9, lineHeight: 1.5 }}>You and {match?.name} both want to talk. Say hi and set up a video call or a visit.</p>
          <div className="nm-stack" style={{ marginTop: 18 }}>
            <Button kind="coral" onClick={() => { const m = match!; setMatch(null); router.push(`/app/chat/${m.id}`); }}>Send a message</Button>
            <Button kind="ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)' }} onClick={() => setMatch(null)}>Keep browsing</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function CardView({ c, className = '', style, likeOpacity = 0, nopeOpacity = 0, ...handlers }: {
  c: Candidate; className?: string; style?: React.CSSProperties; likeOpacity?: number; nopeOpacity?: number;
} & React.HTMLAttributes<HTMLDivElement>) {
  const room = c.mode === 'has_room';
  const color = c.score >= 75 ? 'var(--green)' : c.score >= 50 ? 'var(--gold)' : 'var(--coral)';
  return (
    <div className={`nm-swipe ${className}`} style={style} {...handlers}>
      <div className="nm-cardphoto">
        <Photo url={c.photo} id={c.id} name={c.display_name} />
        <span className="nm-score" style={{ color }}>{c.score}% match</span>
        <span className="nm-stamp like" style={{ opacity: likeOpacity }}>LIKE</span>
        <span className="nm-stamp nope" style={{ opacity: nopeOpacity }}>PASS</span>
      </div>
      <div className="nm-cardinfo">
        <div className="nm-row" style={{ justifyContent: 'space-between' }}>
          <h3>{c.display_name}, {c.age}</h3>
          <TrustBadge p={c} />
        </div>
        <div className="nm-muted" style={{ margin: '2px 0 0', fontSize: 14 }}>{[c.occupation, c.organization].filter(Boolean).join(' · ') || c.gender}</div>
        <div className="nm-meta">
          <span><Icon name="cash" size={15} />{room ? `${money(c.rent)}/mo · ${c.room_type ?? ''}` : `Up to ${money(c.budget_max)}/mo`}</span>
          <span><Icon name="pin" size={15} />{c.area}</span>
          <span><Icon name="calendar" size={15} />{room ? `From ${formatDate(c.available_from)}` : `Move-in ${formatDate(c.move_in)}`}</span>
        </div>
      </div>
    </div>
  );
}
