-- Run once as postgres after 001–004. Real projects are entered in the CMS.
begin;

-- Project links are external HTTPS URLs. Internal portfolio URLs use the slug.
create function portfolio_private.project_url_valid(url text)
returns boolean language sql immutable strict set search_path = ''
as $$
  select length(url) <= 2048
    and url ~ '^https://[A-Za-z0-9-]+([.][A-Za-z0-9-]+)+([/?#][^[:space:][:cntrl:]]*)?$'
    and strpos(url, chr(92)) = 0;
$$;

-- Match projectText.jsx (text/link spans) and ProjectSections.jsx (named links).
-- Reject unknown fields so private notes cannot leak in published JSON.
create function portfolio_private.project_items_valid(items jsonb, links_only boolean)
returns boolean language plpgsql immutable strict set search_path = ''
as $$
declare
  item jsonb;
begin
  if jsonb_typeof(items) <> 'array' or octet_length(items::text) > 65536 then
    return false;
  end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item) <> 'object' then return false; end if;
    if links_only then
      if item - array['id','label','url'] <> '{}'::jsonb
         or jsonb_typeof(item->'id') is distinct from 'string'
         or jsonb_typeof(item->'label') is distinct from 'string'
         or length(btrim(item->>'id')) not between 1 and 100
         or length(btrim(item->>'label')) not between 1 and 160 then
        return false;
      end if;
    else
      if jsonb_typeof(item->'text') is distinct from 'string'
         or length(item->>'text') = 0 then return false; end if;
      if item->>'type' = 'text' then
        if item - array['type','text'] <> '{}'::jsonb then return false; end if;
        continue;
      end if;
      if item->>'type' is distinct from 'link'
         or item - array['type','text','url','id'] <> '{}'::jsonb
         or (item ? 'id' and jsonb_typeof(item->'id') <> 'string')
         or btrim(item->>'text') = '' then return false; end if;
    end if;
    if jsonb_typeof(item->'url') is distinct from 'string'
       or portfolio_private.project_url_valid(item->>'url') is not true then
      return false;
    end if;
  end loop;
  if links_only then
    return jsonb_array_length(items) = (
      select count(distinct (value->>'id')) from jsonb_array_elements(items)
    );
  end if;
  return true;
end;
$$;

revoke all on function portfolio_private.project_url_valid(text),
  portfolio_private.project_items_valid(jsonb,boolean) from public, anon;
