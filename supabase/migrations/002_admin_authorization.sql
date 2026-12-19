-- Run once as postgres after 001_administrators.sql.
-- Only this no-argument boolean check is exposed through the Data API.
begin;

create function public.is_portfolio_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select portfolio_private.is_admin();
$$;

revoke all on function public.is_portfolio_admin()
  from public, anon, authenticated, service_role;
grant execute on function public.is_portfolio_admin() to authenticated;

-- Abort installation if grants or identity checks are incorrect.
do $$
begin
  if has_function_privilege('anon', 'public.is_portfolio_admin()', 'EXECUTE') then
    raise exception 'Anonymous callers must not execute the admin check';
  end if;
  if not exists (
    select 1 from portfolio_private.administrators
    where user_id = '__ADMIN_UID__' and is_active
  ) then
    raise exception 'Expected active administrator from migration 001';
  end if;
end;
$$;

-- Simulate request identities without modifying any existing account.
savepoint authorization_checks;
set local role authenticated;
do $$
begin
  if has_table_privilege(current_user, 'portfolio_private.administrators',
      'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') then
    raise exception 'Direct membership access must remain blocked';
  end if;

  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if public.is_portfolio_admin() is not false then
    raise exception 'Non-administrator check failed';
  end if;

  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  if public.is_portfolio_admin() is not true then
    raise exception 'Active administrator check failed';
  end if;
end;
$$;

reset role;
update portfolio_private.administrators set is_active = false
where user_id = '__ADMIN_UID__';

set local role authenticated;
do $$
begin
  if public.is_portfolio_admin() is not false then
    raise exception 'Disabled administrator check failed';
  end if;
end;
$$;

-- Undo the temporary status change, role switch and simulated claims.
rollback to savepoint authorization_checks;
notify pgrst, 'reload schema';
commit;
