-- Run as postgres after 008. Both private download routes can check object
-- info before serving bytes. Keep the same caller RLS for both operations.
begin;

create or replace function portfolio_private.storage_read_allowed(bucket text, object_key text)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select portfolio_private.is_admin() or (
    (storage.allow_only_operation('storage.object.get_authenticated')
      or storage.allow_only_operation('object.get_authenticated_info'))
    and portfolio_private.storage_key_valid(bucket, object_key)
    and exists (select from public.media m where m.storage_path = object_key)
  );
$$;

-- Fail the migration if the real helper or media RLS gives unexpected results.
-- Roll back the fixture before committing the function change.
savepoint info_checks;
do $$
declare
  token text := gen_random_uuid()::text;
  admin_id uuid;
begin
  select user_id into admin_id from portfolio_private.administrators
    where is_active order by created_at, user_id limit 1;
  if admin_id is null then raise exception 'No active administrator'; end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('checks.info_path', 'checks/' || token || '/sample.png', true);
  perform set_config('checks.info_slug', token, true);
end;
$$;

set local role authenticated;
insert into public.media(storage_path, mime_type, size_bytes, width, height)
  values (current_setting('checks.info_path'), 'image/png', 100, 32, 32);
insert into public.projects(title, slug, description, display_order, status, cover_path)
  select 'Info test', current_setting('checks.info_slug'), 'Temporary metadata',
         coalesce(max(display_order), 0) + 1, 'published', current_setting('checks.info_path')
  from public.projects;

reset role;
set local "request.jwt.claim.sub" = '';
set local "request.jwt.claims" = '{}';
set local role anon;
do $$
declare
  path text := current_setting('checks.info_path');
  op text;
begin
  if portfolio_private.is_admin() is not false then raise exception 'Invalid visitor'; end if;
  foreach op in array array['object.get_authenticated_info','storage.object.get_authenticated_info',
      'storage.object.get_authenticated','storage.object.list','storage.object.list_v2',
      'storage.object.sign',''] loop
    perform set_config('storage.operation', op, true);
    if portfolio_private.storage_read_allowed('portfolio-images', path)
       is distinct from (op in ('object.get_authenticated_info',
           'storage.object.get_authenticated_info','storage.object.get_authenticated'))
       or portfolio_private.storage_read_allowed('portfolio-motion', path) is not false
       or portfolio_private.storage_read_allowed('portfolio-images', path || '.png') is not false then
      raise exception 'Unexpected visitor permission for operation "%"', op;
    end if;
  end loop;
end;
$$;
reset role;
rollback to savepoint info_checks;
commit;
