import 'server-only';
import Stripe from 'stripe';
import { env } from './env';

let client: Stripe | null = null;
export function stripe(): Stripe {
  if (!client) client = new Stripe(env().STRIPE_SECRET_KEY, { maxNetworkRetries: 2, timeout: 20_000 });
  return client;
}

/** Age in whole years from a Stripe DOB, or null if unknown. */
export function ageFromDob(dob: { day?: number | null; month?: number | null; year?: number | null } | null | undefined,
  today = new Date()): number | null {
  if (!dob?.year || !dob.month || !dob.day) return null;
  let age = today.getUTCFullYear() - dob.year;
  const m = today.getUTCMonth() + 1;
  if (m < dob.month || (m === dob.month && today.getUTCDate() < dob.day)) age -= 1;
  return age;
}