grant execute on function portfolio_private.project_url_valid(text),
  portfolio_private.project_items_valid(jsonb,boolean) to authenticated;

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) <= 160 and title ~ '[^[:space:]]'),
  slug text not null unique check (length(slug) <= 120 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '' check (length(description) <= 20000),
  category text check (length(category) <= 120),
  release_year smallint check (release_year between 1900 and 9999),
  -- Relative storage object key until the media library adds asset references.
  cover_path text check (cover_path ~ '^[a-zA-Z0-9_-]+(/[a-zA-Z0-9_-]+)*[.](jpg|jpeg|png|webp|gif)$'),
  image_alt text check (length(image_alt) <= 500),
  role text check (length(role) <= 160),
  studio text check (length(studio) <= 160),
  engine text check (length(engine) <= 120),
  tools text[] not null default '{}',
  platforms text[] not null default '{}',
  team_size text check (length(team_size) <= 120),
  duration text check (length(duration) <= 120),
  contributions jsonb not null default '[]'
    check (portfolio_private.project_items_valid(contributions, false)),
  critical_reception jsonb not null default '[]'
    check (portfolio_private.project_items_valid(critical_reception, false)),
  results text check (length(results) <= 10000),
  development_process_url text check (portfolio_private.project_url_valid(development_process_url)),
  external_links jsonb not null default '[]'
    check (portfolio_private.project_items_valid(external_links, true)),
  status text not null default 'draft' check (status in ('draft','published')),
  is_featured boolean not null default false,
  display_order integer not null check (display_order > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  constraint project_position unique (display_order) deferrable initially immediate,
  constraint publication_state check (
    (status = 'draft' and published_at is null) or
    (status = 'published' and published_at is not null and description ~ '[^[:space:]]')
  )
);

alter table public.projects enable row level security;
revoke all on public.projects from public, anon, authenticated, service_role;
grant select on public.projects to anon, authenticated;
grant insert (title, slug, description, category, release_year, cover_path, image_alt,
  role, studio, engine, tools, platforms, team_size, duration, contributions,
  critical_reception, results, development_process_url, external_links, status,
  is_featured, display_order),
  update (title, slug, description, category, release_year, cover_path, image_alt,
  role, studio, engine, tools, platforms, team_size, duration, contributions,
  critical_reception, results, development_process_url, external_links, status,
  is_featured, display_order), delete on public.projects to authenticated;

create policy published_projects on public.projects for select to anon, authenticated
  using (status = 'published');
create policy manage_projects on public.projects for all to authenticated
  using ((select portfolio_private.is_admin()))
  with check ((select portfolio_private.is_admin()));

create function portfolio_private.prepare_project()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if coalesce(array_ndims(new.tools), 1) <> 1
     or coalesce(array_ndims(new.platforms), 1) <> 1
     or cardinality(new.tools) > 64 or cardinality(new.platforms) > 64
     or exists (
       select from unnest(new.tools || new.platforms) as names(label)
       where label is null or length(label) > 120 or label !~ '[^[:space:]]'
     ) then
    raise exception 'Invalid technology or platform list' using errcode = '23514';
  end if;
  new.updated_at := clock_timestamp();
  if tg_op = 'INSERT' then new.created_at := new.updated_at; end if;
  -- Preserve the publication date on edits. Republishing starts a new period.
  if new.status = 'draft' then
    new.published_at := null;
  elsif tg_op = 'INSERT' or old.status = 'draft' then
    new.published_at := new.updated_at;
  else
    new.published_at := old.published_at;
  end if;
  return new;
end;
$$;
revoke all on function portfolio_private.prepare_project() from public, anon, authenticated;
create trigger prepare_project before insert or update on public.projects
  for each row execute function portfolio_private.prepare_project();

-- Installation checks run as client roles. Leave no sample projects behind.
savepoint project_checks;
set local role authenticated;
do $$
declare
  first_published timestamptz;
begin
  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  insert into public.projects (title, slug, display_order, is_featured)
    values ('Test draft', 'test-draft', 1, true);
  if not exists (select from public.projects where slug = 'test-draft'
      and status = 'draft' and published_at is null) then
    raise exception 'Draft default failed';
  end if;
  begin
    insert into public.projects (title, slug, display_order) values ('Duplicate','test-draft',2);
    raise exception 'Duplicate URL accepted';
  exception when unique_violation then null;
  end;
  begin
    update public.projects set status = 'published' where slug = 'test-draft';
    raise exception 'Empty description published';
  exception when check_violation then null;
  end;
  begin
    update public.projects set contributions = '[{"type":"link","text":"Bad","url":"javascript:void(0)"}]'
      where slug = 'test-draft';
    raise exception 'Unsafe link accepted';
  exception when check_violation then null;
  end;

  insert into public.projects (title, slug, display_order, description, contributions, external_links)
    values ('Test game','test-game',2,'Test description',
      '[{"type":"text","text":"Worked on "},{"type":"link","text":"AI","url":"https://example.org/ai"}]',
      '[{"id":"build","label":"Build","url":"https://example.org/game"}]');
  update public.projects set status = 'published' where slug = 'test-game'
    returning published_at into first_published;
  update public.projects set display_order = 3 - display_order where display_order in (1,2);
  if first_published is null or not exists (select from public.projects
    where slug = 'test-game' and display_order = 1 and published_at = first_published
      and updated_at >= published_at) then
    raise exception 'Publishing, timestamp or ordering check failed';
  end if;

  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if (select count(*) from public.projects) <> 1
     or exists (select from public.projects where slug = 'test-draft') then
    raise exception 'Non-admin visibility failed';
  end if;
  update public.projects set title = 'Unexpected' where slug = 'test-game';
  if found then raise exception 'Non-admin update allowed'; end if;
  delete from public.projects where slug = 'test-game';
  if found then raise exception 'Non-admin deletion allowed'; end if;
  begin
    insert into public.projects (title, slug, display_order) values ('Unexpected','unexpected',3);
    raise exception 'Non-admin insert allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role anon;
do $$
begin
  if has_any_column_privilege(current_user, 'public.projects', 'INSERT, UPDATE')
     or has_table_privilege(current_user, 'public.projects', 'DELETE, TRUNCATE')
     or (select count(*) from public.projects) <> 1
     or not exists (select from public.projects where slug = 'test-game')
     or exists (select from public.projects where is_featured) then
    raise exception 'Anonymous access check failed';
  end if;
end;
$$;

reset role;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  update public.projects set status = 'draft' where slug = 'test-game';
  if not exists (select from public.projects where slug = 'test-game' and published_at is null) then
    raise exception 'Unpublishing failed';
  end if;
  delete from public.projects where slug = 'test-draft';
  if not found then raise exception 'Admin deletion failed'; end if;
end;
$$;

reset role;
set local role anon;
do $$
begin
  if exists (select from public.projects) then raise exception 'Unpublished project leaked'; end if;
end;
$$;
rollback to savepoint project_checks;
notify pgrst, 'reload schema';
commit;
