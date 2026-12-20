import 'server-only';
import { z } from 'zod';

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_(test|live)_/),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_'),
  APP_URL: z.url(),
  MOBILE_RETURN_URL: z.string().default('nestmate://verify'),
});

let cached: z.infer<typeof schema> | null = null;

/** Validated server env. Throws (fails closed) if anything is missing. */
export function env() {
  if (!cached) cached = schema.parse(process.env);
  return cached;
}
