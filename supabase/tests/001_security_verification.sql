-- Run the entire script as postgres in the Supabase SQL Editor after 001–008.
-- Not a migration. Run on a fresh connection, outside any other transaction.
-- A failed check raises an exception. On a persistent connection, ROLLBACK
-- before retrying. Never commit this script or run selected fragments.
-- Storage API transfers, file bytes and browser login are separate tests.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- Verify the real tables and privileges, independently of row counts.
do $$
declare
  rel regclass;
  cfg record;
  actor name;
  admin_id uuid;
begin
  foreach rel in array array[
    'portfolio_private.administrators'::regclass, 'public.site_settings'::regclass,
    'public.pages'::regclass, 'public.page_sections'::regclass,
    'public.projects'::regclass, 'public.project_sections'::regclass,
    'public.media'::regclass, 'public.media_references'::regclass
  ] loop
    if not (select relrowsecurity from pg_class where oid = rel) then
      raise exception 'RLS disabled on %', rel;
    end if;
    if has_any_column_privilege('anon',rel,'INSERT, UPDATE')
       or has_table_privilege('anon',rel,'DELETE, TRUNCATE, TRIGGER, REFERENCES')
       or has_table_privilege('authenticated',rel,'TRUNCATE, TRIGGER, REFERENCES') then
      raise exception 'Excessive client privileges on %', rel;
    end if;
  end loop;
  foreach actor in array array['anon','authenticated'] loop
    if has_any_column_privilege(actor,'portfolio_private.administrators','SELECT, INSERT, UPDATE')
       or has_table_privilege(actor,'portfolio_private.administrators','DELETE')
       or has_any_column_privilege(actor,'public.published_site_settings','INSERT, UPDATE')
       or has_table_privilege(actor,'public.published_site_settings','DELETE') then
      raise exception 'Unexpected membership or settings view grant for %', actor;
    end if;
  end loop;
  if has_any_column_privilege('anon','public.site_settings','SELECT')
     or has_function_privilege('anon','public.is_portfolio_admin()','EXECUTE')
     or not has_function_privilege('authenticated','public.is_portfolio_admin()','EXECUTE') then
    raise exception 'Private settings or administrator RPC grants failed';
  end if;

  select user_id into admin_id from portfolio_private.administrators
    where is_active order by created_at, user_id limit 1;
  if admin_id is null then raise exception 'No active administrator to test'; end if;
  perform set_config('checks.admin_id',admin_id::text,true);
  perform set_config('checks.run_id',gen_random_uuid()::text,true);
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{}',true);

  if not (select relrowsecurity from pg_class where oid = 'storage.objects'::regclass) then
    raise exception 'Storage RLS disabled';
  end if;
  for cfg in select * from (values
    ('portfolio-images',10485760,array['image/jpeg','image/png','image/webp']),
    ('portfolio-motion',26214400,array['image/gif','video/mp4']),
    ('portfolio-documents',5242880,array['application/pdf'])
  ) as b(bucket,bytes,types) loop
    if not exists (select from storage.buckets
        where id = cfg.bucket and name = cfg.bucket and public is false
          and file_size_limit = cfg.bytes and allowed_mime_types @> cfg.types
          and allowed_mime_types <@ cfg.types) then
      raise exception 'Bucket configuration mismatch: %', cfg.bucket;
    end if;
  end loop;

  for cfg in select * from (values
    ('portfolio_download','SELECT','PERMISSIVE',array['anon','authenticated']),
    ('portfolio_download_guard','SELECT','RESTRICTIVE',array['anon','authenticated']),
    ('portfolio_upload','INSERT','PERMISSIVE',array['authenticated']),
    ('portfolio_upload_guard','INSERT','RESTRICTIVE',array['anon','authenticated']),
    ('portfolio_remove','DELETE','PERMISSIVE',array['authenticated']),
    ('portfolio_remove_guard','DELETE','RESTRICTIVE',array['anon','authenticated']),
    ('portfolio_no_overwrite','UPDATE','RESTRICTIVE',array['anon','authenticated'])
  ) as p(policy_name,command_name,mode_name,actors) loop
    if not exists (select from pg_policies
      where schemaname = 'storage' and tablename = 'objects'
        and policyname = cfg.policy_name and cmd = cfg.command_name
        and permissive = cfg.mode_name and roles @> cfg.actors::name[]
        and roles <@ cfg.actors::name[]
        and (cmd = 'INSERT' or qual is not null)
        and (cmd in ('SELECT','DELETE') or with_check is not null)) then
      raise exception 'Missing or misconfigured policy: %', cfg.policy_name;
    end if;
  end loop;
end;
$$;

-- Use a real member ID with the authenticated role, never a service key.
set local role authenticated;
do $$
declare
  token text := current_setting('checks.run_id');
  asset uuid;
  game uuid;
  section uuid;
  home uuid;
  block_id uuid;
  object_key text := 'checks/' || token || '.webp';
