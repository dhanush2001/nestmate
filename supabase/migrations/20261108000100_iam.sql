-- =============================================================================
-- IAM: role-based access control for staff, enforced in the database.
--
--   * Roles (moderator < admin < owner) map to fine-grained permissions.
--   * Every staff permission requires an MFA-verified session (JWT aal = aal2),
--     so a stolen password or email code alone can never perform staff actions.
--   * Role grants can expire, can only be made by someone holding
--     roles.manage AND ranked above the role being granted, never to yourself,
--     and are written to the audit log. "owner" can only be assigned by SQL
--     (bootstrap), never through the API.
--   * Members (everyone else) have no role row and no staff permissions.
-- =============================================================================

-- Supabase exposes the verified JWT claims via auth.jwt().
create or replace function public.mfa_verified()
returns boolean
language sql stable set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

create table public.iam_roles (
  name text primary key,
  rank int not null unique check (rank > 0),
  description text not null
);

create table public.iam_permissions (
  name text primary key check (name ~ '^[a-z]+\.[a-z_]+$'),
  description text not null
);

create table public.iam_role_permissions (
  role text not null references public.iam_roles (name) on delete cascade,
  permission text not null references public.iam_permissions (name) on delete cascade,
  primary key (role, permission)
);

create table public.iam_user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null references public.iam_roles (name),
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  reason text check (char_length(reason) <= 500),
  primary key (user_id, role),
  check (expires_at is null or expires_at > granted_at)
);
create index iam_user_roles_role_idx on public.iam_user_roles (role);

insert into public.iam_roles (name, rank, description) values
  ('moderator', 10, 'Reviews reports; can pause or restore accounts'),
  ('admin',     20, 'Moderator powers plus bans, audit log and verification records'),
  ('owner',     30, 'Full control including staff roles and app settings');

insert into public.iam_permissions (name, description) values
  ('users.read',       'View any profile, including paused ones'),
  ('users.suspend',    'Pause or restore an account'),
  ('users.ban',        'Ban or unban an account'),
  ('reports.read',     'Read user reports'),
  ('reports.resolve',  'Action or dismiss reports'),
  ('identity.read',    'Read ID-verification status records'),
  ('audit.read',       'Read the staff audit log'),
  ('roles.manage',     'Grant and revoke staff roles'),
  ('settings.manage',  'Change app-wide safety settings');

insert into public.iam_role_permissions (role, permission)
select 'moderator', unnest(array['users.read', 'users.suspend', 'reports.read', 'reports.resolve'])
union all
select 'admin', unnest(array['users.read', 'users.suspend', 'users.ban', 'reports.read', 'reports.resolve', 'identity.read', 'audit.read'])
union all
select 'owner', name from public.iam_permissions;

