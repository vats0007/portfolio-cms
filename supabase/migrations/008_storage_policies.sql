-- Run ONCE as postgres after 001–007. First create these PRIVATE buckets in
-- Supabase Dashboard > Storage > New bucket. Enable size and MIME restrictions.
-- Name                 Limit (bytes)     Allowed MIME types
-- portfolio-images     10 MB (10485760)  image/jpeg, image/png, image/webp
-- portfolio-motion     25 MB (26214400)  image/gif, video/mp4
-- portfolio-documents   5 MB (5242880)   application/pdf
-- The project-wide maximum must also allow 25 MB for the largest uploads.
-- This migration never writes to storage.buckets or storage.objects.
-- Upload new unique keys with upsert:false. Verify file bytes before registering
-- metadata in public.media. For removal: detach, delete metadata, then remove
-- the object with the Storage API. Retry orphan cleanup if the last step fails.
begin;

do $$
declare
  expected record;
begin
  if not exists (select from pg_class where oid = 'storage.objects'::regclass and relrowsecurity) then
    raise exception 'Storage object RLS must be enabled';
  end if;
  -- Resolve the helper before installing any policies.
  perform storage.allow_only_operation('storage.object.get_authenticated');
  for expected in select * from (values
    ('portfolio-images',10485760,array['image/jpeg','image/png','image/webp']),
    ('portfolio-motion',26214400,array['image/gif','video/mp4']),
    ('portfolio-documents',5242880,array['application/pdf'])
  ) as config(bucket, max_bytes, types) loop
    if not exists (
      select from storage.buckets b
      where b.id = expected.bucket and b.name = expected.bucket
        and b.public is false and b.file_size_limit = expected.max_bytes
        and b.allowed_mime_types @> expected.types and b.allowed_mime_types <@ expected.types
    ) then
      raise exception 'Check bucket %, private status, byte limit % and MIME types %',
        expected.bucket, expected.max_bytes, expected.types;
    end if;
  end loop;
end;
$$;

-- A storage_path is globally unique in 007. Map each extension to exactly
-- one bucket so a matching name in a different bucket cannot grant a read.
create function portfolio_private.storage_key_valid(bucket text, object_key text)
returns boolean language sql immutable strict set search_path = ''
as $$
  select length(object_key) <= 512
    and object_key ~ '^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*[.][a-z0-9]+$'
    and case bucket
      when 'portfolio-images' then object_key ~ '[.](jpg|jpeg|png|webp)$'
      when 'portfolio-motion' then object_key ~ '[.](gif|mp4)$'
      when 'portfolio-documents' then object_key ~ '[.]pdf$'
      else false end;
$$;

-- SECURITY INVOKER is essential: 007 filters media through publication,
-- section visibility and resume settings for the actual requesting role.
create function portfolio_private.storage_read_allowed(bucket text, object_key text)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select portfolio_private.is_admin() or (
    storage.allow_only_operation('storage.object.get_authenticated')
    and portfolio_private.storage_key_valid(bucket, object_key)
    and exists (select from public.media m where m.storage_path = object_key)
  );
$$;

-- An admin sees every media record. Do not allow an INSERT into a registered
-- key or DELETE of an object until the FK-protected metadata has been removed.
create function portfolio_private.storage_write_allowed(bucket text, object_key text)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select portfolio_private.is_admin()
    and portfolio_private.storage_key_valid(bucket, object_key)
    and not exists (select from public.media m where m.storage_path = object_key);
$$;

revoke all on function portfolio_private.storage_key_valid(text,text),
  portfolio_private.storage_read_allowed(text,text),
  portfolio_private.storage_write_allowed(text,text) from public, anon, authenticated;
grant execute on function portfolio_private.storage_key_valid(text,text),
  portfolio_private.storage_read_allowed(text,text),
  portfolio_private.storage_write_allowed(text,text) to anon, authenticated;

-- Pair scoped grants with restrictive guards. Other permissive policies must
-- not widen portfolio access. Other buckets retain their original behavior.
create policy portfolio_download on storage.objects for select to anon, authenticated
  using (bucket_id in ('portfolio-images','portfolio-motion','portfolio-documents')
    and portfolio_private.storage_read_allowed(bucket_id, name));