begin
  perform set_config('request.jwt.claim.sub',current_setting('checks.admin_id'),true);
  if public.is_portfolio_admin() is not true then raise exception 'Active admin denied'; end if;
  if portfolio_private.storage_write_allowed('portfolio-images',object_key) is not true
     or portfolio_private.storage_write_allowed('portfolio-motion',object_key) is not false
     or portfolio_private.storage_key_valid('portfolio-images','../image.png') is not false then
    raise exception 'Storage upload or path checks failed';
  end if;

  update public.site_settings set is_published=true, email_visible=false,
    email='private@example.invalid', resume_visible=false, profiles_visible=true,
    social_profiles='[{"name":"Hidden","url":"https://hidden.invalid","visible":false},
      {"name":"Visible","url":"https://visible.invalid","internal":"private"}]'
    where id=1;
  if not found then raise exception 'Admin cannot edit settings or settings missing'; end if;

  update public.pages set is_visible=true where slug='/' returning id into home;
  if home is null then raise exception 'Admin cannot edit Home'; end if;
  insert into public.page_sections(page_id,section_type,heading,content,is_visible,display_order)
    select home,'text',token,'{"text":"Test"}',true,coalesce(max(display_order),0)+1
    from public.page_sections where page_id=home returning id into block_id;
  perform set_config('checks.block_id',block_id::text,true);

  insert into public.projects(title,slug,description,display_order,is_featured)
    select 'Security check',token,'Temporary test',coalesce(max(display_order),0)+1,true
    from public.projects returning id into game;
  perform set_config('checks.game_id',game::text,true);
  insert into public.project_sections(project_id,section_type,heading,content,display_order,is_visible)
    values (game,'overview','Overview','{"body":"Test"}',1,true) returning id into section;
  perform set_config('checks.section_id',section::text,true);

  insert into public.media(storage_path,mime_type,size_bytes)
    values (object_key,'image/webp',100) returning id into asset;
  perform set_config('checks.asset_id',asset::text,true);
  insert into public.media_references(media_id,project_section_id,is_visible)
    values (asset,section,true);
  if portfolio_private.storage_write_allowed('portfolio-images',object_key) is not false then
    raise exception 'Registered object can be removed or overwritten';
  end if;

  begin
    delete from public.media where id=asset;
    raise exception 'Referenced media deletion succeeded';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.media_references(media_id,project_section_id,page_section_id,display_order)
      values (asset,section,block_id,2);
    raise exception 'Attachment with two parents accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.project_sections(project_id,section_type,heading,display_order)
      values (game,'custom','Duplicate',1);
    raise exception 'Duplicate section order accepted';
  exception when unique_violation then null;
  end;
  begin
    update public.projects set external_links='[{"id":"x","label":"Test","url":"javascript:void(0)"}]'
      where id=game;
    raise exception 'Unsafe URL accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.media(storage_path,mime_type,size_bytes)
      values ('checks/' || token || '.pdf','application/pdf',5242881);
    raise exception 'Oversized resume accepted';
  exception when check_violation then null;
  end;
end;
$$;
reset role;

-- Use shared assertions for anonymous, non-admin and deactivated sessions.
-- These uncommitted helpers use caller privileges and disappear on rollback.
create function portfolio_private.verify_001_project_visibility(expect_game boolean, expect_section boolean)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  game uuid := current_setting('checks.game_id')::uuid;
  section uuid := current_setting('checks.section_id')::uuid;
  asset uuid := current_setting('checks.asset_id')::uuid;
begin
  if (exists (select from public.projects where id=game)) <> expect_game
     or (exists (select from public.project_sections where id=section)) <> expect_section
     or (exists (select from public.media_references where media_id=asset)) <> expect_section
     or (exists (select from public.media where id=asset)) <> expect_section then
    raise exception 'Project/section/media visibility failed for % (expected %, %)',
      current_user, expect_game, expect_section;
  end if;
end;
$$;

create function portfolio_private.verify_001_denied_writes()
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  game uuid := current_setting('checks.game_id')::uuid;
  section uuid := current_setting('checks.section_id')::uuid;
  asset uuid := current_setting('checks.asset_id')::uuid;
begin
  if public.is_portfolio_admin() is not false or exists (select from public.site_settings)
     or portfolio_private.storage_write_allowed('portfolio-images','checks/new.png') is not false then
    raise exception 'Unexpected admin privileges';
  end if;
  update public.site_settings set email_visible=true where id=1;
  if found then raise exception 'Unauthorized settings update'; end if;
  update public.pages set title='Unexpected' where slug='/';
  if found then raise exception 'Unauthorized page update'; end if;
  delete from public.page_sections where id=current_setting('checks.block_id')::uuid;
  if found then raise exception 'Unauthorized page section deletion'; end if;
  update public.projects set status='draft' where id=game;
  if found then raise exception 'Unauthorized project update'; end if;
  delete from public.project_sections where id=section;
  if found then raise exception 'Unauthorized case study deletion'; end if;
  update public.media set alt_text='Unexpected' where id=asset;
  if found then raise exception 'Unauthorized media update'; end if;
  delete from public.media_references where media_id=asset;
  if found then raise exception 'Unauthorized detachment'; end if;
  begin
    insert into public.project_sections(project_id,section_type,heading,display_order)
      values (game,'custom','Unexpected',2);
    raise exception 'Unauthorized section creation';
  exception when insufficient_privilege then null;
  end;
