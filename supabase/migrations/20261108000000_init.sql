-- =============================================================================
-- Nestmate — roommate matching
-- Initial schema, row-level security, privileges, triggers, RPCs, storage.
--
-- Security model (see SECURITY.md):
--   * Every table has RLS enabled; the anon role gets nothing.
--   * Trust fields (email/phone/ID verification, ban status) are NOT writable
--     by users: column-level GRANTs exclude them and only triggers / the
--     service role (Stripe webhook) / admin RPCs change them.
--   * You can only see other profiles once your own email AND phone are
--     verified, the other profile is active, and neither of you blocked
--     the other.
--   * Likes are private. Only mutual likes create a match (trigger), and
--     only matched users can message each other.
--   * ID documents and selfies are never stored here: Stripe Identity holds
--     them; we keep only the session id, status and "is 18+" result.
-- =============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.listing_mode as enum ('has_room', 'needs_room');
create type public.profile_status as enum ('active', 'paused', 'banned');
create type public.report_reason as enum (
  'fake_profile', 'scam_or_money_request', 'harassment',
  'inappropriate_content', 'underage', 'other'
);

-- ---------------------------------------------------------------------------
-- Admins & app settings
-- ---------------------------------------------------------------------------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.app_settings (
  id boolean primary key default true check (id), -- single row
  require_id_to_message boolean not null default true,
  messages_per_minute int not null default 20,
  likes_per_day int not null default 200,
  reports_per_day int not null default 10
);
insert into public.app_settings default values;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  mode public.listing_mode not null,

  -- basics
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  age int not null check (age between 18 and 99),
  gender text not null check (gender in ('Woman', 'Man', 'Non-binary', 'Prefer not to say')),
  occupation text check (occupation in ('Student', 'Working professional', 'Student & working', 'Other')),
  organization text check (char_length(organization) <= 80),
  bio text check (char_length(bio) <= 800),
  area text not null check (char_length(btrim(area)) between 2 and 80),
  interests text[] not null default '{}' check (cardinality(interests) <= 15),

  -- has_room listing
  rent int check (rent between 0 and 50000),
  deposit int check (deposit between 0 and 100000),
  room_type text check (room_type in ('Private room', 'Shared room', 'Entire place')),
  private_bath boolean,
  furnished boolean,
  utilities text check (utilities in ('Included', 'Split', 'Extra')),
  available_from date,
  min_lease_months int check (min_lease_months between 1 and 36),
  current_roommates int check (current_roommates between 0 and 20),
  amenities text[] not null default '{}' check (cardinality(amenities) <= 20),

  -- needs_room search
  budget_min int check (budget_min between 0 and 50000),
  budget_max int check (budget_max between 0 and 50000),
  move_in date,
  lease_months int check (lease_months between 1 and 36),

  -- lifestyle
  sleep text check (sleep in ('Early bird', 'Flexible', 'Night owl')),
  cleanliness int check (cleanliness between 1 and 5),
  noise text check (noise in ('Quiet', 'Moderate', 'Lively')),
  guests text check (guests in ('Rarely', 'Sometimes', 'Often')),
  smoking text check (smoking in ('No', 'Outside only', 'Yes')),
  drinking text check (drinking in ('Never', 'Socially', 'Regularly')),
  pets text check (pets in ('Have pets', 'Love pets', 'Okay with pets', 'No pets please')),
  wfh text check (wfh in ('Rarely', 'Hybrid', 'Mostly home')),
  cooking text check (cooking in ('Rarely', 'Sometimes', 'Daily')),
  diet text check (char_length(diet) <= 40),

  -- roommate preferences
  pref_gender text not null default 'Anyone' check (pref_gender in ('Anyone', 'Women', 'Men', 'Non-binary')),
  pref_age_min int not null default 18 check (pref_age_min between 18 and 99),
  pref_age_max int not null default 99 check (pref_age_max between 18 and 99),
  dealbreakers text[] not null default '{}' check (cardinality(dealbreakers) <= 10),

  -- system-managed trust fields (NOT user-writable — see grants below)
  email_verified boolean not null default false,
  phone_verified boolean not null default false,
  id_verified boolean not null default false,
  id_verified_at timestamptz,
  status public.profile_status not null default 'active',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint pref_age_range check (pref_age_min <= pref_age_max),
  constraint budget_range check (budget_min is null or budget_max is null or budget_min <= budget_max),
  constraint listing_complete check (
    (mode = 'has_room'  and rent is not null and available_from is not null and room_type is not null) or
    (mode = 'needs_room' and budget_max is not null and move_in is not null)
  )
);

