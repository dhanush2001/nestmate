# Nestmate

Roommate matching that works like a dating app, built for trust. People who **have a room**
find people who **need one** (and seekers can team up), with verified identities, explainable
compatibility, private likes, and chat only after a mutual match.

**At a glance** · built solo, November–December 2026
- A Next.js 16 web app and an Expo SDK 58 (React Native) app on **one shared data layer and one Supabase Postgres
  database**, synced live.
- Trust by design: row-level security on every table, email + SMS verification, an optional **Stripe Identity** ID and
  live-selfie check (18+), staff tools that require MFA, and private photo storage with EXIF stripped.
- TypeScript strict · 74 database security and seed checks · unit-tested compatibility logic · GitHub Actions CI.

**One product, two apps, one dataset.** The web app and the iOS/Android app share the same
data layer (`@nestmate/shared/client`) and the same Supabase database, so an account, its
matches and its messages are the same on every device and sync live.

```
apps/web         Next.js: the web app (/app), landing, admin console (/admin), API routes
apps/mobile      Expo React Native app for iOS and Android
packages/shared  Types, options, compatibility algorithm, and the shared data layer
                 (LiveBackend = Supabase, DemoBackend = on-device sample data)
supabase/        Schema, row-level security, IAM, push tokens, sample-data seed, tests, auth config
scripts/         gen-seed-sql.ts: builds supabase/seed.sql from the shared sample data
```

Security model, IAM roles and permissions: **[SECURITY.md](SECURITY.md)**.

---

## Quick start for a hackathon (no accounts, 5 minutes)

**Web:** deploy `apps/web` to Vercel with one environment variable, `NEXT_PUBLIC_DEMO_MODE=1`.
- Vercel → Add New → Project → import the repo → **Root Directory: `apps/web`** → add the variable → Deploy.
- Open `https://<your-app>.vercel.app/app`. Sign in with any email and code `123456`.
- Twelve sample people; several like you back and reply. Swipe with ← → keys during the demo.
- On a phone, open the same URL and use **Add to Home Screen**; it runs like an installed app.
- Settings → **Reset demo** starts fresh before you present.

**Mobile:** `cd apps/mobile && EXPO_PUBLIC_DEMO_MODE=1 npx expo start`, then scan the QR code with Expo Go.

> Demo mode keeps data on each device. For **one shared dataset across web and phones**,
> use live mode below; a free Supabase project is enough, and `supabase/seed.sql` loads the
> same sample people, who like back and reply from the database.

---

## Features
- **Two sides:** room listings (rent, deposit, type, bath, furnished, utilities, dates,
  amenities, room photos) and seekers (budget, move-in, length). Seekers can find co-seekers.
- **Swipe discovery** ranked by compatibility: sleep, cleanliness, noise, guests, smoking,
  drinking, pets, home habits, rent vs budget, move-in dates, area, shared interests and
  **dealbreakers**, with the reasons shown. Gender and age preferences apply both ways.
- **Verification:** email code, SMS code, government ID + live selfie (Stripe Identity, 18+).
- **Matches & realtime chat** with read receipts, unread badges, unmatch, typing indicator (demo).
- **Push notifications** (iOS/Android) for new matches and messages; never shows message text.
- **Safety:** report & block everywhere, rental-scam phrase warnings, safety tips, pause profile,
  sign out of all devices, full account deletion, CAPTCHA on sign-in.
- **Staff console** (`/admin`): mandatory MFA, moderation queue, role management, audit log.
- **Installable web app** (PWA manifest + icons), Privacy Policy and Terms pages.
- **Crash reporting** from web and mobile to `/api/log` (server logs; add a log drain or Sentry).

