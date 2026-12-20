import type { ListingMode, MatchRow, Message, Profile, ProfileInput } from '../types';

export interface SessionInfo {
  userId: string;
  email: string | null;
  phone: string | null;
}

export interface PhotoItem {
  id: string;
  owner: string;
  kind: 'profile' | 'room';
  url?: string;
}

export interface MatchInfo {
  id: string;
  otherId: string;
  ended: boolean;
}

/**
 * Everything the web app needs from a backend. Two implementations:
 *  - LiveBackend: Supabase (RLS-enforced) + the Next.js API — web and mobile share one database
 *  - DemoBackend: on-device sample data, for demos with zero setup
 * Both apps (Next.js web and Expo mobile) use these same classes.
 */
export interface Backend {
  readonly mode: 'demo' | 'live';

  getSession(): Promise<SessionInfo | null>;
  onAuthChange(cb: () => void): () => void;
  /** captchaToken: Cloudflare Turnstile token when CAPTCHA is enabled in Supabase Auth. */
  sendEmailCode(email: string, captchaToken?: string): Promise<void>;
  verifyEmailCode(email: string, code: string): Promise<void>;
  sendPhoneCode(phone: string): Promise<void>;
  verifyPhoneCode(phone: string, code: string): Promise<void>;
  signOut(everywhere?: boolean): Promise<void>;
  deleteAccount(): Promise<void>;

  getMyProfile(): Promise<Profile | null>;
  saveProfile(input: Partial<ProfileInput>, isNew: boolean): Promise<void>;
  setPaused(paused: boolean): Promise<void>;
  setNotifyMessages(on: boolean): Promise<void>;
  registerPushToken(token: string, platform: 'ios' | 'android'): Promise<void>;
  getProfile(id: string): Promise<Profile | null>;
  getCandidates(mode: ListingMode, idVerifiedOnly: boolean): Promise<Profile[]>;

  photos(ids: string[]): Promise<Record<string, PhotoItem[]>>;
  /** JPEG bytes (already resized and EXIF-stripped by the caller). */
  uploadPhoto(data: Blob | ArrayBuffer, kind: 'profile' | 'room', position: number): Promise<void>;
  deletePhoto(photo: PhotoItem): Promise<void>;

  like(id: string): Promise<string | null>;
  pass(id: string): Promise<void>;
  myMatches(): Promise<MatchRow[]>;
  getMatch(matchId: string): Promise<MatchInfo | null>;
  endMatch(matchId: string): Promise<void>;
  messages(matchId: string): Promise<Message[]>;
  sendMessage(matchId: string, body: string): Promise<Message>;
  subscribeMessages(matchId: string, cb: (m: Message) => void): () => void;
  subscribeInbox(cb: () => void): () => void;
  markRead(matchId: string): Promise<void>;
  requireIdToMessage(): Promise<boolean>;

  report(target: string, reason: string, details: string | null): Promise<void>;
  block(target: string): Promise<void>;
  blocks(): Promise<{ blocked: string; created_at: string }[]>;
  unblock(target: string): Promise<void>;

  idCheckStatus(): Promise<string | null>;
  /** Live: returns the Stripe hosted URL to redirect to. Demo: completes the check. */
  startIdCheck(returnTo: 'web' | 'app'): Promise<{ url?: string; done?: boolean }>;
}

export function friendlyError(e: unknown): string {
  const err = e as { message?: string; code?: string } | null;
  if (!err) return 'Something went wrong.';
  if (err.code === 'P0001' && err.message) return err.message;
  if (err.code === '23514') return 'Some details are out of range. Please check your entries.';
  if (err.code === '42501' || /row-level security/i.test(err.message ?? '')) return 'You are not allowed to do that.';
  if (/failed to fetch|network/i.test(err.message ?? '')) return 'No connection. Check your internet and try again.';
  return err.message ?? 'Something went wrong.';
}

/** Key-value storage: localStorage on web, AsyncStorage on mobile. */
export interface KVStorage {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}
