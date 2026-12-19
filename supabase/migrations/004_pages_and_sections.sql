-- Run once as postgres after migrations 001–003. No frontend changes.
begin;

-- The four routes are defined by Next.js. Editors can change their content,
-- metadata and visibility without changing route identity.
create table public.pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug in ('/', '/projects', '/about', '/contact')),
  title text not null check (length(btrim(title)) between 1 and 120),
  seo_title text check (length(btrim(seo_title)) between 1 and 160),
  seo_description text check (length(btrim(seo_description)) between 1 and 500),
  is_visible boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.page_sections (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  section_type text not null check (section_type in (
    'hero', 'selected_work', 'about_preview', 'skills', 'contact_preview',
    'projects_intro', 'project_grid', 'about_intro', 'journey', 'experience',
    'philosophy', 'exploring', 'resume', 'contact_intro', 'email', 'profiles', 'text'
  )),
  heading text not null check (length(btrim(heading)) between 1 and 160),
  layout text not null default 'full' check (layout in ('full', 'split', 'grid')),
  content jsonb not null default '{}'::jsonb
    check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 65536),
  is_visible boolean not null default false,
  display_order integer not null check (display_order > 0),
  updated_at timestamptz not null default now(),
  -- A single UPDATE can swap positions without an intermediate collision.
  constraint section_position unique (page_id, display_order) deferrable initially immediate
);

-- Built-in sections have one slot per page. Custom text sections may repeat.
create unique index page_builtin_section on public.page_sections (page_id, section_type)
  where section_type <> 'text';

alter table public.pages enable row level security;
alter table public.page_sections enable row level security;
revoke all on public.pages, public.page_sections from public, anon, authenticated, service_role;
grant select on public.pages, public.page_sections to anon, authenticated;
grant update (title, seo_title, seo_description, is_visible) on public.pages to authenticated;
grant insert (page_id, section_type, heading, layout, content, is_visible, display_order),
      update (heading, layout, content, is_visible, display_order), delete
  on public.page_sections to authenticated;

create policy pages_visible on public.pages for select to anon, authenticated
  using (is_visible);
create policy pages_admin_read on public.pages for select to authenticated
  using ((select portfolio_private.is_admin()));
create policy pages_admin_edit on public.pages for update to authenticated
  using ((select portfolio_private.is_admin()))
  with check ((select portfolio_private.is_admin()));

create policy sections_visible on public.page_sections for select to anon, authenticated
  using (is_visible and exists (
    select 1 from public.pages p where p.id = page_sections.page_id and p.is_visible
  ));
create policy sections_admin on public.page_sections for all to authenticated
  using ((select portfolio_private.is_admin()))
  with check ((select portfolio_private.is_admin()));

create function portfolio_private.touch_page()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
revoke all on function portfolio_private.touch_page() from public, anon, authenticated;
create trigger touch_page before update on public.pages
  for each row execute function portfolio_private.touch_page();
create trigger touch_section before update on public.page_sections
  for each row execute function portfolio_private.touch_page();

-- Only public-facing text belongs in content. Shared settings, skills and
-- project data are resolved separately by their renderers. Never store HTML.
create function portfolio_private.valid_page_content(kind text, body jsonb)
returns boolean language plpgsql immutable security invoker set search_path = ''
as $$
declare
  entry jsonb;
  field text;
