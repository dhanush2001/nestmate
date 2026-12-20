-- Removes all sample people and their behaviour (run before a real launch).
drop trigger if exists demo_bot_like_back on public.likes;
drop trigger if exists demo_bot_reply on public.messages;
drop function if exists public.demo_bot_like_back();
drop function if exists public.demo_bot_reply();
delete from auth.users where id in (select user_id from public.demo_bots);
drop table if exists public.demo_bot_replies;
drop table if exists public.demo_bots;
