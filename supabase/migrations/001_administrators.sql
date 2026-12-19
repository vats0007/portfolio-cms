-- Run once as postgres in the portfolio project's Supabase SQL Editor.
-- Keep portfolio_private out of the Data API's exposed schemas.
begin;

create schema portfolio_private;
revoke all on schema portfolio_private from public, anon, authenticated, service_role;

create table portfolio_private.administrators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

-- No client policies: only trusted database operations manage membership.
alter table portfolio_private.administrators enable row level security;
revoke all on table portfolio_private.administrators
  from public, anon, authenticated, service_role;

-- The foreign key stops deployment if this account is absent from the project.
insert into portfolio_private.administrators (user_id, is_active)
values ('__ADMIN_UID__', true);

-- Future RLS policies can use (select portfolio_private.is_admin()).
-- Never accept a caller-supplied user ID or return the membership list.
create function portfolio_private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from portfolio_private.administrators as administrator
    where administrator.user_id = (select auth.uid())
      and administrator.is_active
  );
$$;

revoke all on function portfolio_private.is_admin()
  from public, anon, authenticated, service_role;
grant usage on schema portfolio_private to anon, authenticated;
grant execute on function portfolio_private.is_admin() to anon, authenticated;

-- Test with transaction-local simulated identities. No auth.users rows change.
savepoint permission_checks;
set local role anon;
do $$
begin
  if portfolio_private.is_admin() is not false
     or has_table_privilege(current_user, 'portfolio_private.administrators',
       'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') then
    raise exception 'Anonymous access check failed';
  end if;
end;
$$;

reset role;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if portfolio_private.is_admin() is not false then
    raise exception 'Non-administrator access check failed';
  end if;

  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  if portfolio_private.is_admin() is not true then
    raise exception 'Administrator access check failed';
  end if;
  if has_table_privilege(current_user, 'portfolio_private.administrators',
       'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') then
    raise exception 'Authenticated clients must not have direct membership access';
  end if;
end;
$$;

reset role;
update portfolio_private.administrators set is_active = false
where user_id = '__ADMIN_UID__';

set local role authenticated;
do $$
begin
  if portfolio_private.is_admin() is not false then
    raise exception 'Disabled administrator access check failed';
  end if;
end;
$$;

-- Restore the active account and discard simulated claims and role changes.
rollback to savepoint permission_checks;
commit;
