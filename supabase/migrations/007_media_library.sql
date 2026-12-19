-- Run once as postgres after 001–006. Metadata only: no Storage changes.
-- Keys are unique across buckets. The upload service must verify actual bytes,
-- MIME type and object existence before registering an upload.
begin;

-- Existing private files need verified metadata before foreign keys can be added.
do $$
begin
  if exists (select from public.projects where cover_path is not null)
     or exists (select from public.site_settings where resume_path is not null) then
    raise exception 'Register existing covers or resumes in a tailored migration before adding media foreign keys. Keep the existing paths.';
  end if;
end;
$$;

create table public.media (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique check (
    length(storage_path) <= 512 and
    storage_path ~ '^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*[.](jpg|jpeg|png|webp|gif|mp4|pdf)$'
  ),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  width integer check (width > 0),
  height integer check (height > 0),
  alt_text text not null default '' check (length(alt_text) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint media_dimensions check (
    (width is null) = (height is null) and
    (mime_type <> 'application/pdf' or width is null)
  ),
  constraint media_format check (case mime_type
    when 'image/jpeg' then storage_path ~ '[.]jpe?g$'
    when 'image/png' then storage_path ~ '[.]png$'
    when 'image/webp' then storage_path ~ '[.]webp$'
    when 'image/gif' then storage_path ~ '[.]gif$'
    when 'video/mp4' then storage_path ~ '[.]mp4$'
    when 'application/pdf' then storage_path ~ '[.]pdf$'
    else false end),
  constraint media_size check (size_bytes <= 1048576 * case
    when mime_type = 'application/pdf' then 5
    when mime_type in ('image/gif','video/mp4') then 25
    else 10 end)
);

-- Keep single-file slots from 003/005 authoritative. Their existing checks
-- restrict resumes to PDF and covers to images. Never overwrite old keys.
alter table public.projects add constraint project_cover_media
  foreign key (cover_path) references public.media(storage_path) on delete restrict;
alter table public.site_settings add constraint site_resume_media
  foreign key (resume_path) references public.media(storage_path) on delete restrict;
create index projects_by_cover on public.projects(cover_path) where cover_path is not null;

-- One media item can appear in several independently visible placements.
create table public.media_references (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.media(id) on delete restrict,
  page_section_id uuid references public.page_sections(id) on delete cascade,
  project_section_id uuid references public.project_sections(id) on delete cascade,
  step_id text check (step_id ~ '^[A-Za-z0-9_-]{1,100}$'),
  display_order integer not null default 1 check (display_order > 0),
  layout text not null default 'detail' check (layout in ('detail','wide','full')),
  caption text check (length(caption) <= 1000),
  alt_text text check (length(alt_text) <= 500),
  is_visible boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(page_section_id, project_section_id) = 1),
  check (step_id is null or (project_section_id is not null and display_order = 1)),
  constraint media_position unique nulls not distinct
    (page_section_id, project_section_id, step_id, display_order)
    deferrable initially immediate
);
create index references_by_media on public.media_references(media_id);
create index references_by_project_section on public.media_references(project_section_id);

alter table public.media enable row level security;
alter table public.media_references enable row level security;
revoke all on public.media, public.media_references from public, anon, authenticated, service_role;
grant select on public.media, public.media_references to anon, authenticated;
-- Immutable file identity: replace a file by registering a new object and relinking.
grant insert (storage_path, mime_type, size_bytes, width, height, alt_text),
  update (alt_text), delete on public.media to authenticated;
grant insert (media_id, page_section_id, project_section_id, step_id, display_order,
    layout, caption, alt_text, is_visible),
  update (media_id, display_order, layout, caption, alt_text, is_visible),
  delete on public.media_references to authenticated;

create policy manage_media on public.media for all to authenticated
  using ((select portfolio_private.is_admin()))
  with check ((select portfolio_private.is_admin()));
create policy manage_media_references on public.media_references for all to authenticated
  using ((select portfolio_private.is_admin()))
  with check ((select portfolio_private.is_admin()));