-- Move anyone in the old admins table to the admin role.
insert into public.iam_user_roles (user_id, role, reason)
select user_id, 'admin', 'migrated from admins table' from public.admins
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Permission checks
-- ---------------------------------------------------------------------------
create or replace function public.has_permission(perm text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.mfa_verified() and exists (
    select 1
    from public.iam_user_roles ur
    join public.iam_role_permissions rp on rp.role = ur.role
    where ur.user_id = auth.uid()
      and (ur.expires_at is null or ur.expires_at > now())
      and rp.permission = perm
  );
$$;

-- Highest active role rank of the caller (0 = member). Requires MFA.
create or replace function public.my_role_rank()
returns int
language sql stable security definer set search_path = ''
as $$
  select case when not public.mfa_verified() then 0 else coalesce((
    select max(r.rank)
    from public.iam_user_roles ur join public.iam_roles r on r.name = ur.role
    where ur.user_id = auth.uid() and (ur.expires_at is null or ur.expires_at > now())
  ), 0) end;
$$;

-- Kept for compatibility: "staff who may see every profile".
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_permission('users.read');
$$;

-- What the caller holds, for the admin console (shows roles even before MFA
-- step-up so the console can prompt for it; permissions only after).
create or replace function public.iam_my_access()
returns table (roles text[], permissions text[], mfa boolean)
language sql stable security definer set search_path = ''
as $$
  select
    coalesce(array_agg(distinct ur.role) filter (where ur.role is not null), '{}'),
    case when public.mfa_verified()
      then coalesce(array_agg(distinct rp.permission) filter (where rp.permission is not null), '{}')
      else '{}'::text[] end,
    public.mfa_verified()
  from public.iam_user_roles ur
  left join public.iam_role_permissions rp on rp.role = ur.role
  where ur.user_id = auth.uid() and (ur.expires_at is null or ur.expires_at > now());
$$;

-- ---------------------------------------------------------------------------
-- Replace admin checks in policies and RPCs with explicit permissions
-- ---------------------------------------------------------------------------
drop policy if exists reports_admin_select on public.reports;
create policy reports_staff_select on public.reports for select to authenticated
  using (public.has_permission('reports.read'));

drop policy if exists audit_admin on public.admin_audit_log;
create policy audit_staff_select on public.admin_audit_log for select to authenticated
  using (public.has_permission('audit.read'));

drop policy if exists idv_self on public.identity_verifications;
create policy idv_self_or_staff on public.identity_verifications for select to authenticated
  using (user_id = auth.uid() or public.has_permission('identity.read'));

create or replace function public.admin_set_status(target uuid, new_status public.profile_status, note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare old_status public.profile_status;
begin
  select status into old_status from public.profiles where id = target;
  if old_status is null then raise exception 'no such user'; end if;
  -- banning, or lifting a ban, needs users.ban; pausing/restoring needs users.suspend
  if (new_status = 'banned' or old_status = 'banned') then
    if not public.has_permission('users.ban') then
      raise exception 'not authorized' using errcode = '42501';
    end if;
  elsif not public.has_permission('users.suspend') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  -- staff can't act on people ranked at or above themselves
  if exists (
    select 1 from public.iam_user_roles ur join public.iam_roles r on r.name = ur.role
    where ur.user_id = target and r.rank >= public.my_role_rank()
  ) or target = auth.uid() then
    raise exception 'cannot change status of this account' using errcode = '42501';
  end if;

  update public.profiles set status = new_status where id = target;
  if new_status = 'banned' then
    update public.matches set ended_at = now(), ended_by = auth.uid()
     where ended_at is null and target in (user_a, user_b);
  end if;
  insert into public.admin_audit_log (admin_id, action, target, details)
  values (auth.uid(), 'set_status', target,
          jsonb_build_object('from', old_status, 'to', new_status, 'note', note));
end $$;

create or replace function public.admin_resolve_report(report_id uuid, outcome text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.has_permission('reports.resolve') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if outcome not in ('actioned', 'dismissed') then
    raise exception 'bad outcome';
  end if;
  update public.reports set status = outcome, resolved_at = now(), resolved_by = auth.uid()
   where id = report_id and status = 'open';
  if not found then raise exception 'report not found or already resolved'; end if;
  insert into public.admin_audit_log (admin_id, action, target, details)
  values (auth.uid(), 'resolve_report', report_id, jsonb_build_object('outcome', outcome));
end $$;

-- ---------------------------------------------------------------------------
-- Role management
-- ---------------------------------------------------------------------------
create or replace function public.iam_grant_role(target uuid, role_name text, expires timestamptz default null, why text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare r_rank int;
begin
  if not public.has_permission('roles.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if target = auth.uid() then
    raise exception 'you cannot change your own roles' using errcode = '42501';
  end if;
  select rank into r_rank from public.iam_roles where name = role_name;
  if r_rank is null then raise exception 'unknown role'; end if;
  if r_rank >= public.my_role_rank() then
    raise exception 'you can only grant roles below your own' using errcode = '42501';
  end if;
  if expires is not null and expires <= now() then raise exception 'expiry must be in the future'; end if;
  if not exists (select 1 from auth.users where id = target) then raise exception 'no such user'; end if;

  insert into public.iam_user_roles (user_id, role, granted_by, expires_at, reason)
  values (target, role_name, auth.uid(), expires, why)
  on conflict (user_id, role) do update
    set granted_by = excluded.granted_by, granted_at = now(),
        expires_at = excluded.expires_at, reason = excluded.reason;

  insert into public.admin_audit_log (admin_id, action, target, details)
  values (auth.uid(), 'grant_role', target, jsonb_build_object('role', role_name, 'expires_at', expires, 'reason', why));
end $$;

create or replace function public.iam_revoke_role(target uuid, role_name text, why text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare r_rank int;
begin
  if not public.has_permission('roles.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select rank into r_rank from public.iam_roles where name = role_name;
  if r_rank is null then raise exception 'unknown role'; end if;
  if r_rank >= public.my_role_rank() then
    raise exception 'you can only revoke roles below your own' using errcode = '42501';
  end if;
  delete from public.iam_user_roles where user_id = target and role = role_name;
  insert into public.admin_audit_log (admin_id, action, target, details)
  values (auth.uid(), 'revoke_role', target, jsonb_build_object('role', role_name, 'reason', why));
end $$;

create or replace function public.admin_update_settings(
  p_require_id_to_message boolean, p_messages_per_minute int, p_likes_per_day int, p_reports_per_day int
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare before jsonb;
begin
  if not public.has_permission('settings.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_messages_per_minute not between 1 and 120 or p_likes_per_day not between 10 and 2000
     or p_reports_per_day not between 1 and 100 then
    raise exception 'setting out of range';
  end if;
  select to_jsonb(s) into before from public.app_settings s;
  update public.app_settings set
    require_id_to_message = p_require_id_to_message,
    messages_per_minute = p_messages_per_minute,
    likes_per_day = p_likes_per_day,
    reports_per_day = p_reports_per_day;
  insert into public.admin_audit_log (admin_id, action, details)
  values (auth.uid(), 'update_settings', jsonb_build_object('before', before));
end $$;

-- Look up an account by email when granting a role (role managers only).
create or replace function public.iam_find_user(p_email text)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid;
begin
  if not public.has_permission('roles.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select id into uid from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
  return uid;
end $$;

-- Staff list with emails, for the role-management screen.
create or replace function public.iam_list_staff()
returns table (user_id uuid, email text, role text, granted_at timestamptz, expires_at timestamptz, reason text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.has_permission('roles.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return query
    select ur.user_id, u.email::text, ur.role, ur.granted_at, ur.expires_at, ur.reason
    from public.iam_user_roles ur join auth.users u on u.id = ur.user_id
    order by ur.role, u.email;
end $$;

-- ---------------------------------------------------------------------------
-- Lock down the IAM tables
-- ---------------------------------------------------------------------------
alter table public.iam_roles enable row level security;
alter table public.iam_permissions enable row level security;
alter table public.iam_role_permissions enable row level security;
alter table public.iam_user_roles enable row level security;

revoke all on public.iam_roles, public.iam_permissions, public.iam_role_permissions, public.iam_user_roles
  from anon, authenticated;
grant select on public.iam_roles, public.iam_permissions, public.iam_role_permissions, public.iam_user_roles
  to authenticated;

create policy iam_roles_read on public.iam_roles for select to authenticated using (true);
create policy iam_perms_read on public.iam_permissions for select to authenticated using (true);
create policy iam_role_perms_read on public.iam_role_permissions for select to authenticated using (true);
create policy iam_user_roles_read on public.iam_user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_permission('roles.manage'));
-- No INSERT/UPDATE/DELETE grants: roles change only through the RPCs above.

-- Retire the old table.
drop policy if exists admins_self on public.admins;
drop table public.admins;

revoke execute on all functions in schema public from anon, public;
grant execute on function
  public.mfa_verified(), public.has_permission(text), public.my_role_rank(), public.is_admin(),
  public.iam_my_access(), public.admin_set_status(uuid, public.profile_status, text),
  public.admin_resolve_report(uuid, text), public.iam_grant_role(uuid, text, timestamptz, text),
  public.iam_revoke_role(uuid, text, text),
  public.admin_update_settings(boolean, int, int, int),
  public.iam_find_user(text), public.iam_list_staff(),
  public.viewer_is_trusted(), public.is_blocked_between(uuid, uuid), public.can_view_profile(uuid),
  public.is_match_participant(uuid), public.get_candidates(public.listing_mode, boolean, int),
  public.like_profile(uuid), public.set_profile_paused(boolean), public.end_match(uuid), public.my_matches()
to authenticated;
