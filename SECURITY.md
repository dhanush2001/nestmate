# Nestmate security model

Nestmate connects strangers who may end up living together, so the design assumes
attackers will try to: create fake or underage profiles, scrape personal data,
run rental scams, harass people, and escalate to staff powers.

## Layers

| Layer | What it enforces |
|---|---|
| **Postgres (Supabase) — source of truth** | Row-level security on every table, column-level grants, trust fields only writable by server code, rate limits in triggers, IAM permission checks with MFA. Tested by `supabase/tests/` (74 checks). |
| **Next.js API (Vercel)** | Stripe Identity sessions + signed webhook, account deletion, admin endpoints. Validates every JWT with the auth server, requires `aal2` (MFA) for staff, validates input with zod, adds per-IP limits. |
| **Shared data layer** | `@nestmate/shared/client`: the web and mobile apps run the same code against the same database, so the same rules apply on every platform. |
| **Mobile app** | Encrypted session storage (AES key in iOS Keychain / Android Keystore), EXIF/GPS stripped from photos, scam-phrase warnings, report/block everywhere. The app is **not** trusted — every rule is enforced server-side. |

## Identity & access management (IAM)

### Members
| Step | Mechanism | Required for |
|---|---|---|
| Email | Passwordless 6-digit code (also proves ownership) | Signing in |
| Phone | SMS code via Twilio (`phone_change` flow) | Seeing anyone else at all |
| Government ID + live selfie | Stripe Identity; DOB checked ≥ 18 | "ID verified" badge; sending messages (configurable) |

`email_verified`, `phone_verified`, `id_verified` and `status` **cannot be written by
users** — they are excluded from the column `GRANT`s and set only by triggers that read
`auth.users`, by the Stripe webhook (service role), or by staff RPCs.

### Staff (RBAC)
Roles live in `iam_user_roles`; permissions in `iam_role_permissions`.

| Permission | moderator | admin | owner |
|---|:-:|:-:|:-:|
| `users.read` — view any profile | ✓ | ✓ | ✓ |
| `users.suspend` — pause / restore | ✓ | ✓ | ✓ |
| `reports.read`, `reports.resolve` | ✓ | ✓ | ✓ |
| `users.ban` — ban / unban |  | ✓ | ✓ |
| `identity.read` — ID-check records |  | ✓ | ✓ |
| `audit.read` — audit log |  | ✓ | ✓ |
| `roles.manage` — grant/revoke staff roles |  |  | ✓ |
| `settings.manage` — safety settings |  |  | ✓ |

Rules (all enforced in SQL, see `20261108000100_iam.sql`):
- **MFA is mandatory.** `has_permission()` returns false unless the JWT has `aal = aal2`
  (TOTP verified this session). A stolen inbox alone can't do anything as staff.
- **Least privilege & rank.** You can only grant/revoke roles *below* your own, never to yourself,
  and can't change the status of staff ranked at or above you. `owner` can only be assigned with SQL.
- **Time-boxed access.** Grants take an expiry; expired roles grant nothing.
- **Audit.** Every grant, revoke, ban/suspend, report resolution and settings change is written
  to `admin_audit_log` (who, what, target, before/after) inside the same transaction.
- **No direct writes.** Clients have no INSERT/UPDATE/DELETE on IAM tables — only the RPCs.

### Sessions
- Access tokens expire after **15 minutes**; refresh tokens **rotate** and reuse revokes the family.
- Sessions are time-boxed (30 days) with a 7-day inactivity timeout.
- "Sign out of all devices" revokes every refresh token (`signOut({ scope: 'global' })`).
- The admin console keeps its session in `sessionStorage` (ends when the tab closes).

### Service identities
| Identity | Where | Can do |
|---|---|---|
| `anon` key | App bundle (public) | Nothing on its own — anon has no table grants. |
| `service_role` key | Vercel server env only | Bypasses RLS. Used **only** by the Stripe webhook and account deletion. |
| Stripe **restricted** key | Vercel server env only | Identity sessions (write) + reports (read). No payments access. |
| Stripe webhook secret | Vercel server env only | Verifies event signatures. |

## Privacy
- **Likes are private** — you can never see who liked you; only mutual likes create a match.
- **Messages** are readable only by the two people in the match; posting requires an open match,
  no block, and (by default) an ID-verified sender. 2,000-char cap, 20 messages/min.
- **Photos** are in a private bucket under `<user_id>/`. Upload only into your own folder; read
  only if you could see that profile; served through 1-hour signed URLs; EXIF/GPS stripped.
- **Phone & email** are never exposed to other members.
- **ID documents** are never stored by Nestmate. After a check we keep the status and `age_over_18`,
  and call Stripe's `redact` to delete the PII.
- **Blocking** is instant and mutual-invisible; it ends the match and removes likes.
- **Account deletion** removes storage files, redacts Stripe data, and cascades through the schema.

## Abuse controls
Likes (200/day), messages (20/min), reports (10/day) are limited in the database; ID-check
starts are limited per user and per IP; Supabase Auth limits OTP sends and verifications.
Under-18 ID results auto-ban. The chat shows a warning when the other person mentions
wire transfers, gift cards, crypto, or "deposit before".

## Notifications, bot protection, logging
- **Push:** Expo tokens are stored per device (`push_tokens`, own rows only, format-checked, moved
  between accounts on re-registration). Notifications are sent server-side from a Supabase
  Database Webhook authenticated by a shared secret (constant-time compare). They never include
  message text, respect the per-user toggle, skip banned/paused accounts, and prune dead tokens.
- **CAPTCHA:** Cloudflare Turnstile on member and staff sign-in (web widget; WebView on mobile),
  enforced by Supabase Auth once enabled.
- **Crash reports:** `/api/log` accepts size-capped, rate-limited, schema-validated reports and
  scrubs emails and JWTs before writing to server logs.

## Demo and sample data
- **Demo mode** (`NEXT_PUBLIC_DEMO_MODE=1` / `EXPO_PUBLIC_DEMO_MODE=1`) never contacts a server:
  data lives on the device and is labelled "Demo data" in the UI.
- **Sample people in Supabase** (`seed.sql`) have no passwords, so nobody can sign in as them. Their
  behaviour tables are unreadable by users. Remove them with `seed-remove.sql` before launch.

## Reporting a vulnerability
Email security@your-domain with details. Please don't test against other users' accounts.