-- Parent tables already enforce page visibility and project publication via RLS.
-- Never consult media here: the media policy below reads these references.
create policy read_visible_placements on public.media_references
  for select to anon, authenticated using (
    is_visible and (
      exists (select 1 from public.page_sections s
        where s.id = media_references.page_section_id and s.is_visible)
      or exists (select 1 from public.project_sections s
        where s.id = media_references.project_section_id and s.is_visible
          and (media_references.step_id is null or
            s.content->'steps' @> jsonb_build_array(jsonb_build_object('id', media_references.step_id))))
    )
  );

create policy read_attached_media on public.media for select to anon, authenticated
  using (
    exists (select 1 from public.media_references r where r.media_id = media.id)
    or exists (select 1 from public.projects p
      where p.cover_path = media.storage_path and p.status = 'published')
    or exists (select 1 from public.published_site_settings s
      where s.resume_path = media.storage_path)
  );

create trigger touch_media before update on public.media
  for each row execute function portfolio_private.touch_page();
create trigger touch_media_reference before update on public.media_references
  for each row execute function portfolio_private.touch_page();

-- PDFs belong only in the resume slot. Lock the section while checking step IDs
-- so an edit cannot remove a step concurrently with a new attachment.
create function portfolio_private.validate_media_reference()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  steps jsonb;
begin
  if exists (select from public.media where id = new.media_id and mime_type = 'application/pdf') then
    raise exception 'PDF files belong in the resume slot' using errcode = '23514';
  end if;
  if new.step_id is not null then
    select content->'steps' into steps from public.project_sections
      where id = new.project_section_id for update;
    if (steps @> jsonb_build_array(jsonb_build_object('id', new.step_id))) is not true then
      raise exception 'Unknown development step' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create function portfolio_private.protect_attached_steps()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if exists (
    select from public.media_references r
    where r.project_section_id = new.id and r.step_id is not null
      and (new.content->'steps' @> jsonb_build_array(jsonb_build_object('id',r.step_id))) is not true
  ) then
    raise exception 'Detach media before removing or renaming a development step'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function portfolio_private.validate_media_reference(),
  portfolio_private.protect_attached_steps() from public, anon, authenticated;
create trigger validate_media_reference before insert or update on public.media_references
  for each row execute function portfolio_private.validate_media_reference();
create trigger protect_attached_steps before update of content on public.project_sections
  for each row execute function portfolio_private.protect_attached_steps();

-- All tests use temporary database rows only. No Storage objects are touched.
savepoint media_checks;
set local role authenticated;
do $$
declare
  picture uuid;
  clip uuid;
  document_id uuid;
  project uuid;
  section_id uuid;
  hero_id uuid;
