'use client';
import { useEffect, useState, type ReactNode } from 'react';
import type { Profile } from '@nestmate/shared';
import { REPORT_REASONS } from '@nestmate/shared';
import type { Backend } from './backend';
import { friendlyError } from './backend';

export function placeholderColor(id: string): string {
  const palette = ['#2E5B4F', '#7A5C3E', '#4F6D7A', '#8C4F5B', '#5B6B3A', '#3E4E7A'];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}
export const money = (n?: number | null) => (n == null ? '—' : `$${n.toLocaleString()}`);
export function formatDate(d?: string | null) {
  if (!d) return '—';
  const date = new Date(`${d}T00:00:00`);
  return Number.isNaN(date.getTime()) ? d : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function Icon({ name, size = 18 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
  );
}
const ICONS = {
  heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />,
  x: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  info: <><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" /></>,
  shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />,
  mail: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></>,
  id: <><rect x="2" y="5" width="20" height="14" rx="2" /><circle cx="8" cy="12" r="2" /><path d="M14 10h4" /><path d="M14 14h4" /></>,
  check: <path d="M20 6 9 17l-5-5" />,
  cash: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2" /></>,
  pin: <><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z" /><circle cx="12" cy="10" r="3" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4" /><path d="M8 2v4" /><path d="M3 10h18" /></>,
  cards: <><rect x="3" y="3" width="14" height="18" rx="2" /><path d="M21 7v12a2 2 0 0 1-2 2" /></>,
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  back: <path d="m15 18-6-6 6-6" />,
  send: <><path d="m22 2-7 20-4-9-9-4z" /><path d="M22 2 11 13" /></>,
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  alert: <><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></>,
  warn: <><path d="m10.3 3.9-8.2 14a2 2 0 0 0 1.7 3h16.4a2 2 0 0 0 1.7-3l-8.2-14a2 2 0 0 0-3.4 0z" /><path d="M12 9v4" /><path d="M12 17h.01" /></>,
  lock: <><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
  key: <><circle cx="7.5" cy="15.5" r="5.5" /><path d="m21 2-9.6 9.6" /><path d="m15.5 7.5 3 3L22 7l-3-3" /></>,
  search: <><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>,
  more: <><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></>,
};

export function Button({ children, kind = 'primary', loading, className = '', ...props }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'ghost' | 'danger' | 'coral'; loading?: boolean }) {
  return (
    <button {...props} disabled={props.disabled || loading} className={`nm-btn nm-btn-${kind} ${className}`}>
      {loading ? <span className="nm-spinner" aria-label="Loading" /> : children}
    </button>
  );
}

export function Field({ label, hint, error, textarea, ...props }:
  React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; textarea?: boolean }) {
  return (
    <label className="nm-field">
      <span className="nm-label">{label}</span>
      {textarea
        ? <textarea {...(props as unknown as React.TextareaHTMLAttributes<HTMLTextAreaElement>)} className={`nm-input ${error ? 'nm-input-err' : ''}`} rows={4} />
        : <input {...props} className={`nm-input ${error ? 'nm-input-err' : ''}`} />}
      {error ? <span className="nm-error">{error}</span> : hint ? <span className="nm-hint">{hint}</span> : null}
    </label>
  );
}

export function Chips<T extends string>({ label, options, value, onChange, multi, max }: {
  label?: string; options: readonly T[]; value: T | T[] | null | undefined; onChange: (v: never) => void; multi?: boolean; max?: number;
}) {
  const on = (o: T) => (multi ? ((value as T[]) ?? []).includes(o) : value === o);
  return (
    <div className="nm-field" role="group" aria-label={label}>
      {label && <span className="nm-label">{label}</span>}
      <div className="nm-chips">
        {options.map((o) => (
          <button type="button" key={o} className={`nm-chip ${on(o) ? 'on' : ''}`} aria-pressed={on(o)}
            onClick={() => {
              if (!multi) return (onChange as (v: T | null) => void)(on(o) ? null : o);
              const cur = ((value as T[]) ?? []).slice();
              if (on(o)) (onChange as (v: T[]) => void)(cur.filter((x) => x !== o));
              else if (!max || cur.length < max) (onChange as (v: T[]) => void)([...cur, o]);
            }}>{o}</button>
        ))}
      </div>
    </div>
  );
}

