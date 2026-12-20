-- Sample-data behaviour tests. Runs after migrations + seed.sql.
\set ON_ERROR_STOP on
set client_min_messages = notice;
create function pg_temp.login(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u::text, false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'aal', 'aal1')::text, false);
  perform set_config('role', 'authenticated', false);
end $$;
create function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;

reset role;
select pg_temp.ok((select count(*) = 12 from public.profiles where id in (select user_id from public.demo_bots)), 'seed loaded 12 sample people');
select pg_temp.ok((select bool_and(email_verified and phone_verified) from public.profiles where id in (select user_id from public.demo_bots)), 'sample people are contact-verified');

insert into auth.users (id, email, email_confirmed_at, phone, phone_confirmed_at)
values ('00000000-0000-0000-0000-0000000000e1', 'tester@x.edu', now(), '+15550009999', now());
\set E '''00000000-0000-0000-0000-0000000000e1'''
select pg_temp.login(:E);
insert into public.profiles (id, mode, display_name, age, gender, area, budget_max, move_in, sleep, cleanliness)
values (:E, 'needs_room', 'Tester', 24, 'Man', 'Vestal', 800, current_date + 20, 'Early bird', 4);
select pg_temp.ok((select count(*) >= 3 from public.get_candidates('has_room')), 'real user sees sample rooms in discovery');

-- Maya likes back; Priya (women only) never appears for a man; Ethan doesn't like back
select pg_temp.ok(public.like_profile('b0000000-0000-4000-8000-000000000001') is not null, 'liking a sample account that likes back creates a match');
select pg_temp.ok(not exists (select 1 from public.get_candidates('has_room') where id = 'b0000000-0000-4000-8000-000000000003'), 'sample preferences are respected');
select pg_temp.ok(public.like_profile('b0000000-0000-4000-8000-000000000006') is null, 'sample account without like-back does not match');

reset role;
update public.profiles set id_verified = true where id = :E;
select pg_temp.login(:E);
insert into public.messages (match_id, sender, body) select id, :E, 'Hi Maya!' from public.matches;
select pg_temp.ok((select count(*) = 2 from public.messages), 'sample account replied');
select pg_temp.ok((select body from public.messages where sender <> :E) like 'Hi! Thanks%', 'reply is the first line of its script');
select pg_temp.ok((select read_at is not null from public.messages where sender = :E), 'sample account marks your message read');
do $$ begin
  perform count(*) from public.demo_bots;
  raise exception 'FAIL: users can read sample-account config';
exception when insufficient_privilege then raise notice 'PASS (blocked): sample-account config is not readable by users';
end $$;
reset role;
\echo 'ALL SEED TESTS PASSED'
