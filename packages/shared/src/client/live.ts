import type { SupabaseClient } from '@supabase/supabase-js';
import type { ListingMode, MatchRow, Message, Profile, ProfileInput } from '../types';
import type { Backend, MatchInfo, PhotoItem, SessionInfo } from './backend';

const BUCKET = 'photos';

function uuid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Real backend: Supabase with row-level security + the Next.js API.
 * The web app and the mobile app both use this class against the SAME project,
 * so profiles, matches and messages are shared across devices in real time.
 */
export class LiveBackend implements Backend {
  readonly mode = 'live' as const;
  private urlCache = new Map<string, { url: string; exp: number }>();
  private pushToken: string | null = null; // this device's Expo token, once registered

  /**
   * @param sb      a Supabase client configured for the platform's session storage
   * @param apiBase origin of the Next.js API ('' on web, e.g. https://app.vercel.app on mobile)
   */
  constructor(private sb: SupabaseClient, private apiBase: string) {}

  private async uid(): Promise<string> {
    const { data } = await this.sb.auth.getSession();
    if (!data.session) throw new Error('Please sign in again.');
    return data.session.user.id;
  }

  private async api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const { data } = await this.sb.auth.getSession();
    const res = await fetch(`${this.apiBase}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}`, ...(init.headers ?? {}) },
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 429) throw new Error('Too many attempts. Please try again later.');
    if (!res.ok) throw new Error((body as { error?: string }).error ?? `Request failed (${res.status})`);
    return body as T;
  }

  async getSession(): Promise<SessionInfo | null> {
    const { data } = await this.sb.auth.getSession();
    const u = data.session?.user;
    return u ? { userId: u.id, email: u.email ?? null, phone: u.phone || null } : null;
  }
  onAuthChange(cb: () => void) {
    const { data } = this.sb.auth.onAuthStateChange(() => setTimeout(cb, 0));
    return () => data.subscription.unsubscribe();
  }
  async sendEmailCode(email: string, captchaToken?: string) {
    const { error } = await this.sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, captchaToken } });
    if (error) throw error;
  }
  async verifyEmailCode(email: string, token: string) {
    const { error } = await this.sb.auth.verifyOtp({ email, token, type: 'email' });
    if (error) throw new Error('That code is wrong or expired.');
  }
  async sendPhoneCode(phone: string) {
    const { error } = await this.sb.auth.updateUser({ phone });
    if (error) throw error;
  }
  async verifyPhoneCode(phone: string, token: string) {
    const { error } = await this.sb.auth.verifyOtp({ phone, token, type: 'phone_change' });
    if (error) throw new Error('That code is wrong or expired.');
    await this.sb.auth.refreshSession();
  }
  async signOut(everywhere = false) {
    // Stop this device (or, signing out everywhere, every device) receiving this account's
    // notifications. Done first, while the session can still pass the delete policy.
    try {
      const uid = await this.uid();
      if (everywhere) await this.sb.from('push_tokens').delete().eq('user_id', uid);
      else if (this.pushToken) await this.sb.from('push_tokens').delete().eq('token', this.pushToken);
    } catch { /* signing out must still work offline */ }
    this.pushToken = null;
    await this.sb.auth.signOut({ scope: everywhere ? 'global' : 'local' });
  }
  async deleteAccount() {
    await this.api('/api/account', { method: 'DELETE', body: JSON.stringify({ confirm: 'DELETE' }) });
    await this.sb.auth.signOut({ scope: 'local' });
  }

  async getMyProfile() {
    const s = await this.getSession();
    if (!s) return null;
    const { data } = await this.sb.from('profiles').select('*').eq('id', s.userId).maybeSingle();
    return (data as Profile) ?? null;
  }
  async saveProfile(input: Partial<ProfileInput>, isNew: boolean) {
    const id = await this.uid();
    const { id: _ignored, ...body } = input as Record<string, unknown>;
    const { error } = isNew
      ? await this.sb.from('profiles').insert({ id, ...body })
      : await this.sb.from('profiles').update(body).eq('id', id);
    if (error) throw error;
  }
  async setPaused(paused: boolean) {
    const { error } = await this.sb.rpc('set_profile_paused', { paused });
    if (error) throw error;
  }
  async setNotifyMessages(on: boolean) {
    const id = await this.uid();
    const { error } = await this.sb.from('profiles').update({ notify_messages: on }).eq('id', id);
    if (error) throw error;
  }
  async registerPushToken(token: string, platform: 'ios' | 'android') {
    const { error } = await this.sb.rpc('register_push_token', { p_token: token, p_platform: platform });
    if (error) throw error;
    this.pushToken = token;
  }
  async getProfile(id: string) {
    const { data } = await this.sb.from('profiles').select('*').eq('id', id).maybeSingle();
    return (data as Profile) ?? null;
  }
  async getCandidates(mode: ListingMode, idOnly: boolean) {
    const { data, error } = await this.sb.rpc('get_candidates', { p_mode: mode, p_id_verified_only: idOnly, p_limit: 50 });
    if (error) throw error;
    return (data ?? []) as Profile[];
  }

  async photos(ids: string[]) {
    if (!ids.length) return {};
    const { data } = await this.sb.from('photos').select('id, owner, kind, storage_path, position').in('owner', ids).order('position');
    const rows = (data ?? []) as { id: string; owner: string; kind: 'profile' | 'room'; storage_path: string }[];
    const now = Date.now();
    const missing = rows.map((r) => r.storage_path).filter((p) => !this.urlCache.has(p) || this.urlCache.get(p)!.exp < now);
    if (missing.length) {
      const { data: signed } = await this.sb.storage.from(BUCKET).createSignedUrls(missing, 3600);
      for (const s of signed ?? []) if (s.signedUrl && s.path) this.urlCache.set(s.path, { url: s.signedUrl, exp: now + 50 * 60_000 });
    }
    const out: Record<string, PhotoItem[]> = {};
    for (const r of rows) {
      (out[r.owner] ??= []).push({ id: r.id, owner: r.owner, kind: r.kind, url: this.urlCache.get(r.storage_path)?.url });
    }
    return out;
  }
  async uploadPhoto(data: Blob | ArrayBuffer, kind: 'profile' | 'room', position: number) {
    const uid = await this.uid();
    const size = data instanceof ArrayBuffer ? data.byteLength : data.size;
    if (size > 5 * 1024 * 1024) throw new Error('That photo is too large.');
    const path = `${uid}/${uuid()}.jpg`;
    const { error: upErr } = await this.sb.storage.from(BUCKET).upload(path, data, { contentType: 'image/jpeg', upsert: false });
    if (upErr) throw upErr;
    const { error } = await this.sb.from('photos').insert({ owner: uid, kind, storage_path: path, position });
    if (error) { await this.sb.storage.from(BUCKET).remove([path]); throw error; }
  }
  async deletePhoto(photo: PhotoItem) {
    const { data } = await this.sb.from('photos').select('storage_path').eq('id', photo.id).maybeSingle();
    const { error } = await this.sb.from('photos').delete().eq('id', photo.id);
    if (error) throw error;
    if (data?.storage_path) await this.sb.storage.from(BUCKET).remove([data.storage_path]);
  }

  async like(id: string) {
    const { data, error } = await this.sb.rpc('like_profile', { target: id });
    if (error) throw error;
    return (data as string) ?? null;
  }
  async pass(id: string) {
    const uid = await this.uid();
    const { error } = await this.sb.from('passes').insert({ passer: uid, passed: id });
    if (error && error.code !== '23505') throw error;
  }
  async myMatches() {
    const { data } = await this.sb.rpc('my_matches');
    return (data ?? []) as MatchRow[];
  }
  async getMatch(matchId: string): Promise<MatchInfo | null> {
    const uid = await this.uid();
    const { data } = await this.sb.from('matches').select('*').eq('id', matchId).maybeSingle();
    if (!data) return null;
    return { id: data.id, otherId: data.user_a === uid ? data.user_b : data.user_a, ended: !!data.ended_at };
  }
  async endMatch(matchId: string) {
    await this.sb.rpc('end_match', { mid: matchId });
  }
  async messages(matchId: string) {
    // The newest 500, oldest first. Sorting ascending before the limit would return the first 500 ever sent.
    const { data } = await this.sb.from('messages').select('*').eq('match_id', matchId)
      .order('created_at', { ascending: false }).limit(500);
    return ((data ?? []) as Message[]).reverse();
  }
  async sendMessage(matchId: string, body: string) {
    const uid = await this.uid();
    const { data, error } = await this.sb.from('messages').insert({ match_id: matchId, sender: uid, body }).select().single();
    if (error) throw error;
    return data as Message;
  }
  subscribeMessages(matchId: string, cb: (m: Message) => void) {
    const ch = this.sb.channel(`chat:${matchId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${matchId}` },
        (p) => cb(p.new as Message))
      .subscribe();
    return () => { this.sb.removeChannel(ch); };
  }
  subscribeInbox(cb: () => void) {
    const ch = this.sb.channel(`inbox:${uuid()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'matches' }, cb)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, cb)
      .subscribe();
    return () => { this.sb.removeChannel(ch); };
  }
  async markRead(matchId: string) {
    const uid = await this.uid();
    await this.sb.from('messages').update({ read_at: new Date().toISOString() })
      .eq('match_id', matchId).neq('sender', uid).is('read_at', null);
  }
  async requireIdToMessage() {
    const { data } = await this.sb.from('app_settings').select('require_id_to_message').maybeSingle();
    return !!data?.require_id_to_message;
  }

  async report(target: string, reason: string, details: string | null) {
    const { error } = await this.sb.from('reports').insert({ reported: target, reason, details });
    if (error) throw error;
  }
  async block(target: string) {
    const uid = await this.uid();
    const { error } = await this.sb.from('blocks').insert({ blocker: uid, blocked: target });
    if (error && error.code !== '23505') throw error;
  }
  async blocks() {
    const { data } = await this.sb.from('blocks').select('blocked, created_at').order('created_at', { ascending: false });
    return data ?? [];
  }
  async unblock(target: string) {
    await this.sb.from('blocks').delete().eq('blocked', target);
  }

  async idCheckStatus() {
    const uid = await this.uid();
    // Our own row only: staff with identity.read can see every row through RLS.
    const { data } = await this.sb.from('identity_verifications').select('status').eq('user_id', uid).maybeSingle();
    return data?.status ?? null;
  }
  async startIdCheck(returnTo: 'web' | 'app') {
    const res = await this.api<{ status: string; url?: string }>('/api/identity/session', {
      method: 'POST', body: JSON.stringify({ returnTo }),
    });
    return { url: res.url };
  }
}
