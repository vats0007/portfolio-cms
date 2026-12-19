-- After migration 009, run the WHOLE file as postgres in a fresh Supabase SQL Editor query.
-- No Storage objects or policies are changed. The final ROLLBACK discards
-- the test metadata, temporary relations and simulated request settings.
-- This checks the SQL predicate, not what a real HTTP request sets.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $$
declare
  admin_id uuid;
  token text := gen_random_uuid()::text;
begin
  select user_id into admin_id from portfolio_private.administrators
    where is_active order by created_at, user_id limit 1;
  if admin_id is null then raise exception 'No active administrator available'; end if;
  perform set_config('diagnostic.admin_id', admin_id::text, true);
  perform set_config('diagnostic.slug', token, true);
  perform set_config('diagnostic.path', 'checks/' || token || '/sample.png', true);
end;
$$;

-- Evaluate both policies' shared predicate under the calling role's RLS.
-- The default view-owner permissions would invalidate anonymous checks.
create temporary view download_probe with (security_invoker = true) as
select current_user::text as actor,
       portfolio_private.is_admin() as is_admin,
       coalesce(nullif(storage.operation(), ''), '(unset)') as operation,
       (storage.allow_only_operation('storage.object.get_authenticated')
         or storage.allow_only_operation('object.get_authenticated_info')) as operation_matches,
       portfolio_private.storage_key_valid('portfolio-images', current_setting('diagnostic.path')) as key_valid,
       exists (
         select 1 from public.projects
         where slug = current_setting('diagnostic.slug')
           and cover_path = current_setting('diagnostic.path')
       ) as project_visible,
       exists (
         select 1 from public.media where storage_path = current_setting('diagnostic.path')
       ) as media_visible,
       portfolio_private.storage_read_allowed(
         'portfolio-images', current_setting('diagnostic.path')
       ) as read_allowed;

create temporary table download_results on commit drop as
  select 0 as step, ''::text as scenario, false as expected_visible,
         false as expected_download_op, false as expected_read, probe.*
  from pg_temp.download_probe probe with no data;

grant select on pg_temp.download_probe to anon, authenticated;
grant insert on pg_temp.download_results to anon, authenticated;

set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', current_setting('diagnostic.admin_id'), true);
  if not portfolio_private.is_admin() then raise exception 'Admin simulation failed'; end if;
  insert into public.media(storage_path, mime_type, size_bytes, width, height)
    values (current_setting('diagnostic.path'), 'image/png', 100, 32, 32);
  insert into public.projects(title, slug, description, display_order, status, cover_path)
    select 'Download diagnostic', current_setting('diagnostic.slug'), 'Temporary metadata',
           coalesce(max(display_order), 0) + 1, 'draft', current_setting('diagnostic.path')
    from public.projects;
end;
$$;
set local "storage.operation" = 'storage.object.get_authenticated';
insert into pg_temp.download_results
  select 1, 'Admin draft download', true, true, true, p.* from pg_temp.download_probe p;

reset role;
set local "request.jwt.claim.sub" = '';
set local "request.jwt.claims" = '{}';
set local role anon;
insert into pg_temp.download_results
  select 2, 'Visitor draft download', false, true, false, p.* from pg_temp.download_probe p;
set local "storage.operation" = 'object.get_authenticated_info';
insert into pg_temp.download_results
  select 7, 'Visitor draft info', false, true, false, p.* from pg_temp.download_probe p;
set local "storage.operation" = 'storage.object.get_authenticated';

reset role;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', current_setting('diagnostic.admin_id'), true);
  update public.projects set status = 'published'
    where slug = current_setting('diagnostic.slug') and cover_path = current_setting('diagnostic.path');
  if not found then raise exception 'Admin publication failed'; end if;
end;
$$;

reset role;
set local "request.jwt.claim.sub" = '';
set local role anon;
insert into pg_temp.download_results
  select 3, 'Visitor published download', true, true, true, p.* from pg_temp.download_probe p;
set local "storage.operation" = 'object.get_authenticated_info';
insert into pg_temp.download_results
  select 8, 'Visitor published info', true, true, true, p.* from pg_temp.download_probe p;
set local "storage.operation" = 'storage.object.get_authenticated';
set local "storage.operation" = 'storage.object.list';
insert into pg_temp.download_results
  select 4, 'Visitor published listing', true, false, false, p.* from pg_temp.download_probe p;
set local "storage.operation" = '';
insert into pg_temp.download_results
  select 5, 'Visitor missing operation', true, false, false, p.* from pg_temp.download_probe p;

reset role;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', current_setting('diagnostic.admin_id'), true);
  update public.projects set status = 'draft'
    where slug = current_setting('diagnostic.slug') and cover_path = current_setting('diagnostic.path');
  if not found then raise exception 'Admin unpublishing failed'; end if;
end;
$$;

reset role;
set local "request.jwt.claim.sub" = '';
set local role anon;
set local "storage.operation" = 'storage.object.get_authenticated';
insert into pg_temp.download_results
  select 6, 'Visitor after unpublishing', false, true, false, p.* from pg_temp.download_probe p;
set local "storage.operation" = 'object.get_authenticated_info';
insert into pg_temp.download_results
  select 9, 'Visitor unpublished info', false, true, false, p.* from pg_temp.download_probe p;
set local "storage.operation" = 'storage.object.get_authenticated';
reset role;

-- Return every scenario even if a predicate differs from its expected result.
select step, scenario,
       case when actor = (case when step = 1 then 'authenticated' else 'anon' end)
              and is_admin = (step = 1) and key_valid
              and operation_matches = expected_download_op
              and project_visible = expected_visible and media_visible = expected_visible
              and read_allowed = expected_read
            then 'PASS' else 'FAIL' end as result,
       actor, is_admin, operation, operation_matches, key_valid,
       project_visible, media_visible, read_allowed, expected_read
from pg_temp.download_results
order by step;
rollback;