create index profiles_mode_status_idx on public.profiles (mode, status);

-- Photos (files live in the private "photos" storage bucket under <uid>/...)
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('profile', 'room')),
  storage_path text not null unique,
  position int not null default 0 check (position between 0 and 11),
  created_at timestamptz not null default now(),
  constraint photo_path_owned check (split_part(storage_path, '/', 1) = owner::text)
);
create index photos_owner_idx on public.photos (owner, kind, position);

-- ---------------------------------------------------------------------------
-- Social graph
-- ---------------------------------------------------------------------------
create table public.blocks (
  blocker uuid not null references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index blocks_blocked_idx on public.blocks (blocked);

create table public.likes (
  liker uuid not null references public.profiles (id) on delete cascade,
  likee uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (liker, likee),
  check (liker <> likee)
);
create index likes_likee_idx on public.likes (likee);

create table public.passes (
  passer uuid not null references public.profiles (id) on delete cascade,
  passed uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (passer, passed),
  check (passer <> passed)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid references public.profiles (id) on delete set null,
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index matches_user_b_idx on public.matches (user_b);

create table public.messages (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.matches (id) on delete cascade,
  sender uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index messages_match_idx on public.messages (match_id, created_at);
create index messages_sender_time_idx on public.messages (sender, created_at);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references public.profiles (id) on delete cascade,
  reported uuid not null references public.profiles (id) on delete cascade,
  reason public.report_reason not null,
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  check (reporter <> reported)
);
create index reports_status_idx on public.reports (status, created_at desc);

-- Stripe Identity bookkeeping. Written only by the service role (webhook).
create table public.identity_verifications (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_session_id text not null unique,
  status text not null check (status in ('requires_input', 'processing', 'verified', 'canceled')),
  last_error_code text,
  age_over_18 boolean,
  updated_at timestamptz not null default now()
);

-- Audit trail for admin actions.
create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null references auth.users (id),
  action text not null,
  target uuid,
  details jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helper predicates (SECURITY DEFINER so they can be used inside policies
-- without recursive RLS evaluation)
-- ---------------------------------------------------------------------------

-- Is the caller allowed to browse at all? (own profile exists, active, email+phone verified)
create or replace function public.viewer_is_trusted()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.status = 'active'
      and p.email_verified and p.phone_verified
  );
$$;

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker = a and blocked = b) or (blocker = b and blocked = a)
  );
$$;