create policy portfolio_download_guard on storage.objects as restrictive
  for select to anon, authenticated
  using (bucket_id not in ('portfolio-images','portfolio-motion','portfolio-documents')
    or portfolio_private.storage_read_allowed(bucket_id, name));

create policy portfolio_upload on storage.objects for insert to authenticated
  with check (bucket_id in ('portfolio-images','portfolio-motion','portfolio-documents')
    and portfolio_private.storage_write_allowed(bucket_id, name));
create policy portfolio_upload_guard on storage.objects as restrictive
  for insert to anon, authenticated
  with check (bucket_id not in ('portfolio-images','portfolio-motion','portfolio-documents')
    or portfolio_private.storage_write_allowed(bucket_id, name));

create policy portfolio_remove on storage.objects for delete to authenticated
  using (bucket_id in ('portfolio-images','portfolio-motion','portfolio-documents')
    and portfolio_private.storage_write_allowed(bucket_id, name));
create policy portfolio_remove_guard on storage.objects as restrictive
  for delete to anon, authenticated
  using (bucket_id not in ('portfolio-images','portfolio-motion','portfolio-documents')
    or portfolio_private.storage_write_allowed(bucket_id, name));

-- Block overwrite, move and upsert in both directions, including cross-bucket moves.
create policy portfolio_no_overwrite on storage.objects as restrictive
  for update to anon, authenticated
  using (bucket_id not in ('portfolio-images','portfolio-motion','portfolio-documents'))
  with check (bucket_id not in ('portfolio-images','portfolio-motion','portfolio-documents'));

-- Test predicates and dependencies only. Actual transfers require Storage API tests.
savepoint storage_checks;
do $$
begin
  if not portfolio_private.storage_key_valid('portfolio-images','covers/game-01.jpeg')
     or not portfolio_private.storage_key_valid('portfolio-images','gallery/image.webp')
     or not portfolio_private.storage_key_valid('portfolio-motion','steps/demo.gif')
     or not portfolio_private.storage_key_valid('portfolio-motion','steps/demo.mp4')
     or not portfolio_private.storage_key_valid('portfolio-documents','resume.pdf')
     or portfolio_private.storage_key_valid('portfolio-motion','image.png')
     or portfolio_private.storage_key_valid('portfolio-images','../file.png')
     or portfolio_private.storage_key_valid('portfolio-images','cover.jpg.exe')
     or portfolio_private.storage_key_valid('portfolio-documents','https://example.org/file.pdf')
     or portfolio_private.storage_key_valid('other','cover.png') then
    raise exception 'Storage path validation failed';
  end if;
  perform set_config('portfolio_test.object_key', 'checks/' || gen_random_uuid()::text || '.png', true);
end;
$$;

set local role authenticated;
do $$
declare
  key_name text := current_setting('portfolio_test.object_key');
begin
  perform set_config('request.jwt.claim.sub','__ADMIN_UID__',true);
  if portfolio_private.storage_write_allowed('portfolio-images', key_name) is not true
     or portfolio_private.storage_read_allowed('portfolio-images', key_name) is not true
     or portfolio_private.storage_write_allowed('portfolio-motion', key_name) is not false then
    raise exception 'Admin permissions or bucket separation failed';
  end if;
  insert into public.media(storage_path,mime_type,size_bytes) values (key_name,'image/png',100);
  if portfolio_private.storage_write_allowed('portfolio-images', key_name) is not false then
    raise exception 'Registered media could be deleted or overwritten';
  end if;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  if portfolio_private.storage_write_allowed('portfolio-images', key_name) is not false
     or portfolio_private.storage_read_allowed('portfolio-images', key_name) is not false then
    raise exception 'Non-admin access to private media';
  end if;
end;
$$;

reset role;
set local role anon;
do $$
declare
  key_name text := current_setting('portfolio_test.object_key');
begin
  if portfolio_private.storage_read_allowed('portfolio-images',key_name) is not false
     or portfolio_private.storage_write_allowed('portfolio-images',key_name) is not false then
    raise exception 'Anonymous access to private media';
  end if;
end;
$$;
rollback to savepoint storage_checks;
commit;
