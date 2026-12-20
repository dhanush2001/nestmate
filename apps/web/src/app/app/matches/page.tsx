'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { MatchRow, Profile } from '@nestmate/shared';
import { useApp, useBackend } from '@/client/AppContext';
import { Photo, TrustBadge } from '@/client/ui';

type Row = MatchRow & { other: Profile; photo?: string };

function ago(iso: string | null) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export default function Matches() {
  const backend = useBackend();
  const { profile } = useApp();
  const [rows, setRows] = useState<Row[] | null>(null);

  const load = useCallback(async () => {
    const list = (await backend.myMatches()).filter((m) => !m.ended_at);
    const ids = list.map((m) => m.other_id);
    const [people, photos] = await Promise.all([Promise.all(ids.map((i) => backend.getProfile(i))), backend.photos(ids)]);
    const byId = Object.fromEntries(people.filter(Boolean).map((p) => [p!.id, p!]));
    setRows(list.filter((m) => byId[m.other_id]).map((m) => ({
      ...m, other: byId[m.other_id], photo: photos[m.other_id]?.find((x) => x.kind === 'profile')?.url,
    })));
  }, [backend]);
  useEffect(() => { load(); return backend.subscribeInbox(load); }, [backend, load]);

  return (
    <div className="nm-scroll">
      <h1 className="nm-h1">Matches</h1>
      <p className="nm-sub">People who liked you back. Only matches can message you.</p>
      {rows === null ? <div className="nm-empty"><span className="nm-spinner" /></div>
        : rows.length === 0 ? <p className="nm-muted">No matches yet. Like people in Discover; when they like you back, they’ll show up here.</p>
        : rows.map((r) => (
          <Link key={r.match_id} href={`/app/chat/${r.match_id}`} className="nm-match">
            <div className="nm-avatar"><Photo url={r.photo} id={r.other.id} name={r.other.display_name} /></div>
            <div className="nm-grow" style={{ minWidth: 0 }}>
              <h4>{r.other.display_name}{r.other.id_verified && <TrustBadge p={r.other} />}</h4>
              <p className={r.unread ? 'unread' : ''}>
                {r.last_body ? `${r.last_sender === profile?.id ? 'You: ' : ''}${r.last_body}` : 'New match. Say hi!'}
              </p>
            </div>
            <div className="nm-when">{ago(r.last_at ?? r.created_at)}{r.unread > 0 && <><br /><span className="nm-unread">{r.unread}</span></>}</div>
          </Link>
        ))}
    </div>
  );
}
