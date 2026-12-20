import type { ListingMode, MatchRow, Message, Profile, ProfileInput } from '../types';
import type { Backend, KVStorage, MatchInfo, PhotoItem, SessionInfo } from './backend';
import { seedProfiles } from './seed';

/**
 * Demo backend: runs on the device (localStorage on web, AsyncStorage on
 * mobile) with sample people who like you back and reply. Any 6-digit code
 * works for sign-in. Nothing leaves the device. Reset from Settings.
 */

const KEY = 'nestmate-demo-v1';

type DemoPerson = Profile & { likesYou: boolean; replies: string[] };

interface State {
  session: SessionInfo | null;
  me: Profile | null;
  people: Record<string, DemoPerson>;
  likes: string[];
  passes: string[];
  matches: { id: string; other: string; created_at: string; ended_at: string | null }[];
  messages: Record<string, Message[]>;
  blocks: { blocked: string; created_at: string }[];
  reports: { target: string; reason: string; details: string | null; at: string }[];
  photos: PhotoItem[];
  idStatus: string | null;
  seq: number;
}

function fresh(): State {
  const people: Record<string, DemoPerson> = {};
  for (const p of seedProfiles()) people[p.id] = p;
  return {
    session: null, me: null, people, likes: [], passes: [], matches: [], messages: {},
    blocks: [], reports: [], photos: [], idStatus: null, seq: 1,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class DemoBackend implements Backend {
  readonly mode = 'demo' as const;
  private s: State;
  private authListeners = new Set<() => void>();
  private msgListeners = new Map<string, Set<(m: Message) => void>>();
  private inboxListeners = new Set<() => void>();

  private constructor(private storage: KVStorage, state: State) { this.s = state; }

  static async create(storage: KVStorage): Promise<DemoBackend> {
    let state = fresh();
    try {
      const raw = await storage.getItem(KEY);
      if (raw) state = { ...fresh(), ...JSON.parse(raw) };
    } catch { /* private mode or corrupted: start fresh */ }
    return new DemoBackend(storage, state);
  }

  private save() {
    const write = async () => {
      try {
        await this.storage.setItem(KEY, JSON.stringify(this.s));
      } catch {
        // Quota exceeded (usually photos): drop the oldest uploaded photo and retry once.
        if (this.s.photos.length) {
          this.s.photos.shift();
          try { await this.storage.setItem(KEY, JSON.stringify(this.s)); } catch { /* give up silently */ }
        }
      }
    };
    void write();
  }
  private emitAuth() { this.authListeners.forEach((f) => f()); }
  private emitInbox() { this.inboxListeners.forEach((f) => f()); }
  private id(prefix: string) { this.s.seq += 1; return `${prefix}-${Date.now().toString(36)}-${this.s.seq}`; }
  private meId() { if (!this.s.session) throw new Error('Please sign in again.'); return this.s.session.userId; }
  private blocked(id: string) { return this.s.blocks.some((b) => b.blocked === id); }

  /** Wipes the demo back to its starting state. */
  reset() {
    try { void this.storage.removeItem(KEY); } catch { /* ignore */ }
    this.s = fresh();
    this.emitAuth();
  }

  // ----- auth -----
  async getSession() { return this.s.session; }
  onAuthChange(cb: () => void) { this.authListeners.add(cb); return () => { this.authListeners.delete(cb); }; }
  async sendEmailCode() { await sleep(400); }
  async verifyEmailCode(email: string, code: string) {
    await sleep(300);
    if (!/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code.');
    this.s.session = { userId: 'demo-you', email, phone: this.s.session?.phone ?? null };
    if (this.s.me) this.s.me = { ...this.s.me, email_verified: true };
    this.save(); this.emitAuth();
  }
  async sendPhoneCode(phone: string) {
    await sleep(400);
    if (this.s.session) this.s.session = { ...this.s.session, phone };
    this.save();
  }
  async verifyPhoneCode(_phone: string, code: string) {
    await sleep(300);
    if (!/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code.');
    if (this.s.me) this.s.me = { ...this.s.me, phone_verified: true };
    this.save(); this.emitAuth();
  }
  async signOut() { this.s.session = null; this.save(); this.emitAuth(); }
  async deleteAccount() { this.reset(); }

  // ----- profiles -----
  async getMyProfile() { return this.s.session ? this.s.me : null; }
  async saveProfile(input: Partial<ProfileInput>, isNew: boolean) {
    await sleep(200);
    const now = new Date().toISOString();
    const prev = this.s.me;
    this.s.me = {
      ...(prev ?? {}),
      ...input,
      id: this.meId(),
      email_verified: true,
      phone_verified: prev?.phone_verified ?? false,
      id_verified: prev?.id_verified ?? false,
      id_verified_at: prev?.id_verified_at ?? null,
      status: prev?.status ?? 'active',
      created_at: isNew ? now : prev?.created_at ?? now,
      updated_at: now,
    } as Profile;
    this.save(); this.emitAuth();
  }
  async setPaused(paused: boolean) {
    if (this.s.me) this.s.me = { ...this.s.me, status: paused ? 'paused' : 'active' };
    this.save(); this.emitAuth();
  }
  async setNotifyMessages(on: boolean) {
    if (this.s.me) this.s.me = { ...this.s.me, notify_messages: on };
    this.save(); this.emitAuth();
  }
  async registerPushToken() { /* demo: notifications are local only */ }
  async getProfile(id: string) {
    if (id === this.s.session?.userId) return this.s.me;
    const p = this.s.people[id];
    return p && !this.blocked(id) ? p : null;
  }
  async getCandidates(mode: ListingMode, idOnly: boolean) {
    await sleep(250);
    const me = this.s.me;
    if (!me) return [];
    const genderOk = (pref: string, g: string) =>
      pref === 'Anyone' || (pref === 'Women' && g === 'Woman') || (pref === 'Men' && g === 'Man') || (pref === 'Non-binary' && g === 'Non-binary');
    const matched = new Set(this.s.matches.map((m) => m.other));
    return Object.values(this.s.people).filter((t) =>
      t.mode === mode && t.status === 'active' && (!idOnly || t.id_verified)
      && genderOk(me.pref_gender, t.gender) && genderOk(t.pref_gender, me.gender)
      && t.age >= me.pref_age_min && t.age <= me.pref_age_max
      && me.age >= t.pref_age_min && me.age <= t.pref_age_max
      && !this.s.likes.includes(t.id) && !this.s.passes.includes(t.id)
      && !matched.has(t.id) && !this.blocked(t.id));
  }

  // ----- photos (stored as small data URLs) -----
  async photos(ids: string[]) {
    const out: Record<string, PhotoItem[]> = {};
    for (const p of this.s.photos) if (ids.includes(p.owner)) (out[p.owner] ??= []).push(p);
    return out;
  }
  async uploadPhoto(data: Blob | ArrayBuffer, kind: 'profile' | 'room') {
    const buf = data instanceof ArrayBuffer ? data : await data.arrayBuffer();
    if (buf.byteLength > 400 * 1024) throw new Error('Demo mode keeps photos small. Try a smaller image.');
    const url = `data:image/jpeg;base64,${toBase64(new Uint8Array(buf))}`;
    this.s.photos.push({ id: this.id('ph'), owner: this.meId(), kind, url });
    this.save();
  }
  async deletePhoto(photo: PhotoItem) {
    this.s.photos = this.s.photos.filter((p) => p.id !== photo.id);
    this.save();
  }

  // ----- likes & matches -----
  async like(id: string) {
    await sleep(200);
    if (!this.s.likes.includes(id)) this.s.likes.push(id);
    const p = this.s.people[id];
    let matchId: string | null = null;
    if (p?.likesYou) {
      const existing = this.s.matches.find((m) => m.other === id);
      matchId = existing?.id ?? this.id('match');
      if (!existing) this.s.matches.push({ id: matchId, other: id, created_at: new Date().toISOString(), ended_at: null });
    }
    this.save();
    if (matchId) this.emitInbox();
    return matchId;
  }
  async pass(id: string) {
    if (!this.s.passes.includes(id)) this.s.passes.push(id);
    this.save();
  }
  async myMatches(): Promise<MatchRow[]> {
    const me = this.s.session?.userId;
    return this.s.matches
      .filter((m) => !this.blocked(m.other))
      .map((m) => {
        const msgs = this.s.messages[m.id] ?? [];
        const last = msgs[msgs.length - 1];
        return {
          match_id: m.id, other_id: m.other, created_at: m.created_at, ended_at: m.ended_at,
          last_body: last?.body ?? null, last_at: last?.created_at ?? null, last_sender: last?.sender ?? null,
          unread: msgs.filter((x) => x.sender !== me && !x.read_at).length,
        };
      })
      .sort((a, b) => (b.last_at ?? b.created_at).localeCompare(a.last_at ?? a.created_at));
  }
  async getMatch(matchId: string): Promise<MatchInfo | null> {
    const m = this.s.matches.find((x) => x.id === matchId);
    return m ? { id: m.id, otherId: m.other, ended: !!m.ended_at } : null;
  }
  async endMatch(matchId: string) {
    const m = this.s.matches.find((x) => x.id === matchId);
    if (m) m.ended_at = new Date().toISOString();
    this.save(); this.emitInbox();
  }

  // ----- messages -----
  async messages(matchId: string) { return this.s.messages[matchId] ?? []; }
  private push(matchId: string, sender: string, body: string): Message {
    const msg: Message = {
      id: this.s.seq++, match_id: matchId, sender, body, created_at: new Date().toISOString(), read_at: null,
    };
    (this.s.messages[matchId] ??= []).push(msg);
    this.save();
    this.msgListeners.get(matchId)?.forEach((f) => f(msg));
    this.emitInbox();
    return msg;
  }
  async sendMessage(matchId: string, body: string) {
    const match = this.s.matches.find((m) => m.id === matchId);
    if (!match || match.ended_at) throw new Error('This match has ended.');
    const text = body.trim();
    if (!text || text.length > 2000) throw new Error('Messages must be 1–2000 characters.');
    const msg = this.push(matchId, this.meId(), text);
    // Simulated reply: the next line from this person's script.
    const person = this.s.people[match.other];
    const theirCount = (this.s.messages[matchId] ?? []).filter((m) => m.sender === match.other).length;
    const reply = person?.replies[theirCount];
    if (reply) {
      setTimeout(() => {
        const mine = this.s.messages[matchId] ?? [];
        const lastMine = [...mine].reverse().find((m) => m.sender !== match.other);
        if (lastMine) lastMine.read_at = new Date().toISOString();
        this.push(matchId, match.other, reply);
      }, 1400 + Math.random() * 1200);
    }
    return msg;
  }
  subscribeMessages(matchId: string, cb: (m: Message) => void) {
    if (!this.msgListeners.has(matchId)) this.msgListeners.set(matchId, new Set());
    this.msgListeners.get(matchId)!.add(cb);
    return () => { this.msgListeners.get(matchId)?.delete(cb); };
  }
  subscribeInbox(cb: () => void) { this.inboxListeners.add(cb); return () => { this.inboxListeners.delete(cb); }; }
  async markRead(matchId: string) {
    const me = this.s.session?.userId;
    let changed = false;
    for (const m of this.s.messages[matchId] ?? []) if (m.sender !== me && !m.read_at) { m.read_at = new Date().toISOString(); changed = true; }
    if (changed) { this.save(); this.emitInbox(); }
  }
  async requireIdToMessage() { return true; }

  // ----- safety -----
  async report(target: string, reason: string, details: string | null) {
    this.s.reports.push({ target, reason, details, at: new Date().toISOString() });
    this.save();
  }
  async block(target: string) {
    if (!this.blocked(target)) this.s.blocks.push({ blocked: target, created_at: new Date().toISOString() });
    for (const m of this.s.matches) if (m.other === target && !m.ended_at) m.ended_at = new Date().toISOString();
    this.s.likes = this.s.likes.filter((x) => x !== target);
    this.save(); this.emitInbox();
  }
  async blocks() { return this.s.blocks; }
  async unblock(target: string) { this.s.blocks = this.s.blocks.filter((b) => b.blocked !== target); this.save(); }

  // ----- ID check (simulated) -----
  async idCheckStatus() { return this.s.idStatus; }
  async startIdCheck() {
    await sleep(2500);
    this.s.idStatus = 'verified';
    if (this.s.me) this.s.me = { ...this.s.me, id_verified: true, id_verified_at: new Date().toISOString() };
    this.save(); this.emitAuth();
    return { done: true };
  }
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
