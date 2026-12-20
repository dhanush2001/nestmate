import type { Profile } from './types';
import { COOKING, DRINKING, GUESTS, NOISE, SLEEP, SMOKING, WFH } from './options';

type P = Partial<Profile>;

export interface Compatibility {
  /** 0–100 */
  score: number;
  good: string[];
  concerns: string[];
  dealbreakers: string[];
}

type Scale = 'sleep' | 'noise' | 'guests' | 'smoking' | 'drinking' | 'wfh' | 'cooking';

const ORDERED: Record<Scale, readonly string[]> = {
  sleep: SLEEP, noise: NOISE, guests: GUESTS, smoking: SMOKING,
  drinking: DRINKING, wfh: WFH, cooking: COOKING,
};

/** 1 = identical, 0 = opposite ends of the scale, null = unknown. */
function similarity(field: Scale, a?: string | null, b?: string | null): number | null {
  const scale = ORDERED[field];
  const i = a ? scale.indexOf(a) : -1;
  const j = b ? scale.indexOf(b) : -1;
  if (i < 0 || j < 0) return null;
  return 1 - Math.abs(i - j) / (scale.length - 1);
}

function daysBetween(a?: string | null, b?: string | null): number | null {
  if (!a || !b) return null;
  const d = Math.abs(new Date(a).getTime() - new Date(b).getTime());
  return Number.isFinite(d) ? d / 86_400_000 : null;
}

/** Which of `holder`'s dealbreakers does `other` trigger? */
export function triggeredDealbreakers(holder: P, other: P): string[] {
  const hits: string[] = [];
  for (const d of holder.dealbreakers ?? []) {
    if (d === 'Smoking' && other.smoking && other.smoking !== 'No') hits.push(d);
    if (d === 'Pets' && other.pets === 'Have pets') hits.push(d);
    if (d === 'Frequent guests' && other.guests === 'Often') hits.push(d);
    if (d === 'Late-night noise' && (other.noise === 'Lively' || other.sleep === 'Night owl')) hits.push(d);
    if (d === 'Messy shared spaces' && other.cleanliness != null && other.cleanliness <= 2) hits.push(d);
  }
  return hits;
}

/**
 * Explainable compatibility between the viewer and a candidate.
 * Weighted average of lifestyle fit and logistics (money, dates, area),
 * with a hard penalty for triggered dealbreakers.
 */
