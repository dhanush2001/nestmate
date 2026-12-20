-- Security tests for the Nestmate schema. Run with: supabase/tests/run.sh
\set ON_ERROR_STOP on
set client_min_messages = notice;

-- helpers --------------------------------------------------------------------
create function pg_temp.login(u uuid, aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false);
  perform set_config('request.jwt.claims', case when u is null then '' else json_build_object('sub', u, 'aal', aal)::text end, false);
  perform set_config('role', case when u is null then 'anon' else 'authenticated' end, false);
end $$;

create function pg_temp.expect_error(sql text, label text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    raise notice 'PASS (blocked): % -> %', label, sqlerrm;
    return;
  end;
  raise exception 'FAIL: expected error for: %', label;
end $$;

create function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;

-- fixtures (as superuser) ----------------------------------------------------
insert into auth.users (id, email, email_confirmed_at, phone, phone_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'a@x.edu', now(), '+15550000001', now()),
  ('00000000-0000-0000-0000-00000000000b', 'b@x.edu', now(), '+15550000002', now()),
  ('00000000-0000-0000-0000-00000000000c', 'c@x.edu', now(), null, null),
  ('00000000-0000-0000-0000-00000000000d', 'd@x.edu', now(), '+15550000004', now()),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@x.edu', now(), '+15550000009', now());
insert into public.iam_user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000ad', 'admin');

\set A '''00000000-0000-0000-0000-00000000000a'''
\set B '''00000000-0000-0000-0000-00000000000b'''
\set C '''00000000-0000-0000-0000-00000000000c'''
\set D '''00000000-0000-0000-0000-00000000000d'''
\set ADM '''00000000-0000-0000-0000-0000000000ad'''

-- A: has a room -------------------------------------------------------------
select pg_temp.login(:A);
select pg_temp.expect_error(format($q$
  insert into public.profiles (id, mode, display_name, age, gender, area, rent, available_from, room_type, id_verified)
  values (%L, 'has_room', 'Ana', 24, 'Woman', 'Vestal', 800, '2027-01-01', 'Private room', true)$q$, :A),
  'user cannot set id_verified on insert');
select pg_temp.expect_error(format($q$
  insert into public.profiles (id, mode, display_name, age, gender, area, rent, available_from, room_type)
  values (%L, 'has_room', 'Imposter', 24, 'Woman', 'Vestal', 800, '2027-01-01', 'Private room')$q$, :B),
  'user cannot create a profile for someone else');
select pg_temp.expect_error(format($q$
  insert into public.profiles (id, mode, display_name, age, gender, area, rent, available_from, room_type)
  values (%L, 'has_room', 'Kid', 16, 'Woman', 'Vestal', 800, '2027-01-01', 'Private room')$q$, :A),
  'under-18 profiles rejected');
insert into public.profiles (id, mode, display_name, age, gender, area, rent, available_from, room_type,
  sleep, cleanliness, smoking, pets)
values (:A, 'has_room', 'Ana', 24, 'Woman', 'Vestal', 800, '2027-01-01', 'Private room',
  'Early bird', 4, 'No', 'Okay with pets');
select pg_temp.ok((select email_verified and phone_verified and not id_verified from public.profiles where id = :A),
  'contact verification copied from auth.users; id_verified starts false');
select pg_temp.expect_error(format('update public.profiles set id_verified = true where id = %L', :A),
  'user cannot self-verify ID');
select pg_temp.expect_error(format($q$update public.profiles set status = 'active' where id = %L$q$, :A),
  'user cannot change status directly');

-- C: phone not verified -----------------------------------------------------
select pg_temp.login(:C);
insert into public.profiles (id, mode, display_name, age, gender, area, budget_max, move_in)
values (:C, 'needs_room', 'Cal', 22, 'Man', 'Binghamton', 900, '2027-01-15');
select pg_temp.ok((select count(*) = 1 from public.profiles), 'unverified user only sees own profile');

-- B: needs a room -----------------------------------------------------------
select pg_temp.login(:B);
insert into public.profiles (id, mode, display_name, age, gender, area, budget_max, move_in, sleep, cleanliness)
values (:B, 'needs_room', 'Bea', 23, 'Woman', 'Vestal', 900, '2027-01-10', 'Early bird', 4);
select pg_temp.ok((select count(*) from public.get_candidates('has_room')) = 1, 'B sees A as a room candidate');
select pg_temp.ok(not exists (select 1 from public.get_candidates('needs_room') where id = :C),
  'unverified C never appears in candidates');

-- D: needs a room, men only preference (should not see A or B) ---------------
select pg_temp.login(:D);
insert into public.profiles (id, mode, display_name, age, gender, area, budget_max, move_in, pref_gender)
values (:D, 'needs_room', 'Dev', 30, 'Man', 'Vestal', 1000, '2027-02-01', 'Men');
select pg_temp.ok((select count(*) from public.get_candidates('has_room')) = 0, 'preferences filter candidates');

-- Likes & matching ----------------------------------------------------------
select pg_temp.login(:A);
select pg_temp.ok(public.like_profile(:B) is null, 'one-sided like does not match');
select pg_temp.login(:B);
select pg_temp.ok((select count(*) from public.likes) = 0, 'likes received are private');
select pg_temp.ok(public.like_profile(:A) is not null, 'mutual like creates a match');

-- Messaging requires ID verification by default -----------------------------
select pg_temp.expect_error(format($q$
  insert into public.messages (match_id, sender, body)
  select id, %L, 'hi' from public.matches$q$, :B),
  'messaging blocked until ID verified');

reset role;
-- simulate Stripe webhook (service role) marking both ID-verified
update public.profiles set id_verified = true, id_verified_at = now() where id in (:A, :B);

select pg_temp.login(:B);
insert into public.messages (match_id, sender, body) select id, :B, 'Hi Ana! Is the room still available?' from public.matches;
select pg_temp.expect_error(format($q$
  insert into public.messages (match_id, sender, body) select id, %L, 'spoof' from public.matches$q$, :A),
  'cannot send a message as someone else');
select pg_temp.login(:A);
select pg_temp.ok((select count(*) = 1 from public.messages), 'match participant reads messages');
select pg_temp.ok((select unread = 1 from public.my_matches()), 'inbox shows unread count');

-- outsider D
select pg_temp.login(:D);
select pg_temp.ok((select count(*) = 0 from public.messages), 'outsider cannot read messages');
select pg_temp.ok((select count(*) = 0 from public.matches), 'outsider cannot see the match');
reset role;
select pg_temp.login(:D);
select pg_temp.expect_error(format($q$
  insert into public.messages (match_id, sender, body) values (%L, %L, 'hey')$q$,
  (select id from public.matches limit 1), :D),
  'outsider cannot post into a match');

-- Rate limit ----------------------------------------------------------------
select pg_temp.login(:B);
select pg_temp.expect_error($q$
  do $d$ begin
    for i in 1..25 loop
      insert into public.messages (match_id, sender, body)
      select id, auth.uid(), 'spam ' || i from public.matches;
    end loop;
  end $d$$q$, 'message rate limit');

-- Reports -------------------------------------------------------------------
select pg_temp.login(:A);
insert into public.reports (reported, reason, details) values (:D, 'scam_or_money_request', 'asked for deposit by gift card');
select pg_temp.ok((select count(*) = 0 from public.reports), 'reporter cannot read reports');
select pg_temp.expect_error(format($q$select public.admin_set_status(%L, 'banned')$q$, :D), 'non-admin cannot ban');
select pg_temp.login(:ADM);  -- password/email-code session only (aal1)
select pg_temp.ok((select count(*) = 0 from public.reports), 'admin without MFA cannot read reports');
select pg_temp.expect_error(format($q$select public.admin_set_status(%L, 'banned')$q$, :D), 'admin without MFA cannot ban');
select pg_temp.login(:ADM, 'aal2');
select pg_temp.ok((select count(*) = 1 from public.reports), 'admin with MFA reads reports');
select public.admin_set_status(:D, 'banned', 'gift card scam');
select pg_temp.ok((select count(*) = 1 from public.admin_audit_log where action = 'set_status'), 'admin action audited');
select pg_temp.login(:B);
select pg_temp.ok(not exists (select 1 from public.profiles where id = :D), 'banned user hidden');

-- Blocking ------------------------------------------------------------------
select pg_temp.login(:B);
insert into public.blocks (blocker, blocked) values (:B, :A);
select pg_temp.login(:A);
select pg_temp.ok(not exists (select 1 from public.profiles where id = :B), 'blocked user cannot see blocker');
select pg_temp.ok((select ended_at is not null from public.matches), 'block ends match');
select pg_temp.ok((select count(*) = 0 from public.blocks), 'blocked user cannot see block row');
select pg_temp.expect_error($q$
  insert into public.messages (match_id, sender, body) select id, auth.uid(), 'still there?' from public.matches$q$,
  'no messages after block');

-- Storage -------------------------------------------------------------------
select pg_temp.login(:A);
select pg_temp.expect_error(format($q$insert into storage.objects (bucket_id, name) values ('photos', %L)$q$,
  :B || '/x.jpg'), 'cannot upload into another user folder');
insert into storage.objects (bucket_id, name) values ('photos', :A || '/me.jpg');
select pg_temp.login(:B);
select pg_temp.ok(not exists (select 1 from storage.objects where name like :A || '%'),
  'blocked user cannot read the other''s photos');

-- Anonymous -----------------------------------------------------------------
select pg_temp.login(null);
select pg_temp.expect_error('select * from public.profiles', 'anon cannot read profiles');


-- IAM ---------------------------------------------------------------------
reset role;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000ee', 'owner@x.edu', now()),
  ('00000000-0000-0000-0000-0000000000ff', 'mod@x.edu', now());
insert into public.iam_user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000ee', 'owner');
insert into public.profiles (id, mode, display_name, age, gender, area, budget_max, move_in)
values ('00000000-0000-0000-0000-0000000000ad', 'needs_room', 'Staff', 30, 'Man', 'Vestal', 900, '2027-01-01');
\set OWN '''00000000-0000-0000-0000-0000000000ee'''
\set MOD '''00000000-0000-0000-0000-0000000000ff'''

select pg_temp.login(:A, 'aal2');
select pg_temp.expect_error(format($q$insert into public.iam_user_roles (user_id, role) values (%L, 'owner')$q$, :A),
  'members cannot write role table');
select pg_temp.expect_error(format($q$select public.iam_grant_role(%L, 'admin')$q$, :A), 'members cannot grant roles');
select pg_temp.expect_error($q$select public.iam_find_user('b@x.edu')$q$, 'members cannot look up emails');
select pg_temp.ok((select count(*) = 0 from public.iam_user_roles), 'members cannot list other staff');

select pg_temp.login(:ADM, 'aal2');
select pg_temp.expect_error(format($q$select public.iam_grant_role(%L, 'moderator')$q$, :MOD), 'admin lacks roles.manage');

select pg_temp.login(:OWN, 'aal1');
select pg_temp.expect_error(format($q$select public.iam_grant_role(%L, 'moderator')$q$, :MOD), 'owner without MFA cannot grant');
select pg_temp.login(:OWN, 'aal2');
select pg_temp.ok(public.iam_find_user('MOD@x.edu ') = :MOD, 'role manager can look up a user by email');
select public.iam_grant_role(:MOD, 'moderator', now() + interval '30 days', 'new hire');
select pg_temp.ok((select count(*) = 3 from public.iam_list_staff()), 'role manager lists staff');
select pg_temp.expect_error(format($q$select public.iam_grant_role(%L, 'owner')$q$, :MOD), 'cannot grant a role at or above your own');
select pg_temp.expect_error(format($q$select public.iam_grant_role(%L, 'admin')$q$, :OWN), 'cannot grant roles to yourself');
select pg_temp.ok((select count(*) = 1 from public.admin_audit_log where action = 'grant_role'), 'role grant audited');

select pg_temp.login(:MOD, 'aal2');
select pg_temp.ok((select count(*) >= 1 from public.reports), 'moderator reads reports');
select pg_temp.ok(public.has_permission('reports.resolve') and not public.has_permission('users.ban'), 'moderator has least privilege');
select pg_temp.expect_error(format($q$select public.admin_set_status(%L, 'active')$q$, :D), 'moderator cannot lift a ban');
select pg_temp.expect_error(format($q$select public.admin_set_status(%L, 'paused')$q$, :ADM), 'moderator cannot act on higher-ranked staff');
select pg_temp.ok((select count(*) = 0 from public.admin_audit_log), 'moderator cannot read audit log');

reset role;
update public.iam_user_roles set granted_at = now() - interval '2 days', expires_at = now() - interval '1 day' where user_id = :MOD;
select pg_temp.login(:MOD, 'aal2');
select pg_temp.ok(not public.has_permission('reports.read'), 'expired role grants nothing');

select pg_temp.login(:OWN, 'aal2');
select public.iam_revoke_role(:MOD, 'moderator', 'contract ended');
select pg_temp.ok((select count(*) = 1 from public.admin_audit_log where action = 'revoke_role'), 'role revoke audited');
select public.admin_update_settings(true, 15, 150, 5);
select pg_temp.ok((select messages_per_minute = 15 from public.app_settings), 'owner updates settings');
select pg_temp.login(:ADM, 'aal2');
select pg_temp.expect_error($q$select public.admin_update_settings(false, 15, 150, 5)$q$, 'admin cannot change settings');

-- Push tokens -------------------------------------------------------------
select pg_temp.login(:A);
select public.register_push_token('ExponentPushToken[aaaaaaaaaaaaaaaa]', 'ios');
select pg_temp.ok((select count(*) = 1 from public.push_tokens), 'user registers a push token');
select pg_temp.expect_error($q$select public.register_push_token('not-a-token', 'ios')$q$, 'malformed push token rejected');
select pg_temp.expect_error($q$insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[bbbbbbbbbbbbbbbb]', auth.uid(), 'ios')$q$, 'no direct token inserts');
select pg_temp.login(:B);
select pg_temp.ok((select count(*) = 0 from public.push_tokens), 'users cannot see others'' push tokens');
select public.register_push_token('ExponentPushToken[aaaaaaaaaaaaaaaa]', 'android');
select pg_temp.ok((select count(*) = 1 from public.push_tokens), 'token moves to the account now using the device');
select pg_temp.expect_error(format($q$update public.profiles set notify_messages = false, id_verified = true where id = %L$q$, :B), 'notification toggle grants nothing else');
update public.profiles set notify_messages = false where id = :B;
select pg_temp.ok((select not notify_messages from public.profiles where id = :B), 'user turns notifications off');

reset role;
\echo 'ALL SECURITY TESTS PASSED'