export function Scale({ label, value, onChange, low, high }: { label: string; value: number | null | undefined; onChange: (n: number) => void; low: string; high: string }) {
  return (
    <div className="nm-field">
      <span className="nm-label">{label}</span>
      <div className="nm-scale">
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} className={`nm-chip ${value === n ? 'on' : ''}`} aria-pressed={value === n} onClick={() => onChange(n)}>{n}</button>
        ))}
      </div>
      <div className="nm-scale-legend"><span>{low}</span><span>{high}</span></div>
    </div>
  );
}

export function YesNo({ label, value, onChange }: { label: string; value: boolean | null | undefined; onChange: (v: boolean) => void }) {
  return <Chips label={label} options={['Yes', 'No'] as const} value={value == null ? null : value ? 'Yes' : 'No'}
    onChange={((v: 'Yes' | 'No' | null) => onChange(v === 'Yes')) as never} />;
}

export function Banner({ children, tone = 'info', icon = 'shield' }: { children: ReactNode; tone?: 'info' | 'warn'; icon?: keyof typeof ICONS }) {
  return <div className={`nm-banner ${tone}`}><Icon name={icon} /><div>{children}</div></div>;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`nm-card ${className}`}>{children}</section>;
}

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return <div className="nm-info"><span>{label}</span><strong>{value}</strong></div>;
}

export function Photo({ url, id, name, className = '' }: { url?: string; id: string; name: string; className?: string }) {
  if (url) return <img src={url} alt={name ? `Photo of ${name}` : 'Photo'} className={`nm-photo ${className}`} />;
  const initials = name.split(/\s+/).map((s) => s[0]).join('').slice(0, 2).toUpperCase() || '?';
  return <div className={`nm-photo nm-photo-ph ${className}`} style={{ background: placeholderColor(id) }}><span>{initials}</span></div>;
}

type Trust = Pick<Profile, 'email_verified' | 'phone_verified' | 'id_verified'>;
export function TrustBadge({ p }: { p: Trust }) {
  return p.id_verified
    ? <span className="nm-badge id"><Icon name="shield" size={13} /> ID verified</span>
    : <span className="nm-badge"><Icon name="phone" size={13} /> Phone verified</span>;
}
export function TrustChecklist({ p }: { p: Trust }) {
  const rows: [boolean, string, keyof typeof ICONS][] = [
    [p.email_verified, 'Email confirmed', 'mail'],
    [p.phone_verified, 'Phone number confirmed', 'phone'],
    [p.id_verified, 'Government ID + live selfie match', 'id'],
  ];
  return (
    <ul className="nm-checklist">
      {rows.map(([ok, label, icon]) => (
        <li key={label} className={ok ? 'ok' : ''}><Icon name={icon} /> <span>{label}</span> {ok ? <Icon name="check" /> : <span className="nm-dot" />}</li>
      ))}
    </ul>
  );
}

export function Modal({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  if (!open) return null;
  return (
    <div className="nm-modal-bg" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="nm-modal" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

/** Report and/or block. */
export function ReportDialog({ open, onClose, onDone, backend, targetId, name }: {
  open: boolean; onClose: () => void; onDone: (msg: string) => void; backend: Backend; targetId: string; name: string;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go(report: boolean) {
    if (report && !reason) return setErr('Choose what happened so our team can review it.');
    setBusy(true); setErr('');
    try {
      if (report) await backend.report(targetId, reason!, details.trim() || null);
      await backend.block(targetId);
      onDone(report ? `Thanks. ${name} is blocked and our team will review your report.` : `${name} is blocked.`);
    } catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} label={`Report or block ${name}`}>
      <h2 className="nm-h2">Report or block {name}</h2>
      <p className="nm-muted">Reports are confidential: {name} won’t know who reported them. If you’re in danger, contact local emergency services.</p>
      <div className="nm-reasons">
        {REPORT_REASONS.map((r) => (
          <button type="button" key={r.value} className={`nm-reason ${reason === r.value ? 'on' : ''}`} onClick={() => setReason(r.value)}>{r.label}</button>
        ))}
      </div>
      <Field label="Details (optional)" textarea value={details} maxLength={1000}
        onChange={(e) => setDetails(e.target.value)} placeholder="e.g. asked for a deposit before showing the room" />
      {err && <p className="nm-error">{err}</p>}
      <div className="nm-stack">
        <Button kind="danger" loading={busy} onClick={() => go(true)}>Report and block</Button>
        <Button kind="ghost" disabled={busy} onClick={() => go(false)}>Just block</Button>
        <Button kind="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}

export function Toast({ text, onDone }: { text: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [text, onDone]);
  if (!text) return null;
  return <div className="nm-toast" role="status">{text}</div>;
}