create or replace function public.can_view_profile(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select
    target = auth.uid()
    or public.is_admin()
    or (
      public.viewer_is_trusted()
      and exists (select 1 from public.profiles t where t.id = target and t.status = 'active')
      and not public.is_blocked_between(auth.uid(), target)
    )
    -- matched users keep seeing each other's profile while the match is open
    or exists (
      select 1 from public.matches m
      where m.ended_at is null
        and ((m.user_a = auth.uid() and m.user_b = target) or (m.user_b = auth.uid() and m.user_a = target))
        and not public.is_blocked_between(auth.uid(), target)
        and exists (select 1 from public.profiles t where t.id = target and t.status <> 'banned')
    );
$$;

create or replace function public.is_match_participant(mid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.matches m
    where m.id = mid and auth.uid() in (m.user_a, m.user_b)
  );
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Copy email/phone confirmation state from auth.users on profile creation.
create or replace function public.profiles_sync_contact_verification()
returns trigger language plpgsql security definer set search_path = '' as $$
declare u record;
begin
  select email_confirmed_at, phone_confirmed_at into u from auth.users where id = new.id;
  new.email_verified := u.email_confirmed_at is not null;
  new.phone_verified := u.phone_confirmed_at is not null;
  -- never trust client-provided trust fields on insert
  new.id_verified := coalesce((select iv.status = 'verified' and coalesce(iv.age_over_18, false)
                               from public.identity_verifications iv where iv.user_id = new.id), false);
  new.id_verified_at := case when new.id_verified then now() end;
  new.status := 'active';
  return new;
end $$;

create trigger profiles_contact_verification before insert on public.profiles
  for each row execute function public.profiles_sync_contact_verification();

-- Keep flags in sync when the user confirms email / phone later.
create or replace function public.auth_user_verification_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
     set email_verified = new.email_confirmed_at is not null,
         phone_verified = new.phone_confirmed_at is not null
   where id = new.id;
  return new;
end $$;

create trigger on_auth_user_verification_changed
  after update of email_confirmed_at, phone_confirmed_at on auth.users
  for each row execute function public.auth_user_verification_changed();

-- Rate limits ---------------------------------------------------------------
create or replace function public.enforce_like_rate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare lim int; n int;
begin
  select likes_per_day into lim from public.app_settings;
  select count(*) into n from public.likes
   where liker = new.liker and created_at > now() - interval '1 day';
  if n >= lim then
    raise exception 'Daily like limit reached' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger likes_rate before insert on public.likes
  for each row execute function public.enforce_like_rate();

create or replace function public.enforce_message_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
declare lim int; n int; s public.app_settings;
begin
  select * into s from public.app_settings;
  select count(*) into n from public.messages
   where sender = new.sender and created_at > now() - interval '1 minute';
  if n >= s.messages_per_minute then
    raise exception 'You are sending messages too fast. Please wait a moment.' using errcode = 'P0001';
  end if;
  new.created_at := now();   -- server time only
  new.read_at := null;
  new.body := btrim(new.body);
  return new;
end $$;

create trigger messages_rules before insert on public.messages
  for each row execute function public.enforce_message_rules();

create or replace function public.enforce_report_rate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare lim int; n int;
begin
  select reports_per_day into lim from public.app_settings;
  select count(*) into n from public.reports
   where reporter = new.reporter and created_at > now() - interval '1 day';
  if n >= lim then
    raise exception 'Daily report limit reached' using errcode = 'P0001';
  end if;
  new.status := 'open'; new.resolved_at := null; new.resolved_by := null;
  return new;
end $$;

create trigger reports_rate before insert on public.reports
  for each row execute function public.enforce_report_rate();

-- Mutual like => match ------------------------------------------------------
create or replace function public.create_match_on_mutual_like()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.likes l where l.liker = new.likee and l.likee = new.liker)
     and not public.is_blocked_between(new.liker, new.likee) then
    insert into public.matches (user_a, user_b)
    values (least(new.liker, new.likee), greatest(new.liker, new.likee))
    on conflict (user_a, user_b) do nothing;
  end if;
  return new;
end $$;

create trigger likes_create_match after insert on public.likes
  for each row execute function public.create_match_on_mutual_like();

-- Blocking ends any match and removes likes both ways.
create or replace function public.on_block()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.matches set ended_at = now(), ended_by = new.blocker
   where ended_at is null
     and user_a = least(new.blocker, new.blocked)
     and user_b = greatest(new.blocker, new.blocked);
  delete from public.likes
   where (liker = new.blocker and likee = new.blocked)
      or (liker = new.blocked and likee = new.blocker);
  return new;
end $$;

create trigger blocks_after_insert after insert on public.blocks
  for each row execute function public.on_block();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.admins                 enable row level security;
alter table public.app_settings           enable row level security;
alter table public.profiles               enable row level security;
alter table public.photos                 enable row level security;
alter table public.blocks                 enable row level security;
alter table public.likes                  enable row level security;
alter table public.passes                 enable row level security;
alter table public.matches                enable row level security;
alter table public.messages               enable row level security;
alter table public.reports                enable row level security;
alter table public.identity_verifications enable row level security;
alter table public.admin_audit_log        enable row level security;

-- Start from zero: no table privileges for client roles, then grant precisely.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, public;

-- admins: you can only learn whether *you* are an admin
grant select on public.admins to authenticated;
create policy admins_self on public.admins for select to authenticated
  using (user_id = auth.uid());

-- app_settings: readable (client shows limits), never writable by clients
grant select on public.app_settings to authenticated;
create policy settings_read on public.app_settings for select to authenticated using (true);

-- profiles
grant select on public.profiles to authenticated;
grant insert (
  id, mode, display_name, age, gender, occupation, organization, bio, area, interests,
  rent, deposit, room_type, private_bath, furnished, utilities, available_from,
  min_lease_months, current_roommates, amenities,
  budget_min, budget_max, move_in, lease_months,
  sleep, cleanliness, noise, guests, smoking, drinking, pets, wfh, cooking, diet,
  pref_gender, pref_age_min, pref_age_max, dealbreakers
) on public.profiles to authenticated;
grant update (
  mode, display_name, age, gender, occupation, organization, bio, area, interests,
  rent, deposit, room_type, private_bath, furnished, utilities, available_from,
  min_lease_months, current_roommates, amenities,
  budget_min, budget_max, move_in, lease_months,
  sleep, cleanliness, noise, guests, smoking, drinking, pets, wfh, cooking, diet,
  pref_gender, pref_age_min, pref_age_max, dealbreakers
) on public.profiles to authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (public.can_view_profile(id));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() and status <> 'banned')
  with check (id = auth.uid());