begin
  if jsonb_typeof(body) is distinct from 'object' then return false; end if;
  if kind in ('about_intro', 'journey', 'about_preview') then
    if body - 'paragraphs' <> '{}'::jsonb
       or jsonb_typeof(body->'paragraphs') is distinct from 'array' then return false; end if;
    if jsonb_array_length(body->'paragraphs') = 0 then return false; end if;
    for entry in select value from jsonb_array_elements(body->'paragraphs') loop
      if jsonb_typeof(entry) <> 'string' or btrim(entry #>> '{}') = '' then return false; end if;
    end loop;
    return true;
  elsif kind = 'experience' then
    if body - 'entries' <> '{}'::jsonb
       or jsonb_typeof(body->'entries') is distinct from 'array' then return false; end if;
    if jsonb_array_length(body->'entries') = 0 then return false; end if;
    for entry in select value from jsonb_array_elements(body->'entries') loop
      if jsonb_typeof(entry) <> 'object' then return false; end if;
      if entry - array['role','studio','dates','summary'] <> '{}'::jsonb then return false; end if;
      foreach field in array array['role','studio','dates','summary'] loop
        if jsonb_typeof(entry->field) is distinct from 'string'
           or btrim(entry->>field) = '' then return false; end if;
      end loop;
    end loop;
    return true;
  elsif kind in ('hero','contact_preview','projects_intro','philosophy','exploring','contact_intro','text') then
    return body - 'text' = '{}'::jsonb
       and jsonb_typeof(body->'text') is not distinct from 'string'
       and length(btrim(body->>'text')) > 0;
  end if;
  return body = '{}'::jsonb;
end;
$$;
revoke all on function portfolio_private.valid_page_content(text,jsonb) from public, anon;
grant execute on function portfolio_private.valid_page_content(text,jsonb) to authenticated;
alter table public.page_sections add constraint section_content_shape
  check (portfolio_private.valid_page_content(section_type, content) is true);

insert into public.pages (slug, title, seo_title, seo_description) values
  ('/', 'Home', 'Game Developer Portfolio', 'Explore game projects, gameplay engineering contributions and development experience.'),
  ('/projects', 'Projects', 'Projects', 'Browse game projects, development roles, contributions and tools.'),
  ('/about', 'About', 'About', 'Game development experience, technical skills and current interests.'),
  ('/contact', 'Contact', 'Contact', 'Get in touch about game development projects and collaborations.');

-- Keep section visibility independent of the parent page switch.
insert into public.page_sections (page_id, display_order, section_type, heading, layout, content, is_visible)
select p.id, seed.pos, seed.kind, seed.heading, seed.layout, seed.body::jsonb, true
from (values
  ('/', 1, 'hero', 'Game Developer', 'split', '{"text":"[Your Professional Introduction]"}'),
  ('/', 2, 'selected_work', 'Selected Work', 'grid', '{}'),
  ('/', 3, 'about_preview', 'A little about me.', 'split', '{"paragraphs":["[Your professional biography and experience in game development.]","[Your development philosophy and technical interests.]"]}'),
  ('/', 4, 'skills', 'Skills & Technologies', 'grid', '{}'),
  ('/', 5, 'contact_preview', 'Have a project in mind?', 'split', '{"text":"[Your availability and collaboration introduction]"}'),
  ('/projects', 1, 'projects_intro', 'Projects.', 'full', '{"text":"[Your Projects Introduction]"}'),
  ('/projects', 2, 'project_grid', 'Projects', 'grid', '{}'),
  ('/about', 1, 'about_intro', 'A little about me.', 'split', '{"paragraphs":["[Introduce yourself and the kinds of games you work on.]","[Describe your approach to gameplay engineering and collaboration.]"]}'),
  ('/about', 2, 'journey', 'My Journey', 'split', '{"paragraphs":["[How you got started in game development.]","[The projects and milestones that shaped your path.]"]}'),
  ('/about', 3, 'experience', 'Experience', 'split', '{"entries":[
    {"role":"[Job Title 01]","studio":"[Studio 01]","dates":"[Start — End]","summary":"[Describe your responsibilities and the impact of your work.]"},
    {"role":"[Job Title 02]","studio":"[Studio 02]","dates":"[Start — End]","summary":"[Describe a project or feature you contributed to.]"},
    {"role":"[Job Title 03]","studio":"[Studio 03]","dates":"[Start — End]","summary":"[Describe your role on the team and what you built.]"}
  ]}'),
  ('/about', 4, 'skills', 'Skills & Technologies', 'grid', '{}'),
  ('/about', 5, 'philosophy', 'Development Philosophy', 'split', '{"text":"[What guides your decisions when designing and building gameplay systems?]"}'),
  ('/about', 6, 'exploring', 'Currently Exploring', 'split', '{"text":"[What tools, techniques or game mechanics are you exploring right now?]"}'),
  ('/about', 7, 'resume', 'Resume', 'full', '{}'),
  ('/contact', 1, 'contact_intro', 'Let''s work together.', 'split', '{"text":"[Describe your availability and the kinds of game development projects you’d like to collaborate on.]"}'),
  ('/contact', 2, 'email', 'Direct Email', 'full', '{}'),
  ('/contact', 3, 'profiles', 'Profiles', 'full', '{}')
) as seed(slug, pos, kind, heading, layout, body)
join public.pages p on p.slug = seed.slug;