end;
$$;
revoke all on function portfolio_private.verify_001_project_visibility(boolean,boolean),
  portfolio_private.verify_001_denied_writes() from public, anon, authenticated;
grant execute on function portfolio_private.verify_001_project_visibility(boolean,boolean) to anon, authenticated;
grant execute on function portfolio_private.verify_001_denied_writes() to authenticated;

set local "request.jwt.claim.sub" = '';
set local role anon;
do $$
begin
  perform portfolio_private.verify_001_project_visibility(false,false);
  if not exists (select from public.published_site_settings
      where email is null and resume_path is null and social_profiles =
      '[{"name":"Visible","url":"https://visible.invalid","showInMenu":true}]'::jsonb)
     or not exists (select from public.page_sections where id=current_setting('checks.block_id')::uuid)
     or portfolio_private.storage_write_allowed('portfolio-images','checks/new.png') is not false
     or portfolio_private.storage_read_allowed('portfolio-images','checks/' || current_setting('checks.run_id') || '.webp') is not false then
    raise exception 'Anonymous settings, page or private file visibility failed';
  end if;
end;
$$;
reset role;

set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  perform portfolio_private.verify_001_project_visibility(false,false);
  perform portfolio_private.verify_001_denied_writes();
  perform set_config('request.jwt.claim.sub',current_setting('checks.admin_id'),true);
  update public.projects set status='published' where id=current_setting('checks.game_id')::uuid;
  update public.page_sections set is_visible=false where id=current_setting('checks.block_id')::uuid;
  update public.site_settings set is_published=false where id=1;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  perform portfolio_private.verify_001_project_visibility(true,true);
  perform portfolio_private.verify_001_denied_writes();
end;
$$;
reset role;
set local "request.jwt.claim.sub" = '';
set local role anon;
do $$
begin
  perform portfolio_private.verify_001_project_visibility(true,true);
  if exists (select from public.published_site_settings)
     or exists (select from public.page_sections where id=current_setting('checks.block_id')::uuid) then
    raise exception 'Unpublished settings or hidden section exposed';
  end if;
end;
$$;
reset role;

-- Deactivate the selected administrator inside this transaction only.
savepoint deactivation;
update portfolio_private.administrators set is_active=false
  where user_id=current_setting('checks.admin_id')::uuid;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub',current_setting('checks.admin_id'),true);
  perform portfolio_private.verify_001_denied_writes();
  perform portfolio_private.verify_001_project_visibility(true,true);
end;
$$;
rollback to savepoint deactivation;

set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub',current_setting('checks.admin_id'),true);
  if public.is_portfolio_admin() is not true then raise exception 'Admin restoration failed'; end if;
  update public.pages set is_visible=false where slug='/';
  update public.page_sections set is_visible=true where id=current_setting('checks.block_id')::uuid;
  update public.project_sections set is_visible=false where id=current_setting('checks.section_id')::uuid;
end;
$$;
reset role;
set local "request.jwt.claim.sub" = '';
set local role anon;
do $$
begin
  perform portfolio_private.verify_001_project_visibility(true,false);
  if exists (select from public.pages where slug='/')
     or exists (select from public.page_sections where id=current_setting('checks.block_id')::uuid) then
    raise exception 'Hidden Home or child section exposed';
  end if;
end;
$$;
reset role;

set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub',current_setting('checks.admin_id'),true);
  update public.project_sections set is_visible=true where id=current_setting('checks.section_id')::uuid;
  update public.projects set status='draft' where id=current_setting('checks.game_id')::uuid;
end;
$$;
reset role;
set local "request.jwt.claim.sub" = '';
set local role anon;
do $$
begin
  perform portfolio_private.verify_001_project_visibility(false,false);
end;
$$;
reset role;

set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub',current_setting('checks.admin_id'),true);
  delete from public.projects where id=current_setting('checks.game_id')::uuid;
  if not found or exists (select from public.project_sections where id=current_setting('checks.section_id')::uuid)
     or exists (select from public.media_references where media_id=current_setting('checks.asset_id')::uuid) then
    raise exception 'Project deletion or cascade failed';
  end if;
  delete from public.media where id=current_setting('checks.asset_id')::uuid;
  if not found then raise exception 'Detached media could not be deleted'; end if;
end;
$$;
reset role;

select 'PASS: database checks completed' as verification;
rollback;