begin
  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  insert into public.media(storage_path,mime_type,size_bytes,width,height)
    values ('test/art.webp','image/webp',10485760,800,450) returning id into picture;
  insert into public.media(storage_path,mime_type,size_bytes)
    values ('test/clip.mp4','video/mp4',26214400) returning id into clip;
  insert into public.media(storage_path,mime_type,size_bytes)
    values ('test/resume.pdf','application/pdf',5242880) returning id into document_id;
  begin
    insert into public.media(storage_path,mime_type,size_bytes)
      values ('test/oversize.gif','image/gif',26214401);
    raise exception 'Oversized GIF accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.media(storage_path,mime_type,size_bytes)
      values ('test/wrong.png','application/pdf',100);
    raise exception 'Mismatched extension accepted';
  exception when check_violation then null;
  end;

  insert into public.projects(title, slug, description, display_order, cover_path)
    select 'Media fixture',gen_random_uuid()::text,'Example',coalesce(max(display_order),0)+1,'test/art.webp'
    from public.projects returning id into project;
  perform set_config('portfolio_test.media_project', project::text, true);
  update public.site_settings set resume_path = 'test/resume.pdf', is_published = true,
    resume_visible = false where id = 1;
  if not found then raise exception 'Resume assignment failed'; end if;
  begin
    delete from public.media where id = document_id;
    raise exception 'Referenced resume deletion allowed';
  exception when foreign_key_violation or restrict_violation then null;
  end;
  begin
    delete from public.media where id = picture;
    raise exception 'Referenced cover deletion allowed';
  exception when foreign_key_violation or restrict_violation then null;
  end;

  insert into public.project_sections(project_id,section_type,heading,content,display_order,is_visible)
    values (project,'development-process','Process',
      '{"steps":[{"id":"prototype","body":"Example"}]}',1,true) returning id into section_id;
  insert into public.media_references(media_id,project_section_id,step_id,is_visible)
    values (clip,section_id,'prototype',true);
  begin
    delete from public.media where id = clip;
    raise exception 'Attached clip deletion allowed';
  exception when foreign_key_violation or restrict_violation then null;
  end;
  begin
    update public.project_sections set content = '{}' where id = section_id;
    raise exception 'Attached step removal allowed';
  exception when check_violation then null;
  end;
  begin
    insert into public.media_references(media_id,project_section_id,step_id)
      values (picture,section_id,'missing');
    raise exception 'Unknown step accepted';
  exception when check_violation then null;
  end;
  insert into public.media_references(media_id,project_section_id,display_order,is_visible)
    values (picture,section_id,1,true),(clip,section_id,2,false);
  begin
    insert into public.media_references(media_id,project_section_id,display_order)
      values (document_id,section_id,3);
    raise exception 'PDF gallery attachment allowed';
  exception when check_violation then null;
  end;

  -- Create a temporary section rather than depending on editable page content.
  update public.pages set is_visible = false where slug = '/';
  insert into public.page_sections(page_id,section_type,heading,content,display_order,is_visible)
    select p.id,'text','Media fixture','{"text":"Example"}',
      (select coalesce(max(display_order),0)+1 from public.page_sections where page_id=p.id),true
    from public.pages p where p.slug = '/' returning id into hero_id;
  insert into public.media_references(media_id,page_section_id,is_visible)
    values (picture,hero_id,true);

  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if exists (select from public.media) or exists (select from public.media_references) then
    raise exception 'Hidden assets exposed to non-admin';
  end if;
  begin
    insert into public.media(storage_path,mime_type,size_bytes)
      values ('test/unexpected.png','image/png',100);
    raise exception 'Non-admin registration allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role anon;
do $$
begin
  if exists (select from public.media) or exists (select from public.media_references)
     or has_any_column_privilege(current_user,'public.media','INSERT, UPDATE')
     or has_any_column_privilege(current_user,'public.media_references','INSERT, UPDATE')
     or has_table_privilege(current_user,'public.media','DELETE, TRUNCATE')
     or has_table_privilege(current_user,'public.media_references','DELETE, TRUNCATE') then
    raise exception 'Anonymous visibility or grants failed';
  end if;
end;
$$;

reset role;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  update public.projects set status = 'published'
    where id = current_setting('portfolio_test.media_project')::uuid;
  update public.site_settings set resume_visible = true where id = 1;
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  update public.media set alt_text = 'Unexpected' where storage_path = 'test/art.webp';
  if found then raise exception 'Non-admin media update allowed'; end if;
  delete from public.media_references where step_id = 'prototype';
  if found then raise exception 'Non-admin detachment allowed'; end if;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if (select count(*) from public.media) <> 3
     or (select count(*) from public.media_references) <> 2
     or exists (select from public.media_references where page_section_id is not null or not is_visible) then
    raise exception 'Published asset filtering failed';
  end if;
end;
$$;

reset role;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  delete from public.projects where id = current_setting('portfolio_test.media_project')::uuid;
  if exists (select from public.media_references where project_section_id is not null) then
    raise exception 'Project deletion left orphan placements';
  end if;
  delete from public.media where storage_path = 'test/clip.mp4';
  if not found then raise exception 'Unused media could not be removed'; end if;
  update public.pages set is_visible = true where slug = '/';
  update public.site_settings set is_published = false where id = 1;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if (select count(*) from public.media) <> 1
     or not exists (select from public.media where storage_path = 'test/art.webp')
     or (select count(*) from public.media_references where page_section_id is not null) <> 1 then
    raise exception 'Page reuse or unpublished resume filtering failed';
  end if;
end;
$$;
rollback to savepoint media_checks;
notify pgrst, 'reload schema';
commit;