-- All simulated edits below are local to the transaction and are discarded.
savepoint page_checks;
do $$
begin
  if (select count(*) from public.pages) <> 4
     or (select count(*) from public.page_sections) <> 17 then
    raise exception 'Unexpected seed counts';
  end if;
  begin
    insert into public.pages (slug,title) values ('/', 'Duplicate');
    raise exception 'Duplicate page URL accepted';
  exception when unique_violation then null;
  end;
end;
$$;

set local role anon;
do $$
begin
  if exists (select from public.pages) or exists (select from public.page_sections)
     or has_any_column_privilege(current_user, 'public.pages', 'UPDATE')
     or has_any_column_privilege(current_user, 'public.page_sections', 'INSERT, UPDATE')
     or has_table_privilege(current_user, 'public.page_sections', 'DELETE') then
    raise exception 'Hidden pages leaked or anonymous write grants detected';
  end if;
end;
$$;

reset role;
set local role authenticated;
do $$
declare
  home_id uuid;
  inserted_id uuid;
begin
  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  update public.pages set is_visible = true where slug = '/' returning id into home_id;
  if home_id is null then raise exception 'Admin cannot publish a page'; end if;

  begin
    insert into public.page_sections (page_id, section_type, heading, content, display_order)
      values (home_id, 'text', 'Invalid', '{"text":42}', 6);
    raise exception 'Invalid text content accepted';
  exception when check_violation then null;
  end;
  begin
    update public.page_sections set display_order = 1
      where page_id = home_id and display_order = 2;
    raise exception 'Duplicate position accepted';
  exception when unique_violation then null;
  end;

  insert into public.page_sections (page_id, section_type, heading, content, display_order)
    values (home_id, 'text', 'Temporary', '{"text":"Example"}', 6) returning id into inserted_id;
  delete from public.page_sections where id = inserted_id;
  if not found then raise exception 'Admin section deletion failed'; end if;

  update public.page_sections set display_order = 3 - display_order
    where page_id = home_id and display_order in (1, 2);
  update public.page_sections set is_visible = false
    where page_id = home_id and section_type = 'contact_preview';
  if not found then raise exception 'Admin section hiding failed'; end if;

  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if (select count(*) from public.pages) <> 1
     or (select count(*) from public.page_sections) <> 4 then
    raise exception 'Non-admin read filter failed';
  end if;
  update public.pages set title = 'Unexpected' where id = home_id;
  if found then raise exception 'Non-admin page update allowed'; end if;
  update public.page_sections set heading = 'Unexpected' where page_id = home_id;
  if found then raise exception 'Non-admin section update allowed'; end if;
  delete from public.page_sections where page_id = home_id;
  if found then raise exception 'Non-admin section deletion allowed'; end if;
  begin
    insert into public.page_sections (page_id, section_type, heading, content, display_order)
      values (home_id, 'text', 'Unexpected', '{"text":"Example"}', 6);
    raise exception 'Non-admin section creation allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role anon;
do $$
begin
  if (select count(*) from public.pages) <> 1 or
    (select array_agg(section_type order by display_order) from public.page_sections)
      is distinct from array['selected_work','hero','about_preview','skills'] then
    raise exception 'Public ordering or section visibility failed';
  end if;
end;
$$;
rollback to savepoint page_checks;
notify pgrst, 'reload schema';
commit;
