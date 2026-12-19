-- Run once as postgres after 001–005. No permanent sample rows.
begin;

-- A paragraph is a plain string or an array of projectText.jsx spans.
create function portfolio_private.section_text_valid(part jsonb)
returns boolean language sql immutable strict set search_path = ''
as $$
  select case jsonb_typeof(part)
    when 'string' then (part #>> '{}') ~ '[^[:space:]]'
    when 'array' then jsonb_array_length(part) > 0
      and portfolio_private.project_items_valid(part, false)
    else false
  end;
$$;

-- Match ProjectSections.jsx. Attach media separately by section UUID and
-- optional step ID in the media migration. Do not embed storage URLs or notes.
create function portfolio_private.section_content_valid(body jsonb)
returns boolean language plpgsql immutable strict set search_path = ''
as $$
declare
  group_name text;
  block jsonb;
  blocks jsonb;
begin
  if jsonb_typeof(body) <> 'object' or octet_length(body::text) > 131072 then
    return false;
  end if;
  if body - array['body','paragraphs','items','steps','links'] <> '{}'::jsonb then
    return false;
  end if;
  if body ? 'body' and not portfolio_private.section_text_valid(body->'body') then
    return false;
  end if;
  if body ? 'links' and not portfolio_private.project_items_valid(body->'links', true) then
    return false;
  end if;
  foreach group_name in array array['paragraphs','items','steps'] loop
    blocks := body->group_name;
    if blocks is null then continue; end if;
    if jsonb_typeof(blocks) <> 'array' then return false; end if;
    for block in select value from jsonb_array_elements(blocks) loop
      if group_name = 'paragraphs' then
        if not portfolio_private.section_text_valid(block) then return false; end if;
        continue;
      end if;
      if jsonb_typeof(block) <> 'object' then return false; end if;
      if block - array['id','title','body'] <> '{}'::jsonb
         or jsonb_typeof(block->'id') is distinct from 'string'
         or block->>'id' !~ '^[A-Za-z0-9_-]{1,100}$'
         or not (block ?| array['title','body']) then return false; end if;
      if block ? 'title' and (jsonb_typeof(block->'title') <> 'string'
         or length(block->>'title') > 160 or block->>'title' !~ '[^[:space:]]') then
        return false;
      end if;
      if block ? 'body' and not portfolio_private.section_text_valid(block->'body') then
        return false;
      end if;
    end loop;
    if group_name <> 'paragraphs' and jsonb_array_length(blocks) <>
      (select count(distinct (value->>'id')) from jsonb_array_elements(blocks)) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

revoke all on function portfolio_private.section_text_valid(jsonb),
  portfolio_private.section_content_valid(jsonb) from public, anon;
grant execute on function portfolio_private.section_text_valid(jsonb),
  portfolio_private.section_content_valid(jsonb) to authenticated;

create table public.project_sections (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  section_type text not null check (section_type in (
    'overview', 'contributions', 'development-process', 'technical', 'challenges',
    'gallery', 'results', 'links', 'custom'
  )),
  heading text not null check (length(heading) <= 160 and heading ~ '[^[:space:]]'),
  layout text not null default 'full' check (layout in ('full','split','gallery')),
  -- Adjacent split sections share a row when their pair keys match.
  pair_key text check (pair_key ~ '^[a-z][a-z0-9-]{0,63}$'),
  constraint split_pair check ((layout = 'split') = (pair_key is not null)),
  content jsonb not null default '{}'::jsonb
    check (portfolio_private.section_content_valid(content) is true),
  is_visible boolean not null default false,
  display_order integer not null check (display_order > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_section_position unique (project_id, display_order)
    deferrable initially immediate
);

alter table public.project_sections enable row level security;
revoke all on public.project_sections from public, anon, authenticated, service_role;
grant select on public.project_sections to anon, authenticated;
grant insert (project_id, section_type, heading, layout, pair_key, content, is_visible, display_order),
  update (section_type, heading, layout, pair_key, content, is_visible, display_order),
  delete on public.project_sections to authenticated;

create policy read_published_sections on public.project_sections
  for select to anon, authenticated
  using (is_visible and exists (
    select 1 from public.projects p
    where p.id = project_sections.project_id and p.status = 'published'
  ));
create policy manage_project_sections on public.project_sections
  for all to authenticated
  using ((select portfolio_private.is_admin()))
  with check ((select portfolio_private.is_admin()));

-- Reuse the updated_at trigger from migration 004.
create trigger touch_project_section before update on public.project_sections
  for each row execute function portfolio_private.touch_page();

-- Exercise the real client roles inside a savepoint. Random slugs and new
-- positions keep the checks independent of any existing portfolio entries.
savepoint section_checks;
set local role authenticated;
do $$
declare
  draft_id uuid;
  published_id uuid;
  first_position integer;
begin
  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  select coalesce(max(display_order), 0) + 1 into first_position from public.projects;
  insert into public.projects (title, slug, display_order)
    values ('Draft fixture', gen_random_uuid()::text, first_position) returning id into draft_id;
  insert into public.projects (title, slug, display_order, status, description)
    values ('Published fixture', gen_random_uuid()::text, first_position + 1, 'published', 'Example')
    returning id into published_id;
  perform set_config('portfolio_test.published_id', published_id::text, true);

  insert into public.project_sections (project_id, section_type, heading, display_order,
      layout, pair_key, is_visible, content) values
    (draft_id,'overview','Draft only',1,'full',null,true,'{"body":"Draft"}'),
    (published_id,'overview','Overview',1,'split','work',true,'{"body":"Introduction"}'),
    (published_id,'contributions','Work',2,'split','work',true,
      '{"items":[{"id":"feature","title":"Feature","body":[{"type":"text","text":"Example"}]}]}'),
    (published_id,'gallery','Gallery',3,'gallery',null,true,'{}'),
    (published_id,'custom','Temporary',4,'full',null,false,
      '{"steps":[{"id":"prototype","body":"Prototype"}],"paragraphs":["Example"],
        "links":[{"id":"demo","label":"Demo","url":"https://example.org/demo"}]}');

  begin
    update public.project_sections set display_order = 1
      where project_id = published_id and display_order = 2;
    raise exception 'Duplicate position accepted';
  exception when unique_violation then null;
  end;
  begin
    update public.project_sections set content = '{"links":[{"id":"x","label":"Bad","url":"javascript:void(0)"}]}'
      where project_id = published_id and display_order = 1;
    raise exception 'Unsafe URL accepted';
  exception when check_violation then null;
  end;
  begin
    update public.project_sections set content = '{"steps":[{"id":"a","body":42}]}'
      where project_id = published_id and display_order = 1;
    raise exception 'Malformed step accepted';
  exception when check_violation then null;
  end;

  update public.project_sections set display_order = 3 - display_order
    where project_id = published_id and display_order in (1,2);
  update public.project_sections set is_visible = false
    where project_id = published_id and display_order = 3;
  delete from public.project_sections where project_id = published_id and display_order = 4;
  if not found then raise exception 'Admin section deletion failed'; end if;

  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if (select count(*) from public.project_sections) <> 2
     or exists (select from public.project_sections where project_id = draft_id) then
    raise exception 'Non-admin visibility failed';
  end if;
  update public.project_sections set heading = 'Unexpected' where project_id = published_id;
  if found then raise exception 'Non-admin update allowed'; end if;
  delete from public.project_sections where project_id = published_id;
  if found then raise exception 'Non-admin deletion allowed'; end if;
  begin
    insert into public.project_sections (project_id,section_type,heading,display_order)
      values (published_id,'custom','Unexpected',5);
    raise exception 'Non-admin insert allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role anon;
do $$
begin
  if has_any_column_privilege(current_user,'public.project_sections','INSERT, UPDATE')
     or has_table_privilege(current_user,'public.project_sections','DELETE, TRUNCATE')
     or (select array_agg(heading order by display_order) from public.project_sections)
       is distinct from array['Work','Overview'] then
    raise exception 'Public permissions, visibility or ordering failed';
  end if;
end;
$$;

reset role;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  update public.projects set status = 'draft'
    where id = current_setting('portfolio_test.published_id')::uuid;
  if not found then raise exception 'Unpublish failed'; end if;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if exists (select from public.project_sections) then
    raise exception 'Unpublished project sections leaked';
  end if;
end;
$$;
rollback to savepoint section_checks;
notify pgrst, 'reload schema';
commit;
