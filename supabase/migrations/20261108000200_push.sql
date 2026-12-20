-- =============================================================================
-- Push notifications: Expo push tokens per device.
-- Notifications are sent by the Next.js API (/api/push/webhook), triggered by
-- Supabase Database Webhooks on INSERT into public.matches and public.messages.
-- Notification text never includes message content.
-- =============================================================================

create table public.push_tokens (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;
grant select, delete on public.push_tokens to authenticated;
create policy push_tokens_own_select on public.push_tokens for select to authenticated using (user_id = auth.uid());
create policy push_tokens_own_delete on public.push_tokens for delete to authenticated using (user_id = auth.uid());

-- A device may switch accounts, so registering moves the token to the caller.
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if (select count(*) from public.push_tokens where user_id = auth.uid()) >= 10 then
    delete from public.push_tokens where token = (
      select token from public.push_tokens where user_id = auth.uid() order by updated_at asc limit 1);
  end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;

-- Per-user notification preference.
alter table public.profiles add column notify_messages boolean not null default true;
grant update (notify_messages) on public.profiles to authenticated;

revoke execute on function public.register_push_token(text, text) from anon, public;
grant execute on function public.register_push_token(text, text) to authenticated;