export function compatibility(me: P | null | undefined, them: P): Compatibility {
  const good: string[] = [];
  const concerns: string[] = [];
  const dealbreakers: string[] = [];
  if (!me) return { score: 0, good, concerns, dealbreakers };

  let total = 0;
  let weight = 0;
  const add = (s: number | null, w: number) => {
    if (s == null) return;
    total += s * w;
    weight += w;
  };

  // Lifestyle ------------------------------------------------------------
  const lifestyle: [Scale, string, number][] = [
    ['sleep', 'sleep schedule', 2],
    ['noise', 'noise level', 1.5],
    ['guests', 'guest habits', 1],
    ['drinking', 'drinking habits', 0.7],
    ['wfh', 'time spent at home', 0.5],
    ['cooking', 'cooking habits', 0.4],
  ];
  for (const [f, label, w] of lifestyle) {
    const s = similarity(f, me[f], them[f]);
    add(s, w);
    if (s === 1) good.push(`Same ${label}`);
    else if (s === 0) concerns.push(`Different ${label}`);
  }

  if (me.cleanliness != null && them.cleanliness != null) {
    const s = 1 - Math.abs(me.cleanliness - them.cleanliness) / 4;
    add(s, 2.5);
    if (s >= 0.75) good.push('Similar cleanliness standards');
    else if (s <= 0.25) concerns.push('Very different cleanliness standards');
  }

  const smoke = similarity('smoking', me.smoking, them.smoking);
  add(smoke, 1.5);
  if (smoke === 1 && me.smoking === 'No') good.push('Both non-smokers');

  if ((me.pets === 'Have pets' && them.pets === 'No pets please') ||
      (them.pets === 'Have pets' && me.pets === 'No pets please')) {
    add(0, 2);
    concerns.push('Pets conflict');
  } else if (me.pets && them.pets) {
    add(1, 1);
  }

  // Logistics --------------------------------------------------------------
  const host = me.mode === 'has_room' ? me : them.mode === 'has_room' ? them : null;
  const seeker = host === me ? them : host === them ? me : null;

  if (host && seeker && host !== seeker && seeker.mode === 'needs_room') {
    if (host.rent != null && seeker.budget_max != null) {
      const over = (host.rent - seeker.budget_max) / Math.max(seeker.budget_max, 1);
      const s = over <= 0 ? 1 : over <= 0.15 ? 0.5 : 0;
      add(s, 3);
      if (s === 1) good.push('Rent fits the budget');
      else if (s === 0.5) concerns.push('Rent slightly over budget');
      else concerns.push('Rent well over budget');
    }
    const d = daysBetween(host.available_from, seeker.move_in);
    if (d != null) {
      const s = d <= 14 ? 1 : d <= 45 ? 0.6 : 0.2;
      add(s, 2);
      if (s === 1) good.push('Move-in dates line up');
      else if (s === 0.2) concerns.push('Move-in dates far apart');
    }
  } else if (me.mode === 'needs_room' && them.mode === 'needs_room') {
    if (me.budget_max != null && them.budget_max != null) {
      const gap = Math.abs(me.budget_max - them.budget_max) / Math.max(me.budget_max, them.budget_max, 1);
      const s = gap <= 0.1 ? 1 : gap <= 0.3 ? 0.6 : 0.2;
      add(s, 2);
      if (s === 1) good.push('Similar budgets');
    }
    const d = daysBetween(me.move_in, them.move_in);
    if (d != null) {
      const s = d <= 14 ? 1 : d <= 45 ? 0.6 : 0.2;
      add(s, 2);
      if (s === 1) good.push('Similar move-in dates');
    }
  }

  if (me.area && them.area) {
    const a = me.area.trim().toLowerCase();
    const b = them.area.trim().toLowerCase();
    if (a && b && (a.includes(b) || b.includes(a))) {
      add(1, 1);
      good.push(`Both in ${them.area.trim()}`);
    }
  }

  const shared = (me.interests ?? []).filter((i) => (them.interests ?? []).includes(i));
  if (shared.length) {
    add(Math.min(1, 0.5 + shared.length * 0.15), 0.8);
    good.push(`Shared interests: ${shared.slice(0, 3).join(', ')}`);
  }

  // Dealbreakers -----------------------------------------------------------
  for (const d of triggeredDealbreakers(me, them)) dealbreakers.push(`Your dealbreaker: ${d}`);
  for (const d of triggeredDealbreakers(them, me)) dealbreakers.push(`Their dealbreaker: ${d}`);

  let score = weight ? (total / weight) * 100 : 50;
  score -= dealbreakers.length * 20;
  score = Math.round(Math.min(99, Math.max(1, score)));

  return { score, good, concerns, dealbreakers };
}

/** 0–100: how filled-in a profile is. */
export function completeness(p: P): number {
  const common: (keyof Profile)[] = [
    'display_name', 'age', 'gender', 'occupation', 'organization', 'bio', 'area',
    'sleep', 'cleanliness', 'noise', 'guests', 'smoking', 'drinking', 'pets', 'wfh', 'cooking',
  ];
  const listing: (keyof Profile)[] = p.mode === 'has_room'
    ? ['rent', 'deposit', 'room_type', 'private_bath', 'furnished', 'utilities', 'available_from', 'min_lease_months']
    : ['budget_max', 'move_in', 'lease_months'];
  const keys = [...common, ...listing];
  const filled = keys.filter((k) => {
    const v = p[k];
    return v !== null && v !== undefined && v !== '';
  }).length + ((p.interests?.length ?? 0) > 0 ? 1 : 0);
  return Math.round((filled / (keys.length + 1)) * 100);
}

export type TrustLevel = 'unverified' | 'contact_verified' | 'id_verified';

export function trustLevel(p: Pick<Profile, 'email_verified' | 'phone_verified' | 'id_verified'>): TrustLevel {
  if (p.id_verified && p.email_verified && p.phone_verified) return 'id_verified';
  if (p.email_verified && p.phone_verified) return 'contact_verified';
  return 'unverified';
}