-- photos
grant select, insert, delete on public.photos to authenticated;
grant update (position) on public.photos to authenticated;
create policy photos_select on public.photos for select to authenticated
  using (public.can_view_profile(owner));
create policy photos_insert on public.photos for insert to authenticated
  with check (
    owner = auth.uid()
    and (select count(*) from public.photos p where p.owner = auth.uid()) < 12
  );
create policy photos_update on public.photos for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
create policy photos_delete on public.photos for delete to authenticated
  using (owner = auth.uid());

-- blocks: only your own, and the blocked person never sees the row
grant select, insert, delete on public.blocks to authenticated;
create policy blocks_select on public.blocks for select to authenticated using (blocker = auth.uid());
create policy blocks_insert on public.blocks for insert to authenticated with check (blocker = auth.uid());
create policy blocks_delete on public.blocks for delete to authenticated using (blocker = auth.uid());

-- likes: private — you see only likes you gave
grant select, insert, delete on public.likes to authenticated;
create policy likes_select on public.likes for select to authenticated using (liker = auth.uid());
create policy likes_insert on public.likes for insert to authenticated
  with check (liker = auth.uid() and public.viewer_is_trusted() and public.can_view_profile(likee));
create policy likes_delete on public.likes for delete to authenticated using (liker = auth.uid());

-- passes
grant select, insert, delete on public.passes to authenticated;
create policy passes_select on public.passes for select to authenticated using (passer = auth.uid());
create policy passes_insert on public.passes for insert to authenticated with check (passer = auth.uid());
create policy passes_delete on public.passes for delete to authenticated using (passer = auth.uid());

-- matches: read-only for participants; created by trigger, ended via RPC
grant select on public.matches to authenticated;
create policy matches_select on public.matches for select to authenticated
  using (auth.uid() in (user_a, user_b));

-- messages
grant select, insert on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
create policy messages_select on public.messages for select to authenticated
  using (public.is_match_participant(match_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender = auth.uid()
    and exists (
      select 1 from public.matches m
      where m.id = match_id and m.ended_at is null
        and auth.uid() in (m.user_a, m.user_b)
        and not public.is_blocked_between(m.user_a, m.user_b)
    )
    and public.viewer_is_trusted()
    and (
      not (select require_id_to_message from public.app_settings)
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.id_verified)
    )
  );
-- recipients may mark messages as read (only read_at is updatable)
create policy messages_mark_read on public.messages for update to authenticated
  using (public.is_match_participant(match_id) and sender <> auth.uid())
  with check (public.is_match_participant(match_id) and sender <> auth.uid());

-- reports: write-only for users; admins read
grant insert (reported, reason, details) on public.reports to authenticated;
grant select on public.reports to authenticated;
alter table public.reports alter column reporter set default auth.uid();
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter = auth.uid());
create policy reports_admin_select on public.reports for select to authenticated
  using (public.is_admin());

-- identity_verifications: users read their own status only
grant select on public.identity_verifications to authenticated;
create policy idv_self on public.identity_verifications for select to authenticated
  using (user_id = auth.uid());

-- admin_audit_log: admins read
grant select on public.admin_audit_log to authenticated;
create policy audit_admin on public.admin_audit_log for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- RPCs (called from the app)
-- ---------------------------------------------------------------------------

-- Discovery feed. SECURITY INVOKER so RLS on profiles still applies.
create or replace function public.get_candidates(
  p_mode public.listing_mode,
  p_id_verified_only boolean default false,
  p_limit int default 50
)
returns setof public.profiles
language sql stable security invoker set search_path = ''
as $$
  with me as (select * from public.profiles where id = auth.uid())
  select t.*
  from public.profiles t, me
  where t.id <> me.id
    and t.mode = p_mode
    and t.status = 'active'
    and t.email_verified and t.phone_verified
    and (not p_id_verified_only or t.id_verified)
    -- my preferences about them
    and (me.pref_gender = 'Anyone'
         or (me.pref_gender = 'Women' and t.gender = 'Woman')
         or (me.pref_gender = 'Men' and t.gender = 'Man')
         or (me.pref_gender = 'Non-binary' and t.gender = 'Non-binary'))
    and t.age between me.pref_age_min and me.pref_age_max
    -- their preferences about me
    and (t.pref_gender = 'Anyone'
         or (t.pref_gender = 'Women' and me.gender = 'Woman')
         or (t.pref_gender = 'Men' and me.gender = 'Man')
         or (t.pref_gender = 'Non-binary' and me.gender = 'Non-binary'))
    and me.age between t.pref_age_min and t.pref_age_max
    -- not already acted on
    and not exists (select 1 from public.likes l where l.liker = me.id and l.likee = t.id)
    and not exists (select 1 from public.passes x where x.passer = me.id and x.passed = t.id)
    and not exists (select 1 from public.matches m
                    where m.user_a = least(me.id, t.id) and m.user_b = greatest(me.id, t.id))
  order by t.id_verified desc, t.updated_at desc
  limit least(greatest(p_limit, 1), 100);
