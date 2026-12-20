'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import type { Message, Profile } from '@nestmate/shared';
import { useApp, useBackend } from '@/client/AppContext';
import { friendlyError } from '@/client/backend';
import { Banner, Button, Icon, Photo, ReportDialog, Toast } from '@/client/ui';

/** Phrases common in rental scams: we warn, never block. */
const SCAM_HINTS = /(wire|western union|zelle|venmo|cash ?app|gift ?card|bitcoin|crypto|deposit before|send (the )?money|out of (the )?country|keys? by mail)/i;

export default function Chat() {
  const { id: matchId } = useParams<{ id: string }>();
  const backend = useBackend();
  const { profile: me } = useApp();
  const router = useRouter();
  const [other, setOther] = useState<Profile | null>(null);
  const [photo, setPhoto] = useState<string | undefined>();
  const [ended, setEnded] = useState(false);
  const [msgs, setMsgs] = useState<Message[] | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [needsId, setNeedsId] = useState(false);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);
  const [typing, setTyping] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  const scroll = () => setTimeout(() => bottom.current?.scrollIntoView({ behavior: 'smooth' }), 30);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    (async () => {
      const m = await backend.getMatch(matchId);
      if (!m) { setMsgs([]); return; }
      const [o, ph, history, requireId] = await Promise.all([
        backend.getProfile(m.otherId), backend.photos([m.otherId]), backend.messages(matchId), backend.requireIdToMessage(),
      ]);
      if (!alive) return;
      setOther(o); setEnded(m.ended);
      setPhoto(ph[m.otherId]?.find((x) => x.kind === 'profile')?.url);
      // Keep messages that arrived over realtime while the history loaded (they're newer than the snapshot).
      setMsgs((cur) => {
        const seen = new Set(history.map((x) => x.id));
        return [...history, ...(cur ?? []).filter((x) => !seen.has(x.id))];
      });
      setNeedsId(requireId && !me.id_verified);
      backend.markRead(matchId); scroll();
    })();
    const off = backend.subscribeMessages(matchId, (m) => {
      setMsgs((cur) => (cur ?? []).some((x) => x.id === m.id) ? cur : [...(cur ?? []), m]);
      if (m.sender !== me.id) { setTyping(false); backend.markRead(matchId); }
      scroll();
    });
    return () => { alive = false; off(); };
  }, [backend, matchId, me]);

  const send = useCallback(async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      const m = await backend.sendMessage(matchId, body);
      setText('');
      setMsgs((cur) => (cur ?? []).some((x) => x.id === m.id) ? cur : [...(cur ?? []), m]);
      if (backend.mode === 'demo') setTimeout(() => setTyping(true), 500);
      scroll();
    } catch (x) { setToast(friendlyError(x)); }
    finally { setSending(false); }
  }, [backend, matchId, text]);

  if (msgs === null) return <div className="nm-scroll"><div className="nm-empty"><span className="nm-spinner" /></div></div>;
  if (!other) return <div className="nm-scroll"><p className="nm-sub">This conversation isn’t available.</p><Button kind="ghost" onClick={() => router.push('/app/matches')}>Back to matches</Button></div>;

  const scammy = msgs.some((m) => m.sender !== me?.id && SCAM_HINTS.test(m.body));

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative' }}>
      <div className="nm-chat-head">
        <button className="nm-back" style={{ margin: 0 }} onClick={() => router.push('/app/matches')} aria-label="Back"><Icon name="back" size={26} /></button>
        <div className="nm-avatar"><Photo url={photo} id={other.id} name={other.display_name} /></div>
        <button style={{ flex: 1, textAlign: 'left', background: 'none', border: 0, cursor: 'pointer', padding: 0, font: 'inherit', color: 'inherit' }}
          onClick={() => router.push(`/app/profile/${other.id}`)}>
          <h3>{other.display_name}</h3>
          <small>{other.id_verified ? 'ID verified' : 'Phone verified'} · View profile</small>
        </button>
        <button className="nm-back" style={{ margin: 0 }} aria-label="More options" onClick={() => setMenu(!menu)}><Icon name="more" size={24} /></button>
      </div>
      {menu && (
        <div className="nm-menu" onMouseLeave={() => setMenu(false)}>
          <button onClick={() => { setMenu(false); setReport(true); }}>Report or block</button>
          <button onClick={async () => {
            setMenu(false);
            if (window.confirm(`Unmatch ${other.display_name}? You won’t be able to message each other.`)) { await backend.endMatch(matchId); router.push('/app/matches'); }
          }}>Unmatch</button>
        </div>
      )}

      <div className="nm-msgs">
        <Banner>Stay safe: video call first, see the place in person, and never send a deposit or ID photos before you’ve seen the room and signed a lease.</Banner>
        {scammy && <Banner tone="warn" icon="warn">This chat mentions payment methods often used in rental scams. Don’t pay anyone you haven’t met, and report them if something feels off.</Banner>}
        {msgs.length === 0 && <p className="nm-muted" style={{ textAlign: 'center' }}>You matched! Say hi to {other.display_name}.</p>}
        {msgs.map((m) => {
          const mine = m.sender === me?.id;
          return (
            <div key={m.id} className={`nm-msg ${mine ? 'mine' : ''}`}>
              <span className="nm-bubble">{m.body}</span>
              <time>{new Date(m.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}{mine && m.read_at ? ' · Read' : ''}</time>
            </div>
          );
        })}
        {typing && <div className="nm-typing">{other.display_name} is typing…</div>}
        <div ref={bottom} />
      </div>

      {ended ? (
        <p className="nm-muted" style={{ textAlign: 'center', padding: 16 }}>This match has ended.</p>
      ) : needsId ? (
        <div style={{ padding: 16, borderTop: '1px solid var(--line)' }}>
          <p style={{ textAlign: 'center', margin: '0 0 10px' }}>Verify your ID to start messaging. It takes about two minutes.</p>
          <Button onClick={() => router.push('/app/verify')}><Icon name="id" /> Verify my ID</Button>
        </div>
      ) : (
        <form className="nm-compose" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <textarea className="nm-input" rows={1} placeholder="Message" maxLength={2000} value={text} aria-label="Message"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <button className="nm-send" type="submit" disabled={sending || !text.trim()} aria-label="Send"><Icon name="send" size={20} /></button>
        </form>
      )}

      <ReportDialog open={report} backend={backend} targetId={other.id} name={other.display_name} onClose={() => setReport(false)}
        onDone={(msg) => { setReport(false); setToast(msg); setTimeout(() => router.push('/app/matches'), 1200); }} />
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}