## Run locally
Prereqs: Node 22, Docker (Supabase CLI), Xcode / Android Studio or Expo Go.
```bash
npm install
npx supabase start && npx supabase db reset   # schema + sample people (seed.sql)
cp apps/web/.env.example apps/web/.env.local   # values from `npx supabase status`
cp apps/mobile/.env.example apps/mobile/.env   # EXPO_PUBLIC_API_URL=http://<LAN IP>:3000
npm run web        # http://localhost:3000/app
npm run mobile     # Expo dev server
```

Tests:
```bash
npm test -w @nestmate/shared                                              # compatibility logic
PGURL=postgres://postgres:postgres@localhost:5432/postgres npm run test:db  # 74 database security + seed checks
npm run seed:gen                                                         # regenerate seed.sql after editing sample people
```

## Deploy (live, shared web + mobile)

### 1. Supabase (one project for both apps)
1. Create a project; enable **Point-in-Time Recovery** for backups (Pro plan).
2. `npx supabase link --project-ref <ref>` → `npx supabase db push` → `npx supabase config push`.
3. Dashboard checks: Email template "Magic link" includes `{{ .Token }}` · Phone provider = Twilio ·
   MFA (TOTP) on · Redirect URLs include `nestmate://verify` and `https://<web>/admin` · Sessions time-box.
4. **Sample people (optional, for demos/staging):** run `supabase/seed.sql` in the SQL editor.
   Remove them before launch with `supabase/seed-remove.sql`.
5. **Push webhooks:** Database → Webhooks → create two webhooks (INSERT on `public.matches`,
   INSERT on `public.messages`) → HTTP POST `https://<web>/api/push/webhook` with header
   `x-webhook-secret: <PUSH_WEBHOOK_SECRET>`.
6. **First owner:**
   ```sql
   insert into public.iam_user_roles (user_id, role, reason)
   select id, 'owner', 'bootstrap' from auth.users where email = 'you@example.com';
   ```
   Sign in at `/admin`, enroll your authenticator app, then grant moderators/admins there.

### 2. Stripe Identity
Activate Identity → create a **restricted key** (Identity sessions: write; reports: read) → webhook
`https://<web>/api/stripe/webhook` for `identity.verification_session.{verified,requires_input,processing,canceled}`.

### 3. Cloudflare Turnstile (bot protection)
Create a widget for your web domain (and the API domain used by the mobile WebView). Put the
site key in `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `EXPO_PUBLIC_TURNSTILE_SITE_KEY` and the secret in
Supabase → Auth → Attack protection → CAPTCHA, then enable it.

### 4. Vercel (web app + API)
Root Directory `apps/web`; set the variables from `apps/web/.env.example`. Add Firewall rate-limit
rules on `/api/*` and an uptime check on `/api/health`.

### 5. Mobile (EAS)
```bash
cd apps/mobile
npx eas init
npx eas env:create --environment production   # EXPO_PUBLIC_SUPABASE_URL, _ANON_KEY, _API_URL, _TURNSTILE_SITE_KEY
npm run build:ios && npm run build:android
npx eas submit -p ios && npx eas submit -p android
```
Push notifications need APNs (iOS) / FCM (Android) credentials: `npx eas credentials`.
Store listings need the privacy policy URL: `https://<web>/privacy`.

### 6. CI/CD
`.github/workflows/ci.yml` runs type-checks, unit tests, the database security suite on Postgres,
the web build, the mobile bundle, a dependency audit and secret scanning on every push.
`deploy-db.yml` pushes migrations after CI passes on `main` (protected `production` environment).

## Production checklist
- [ ] `supabase/seed-remove.sql` run (no sample people in production)
- [ ] Owner bootstrapped with MFA; at least two staff with MFA
- [ ] PITR backups on; one restore tested
- [ ] Stripe restricted key + webhook; Twilio live; Turnstile + Supabase CAPTCHA on
- [ ] Push webhooks created with a strong secret; APNs/FCM credentials uploaded
- [ ] Vercel firewall limits; uptime alert; log drain (or Sentry) for `/api/log`
- [ ] Privacy Policy and Terms reviewed by a lawyer and contact emails updated