$$;

-- Like someone; returns the match id if this created (or found) a match.
create or replace function public.like_profile(target uuid)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare mid uuid;
begin
  insert into public.likes (liker, likee) values (auth.uid(), target)
  on conflict do nothing;
  select m.id into mid from public.matches m
   where m.user_a = least(auth.uid(), target) and m.user_b = greatest(auth.uid(), target)
     and m.ended_at is null;
  return mid;
end $$;

-- Pause / resume own profile (status is not directly writable).
create or replace function public.set_profile_paused(paused boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles
     set status = case when paused then 'paused'::public.profile_status else 'active'::public.profile_status end
   where id = auth.uid() and status <> 'banned';
end $$;

-- Unmatch.
create or replace function public.end_match(mid uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.matches set ended_at = now(), ended_by = auth.uid()
   where id = mid and ended_at is null and auth.uid() in (user_a, user_b);
end $$;

-- Matches with the other person's id and last message, for the inbox.
create or replace function public.my_matches()
returns table (
  match_id uuid, other_id uuid, created_at timestamptz, ended_at timestamptz,
  last_body text, last_at timestamptz, last_sender uuid, unread int
)
language sql stable security invoker set search_path = ''
as $$
  select m.id,
         case when m.user_a = auth.uid() then m.user_b else m.user_a end,
         m.created_at, m.ended_at,
         lm.body, lm.created_at, lm.sender,
         (select count(*)::int from public.messages u
           where u.match_id = m.id and u.sender <> auth.uid() and u.read_at is null)
  from public.matches m
  left join lateral (
    select body, created_at, sender from public.messages
    where match_id = m.id order by created_at desc limit 1
  ) lm on true
  where auth.uid() in (m.user_a, m.user_b)
  order by coalesce(lm.created_at, m.created_at) desc;
$$;

-- Admin: change a user's status (ban / unban). Logged.
create or replace function public.admin_set_status(target uuid, new_status public.profile_status, note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  update public.profiles set status = new_status where id = target;
  if new_status = 'banned' then
    update public.matches set ended_at = now(), ended_by = auth.uid()
     where ended_at is null and target in (user_a, user_b);
  end if;
  insert into public.admin_audit_log (admin_id, action, target, details)
  values (auth.uid(), 'set_status', target, jsonb_build_object('status', new_status, 'note', note));
end $$;

create or replace function public.admin_resolve_report(report_id uuid, outcome text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if outcome not in ('actioned', 'dismissed') then
    raise exception 'bad outcome';
  end if;
  update public.reports set status = outcome, resolved_at = now(), resolved_by = auth.uid()
   where id = report_id;
  insert into public.admin_audit_log (admin_id, action, target, details)
  values (auth.uid(), 'resolve_report', report_id, jsonb_build_object('outcome', outcome));
end $$;

grant execute on function
  public.is_admin(), public.viewer_is_trusted(), public.is_blocked_between(uuid, uuid),
  public.can_view_profile(uuid), public.is_match_participant(uuid),
  public.get_candidates(public.listing_mode, boolean, int),
  public.like_profile(uuid), public.set_profile_paused(boolean), public.end_match(uuid),
  public.my_matches(), public.admin_set_status(uuid, public.profile_status, text),
  public.admin_resolve_report(uuid, text)
to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: private "photos" bucket. Objects live at <user_id>/<uuid>.jpg.
-- Clients read through short-lived signed URLs, which require SELECT here.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy photos_obj_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_obj_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_obj_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_obj_select on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and public.can_view_profile(((storage.foldername(name))[1])::uuid)
  );

-- ---------------------------------------------------------------------------
-- Realtime: stream new messages and matches (RLS is enforced by Realtime).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.matches;
  end if;
end $$;
