-- Run once as postgres after 001 and 002. Keep portfolio_private unexposed.
begin;

create table public.site_settings (
  id smallint primary key default 1 check (id = 1),
  full_name text not null check (length(btrim(full_name)) between 1 and 120),
  designation text not null check (length(btrim(designation)) between 1 and 160),
  email text check (length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  email_visible boolean not null default false,
  social_profiles jsonb not null default '[]'::jsonb
    check (jsonb_typeof(social_profiles) = 'array'),
  profiles_visible boolean not null default false,
  -- Relative storage key only. Never persist a signed URL.
  resume_path text check (resume_path ~ '^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*[.]pdf$'),
  resume_visible boolean not null default false,
  site_title text not null check (length(btrim(site_title)) between 1 and 160),
  seo_description text not null check (length(btrim(seo_description)) between 1 and 500),
  footer_text text not null check (length(footer_text) <= 500),
  is_published boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;
revoke all on public.site_settings from public, anon, authenticated, service_role;
grant select, update on public.site_settings to authenticated;

create policy settings_admin_read on public.site_settings
  for select to authenticated using ((select portfolio_private.is_admin()));
create policy settings_admin_update on public.site_settings
  for update to authenticated using ((select portfolio_private.is_admin()))
  with check ((select portfolio_private.is_admin()));

create function portfolio_private.validate_site_settings()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  profile jsonb;
begin
  if jsonb_typeof(new.social_profiles) <> 'array' then
    raise exception 'Expected a list of profiles' using errcode = '23514';
  end if;
  for profile in select value from jsonb_array_elements(new.social_profiles) loop
    if jsonb_typeof(profile) is distinct from 'object'
       or jsonb_typeof(profile->'name') is distinct from 'string'
       or length(btrim(profile->>'name')) not between 1 and 80
       or (profile ? 'visible' and jsonb_typeof(profile->'visible') <> 'boolean')
       or (profile ? 'showInMenu' and jsonb_typeof(profile->'showInMenu') <> 'boolean')
       or (profile->>'url' is not null and (
         jsonb_typeof(profile->'url') <> 'string'
         or length(profile->>'url') > 2048
         or profile->>'url' !~ '^https://[A-Za-z0-9-]+([.][A-Za-z0-9-]+)+([/?#][^[:space:]]*)?$'
       )) then
      raise exception 'Check the social profile name, HTTPS URL and visibility flags'
        using errcode = '23514';
    end if;
  end loop;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
revoke all on function portfolio_private.validate_site_settings() from public, anon, authenticated;
create trigger validate_settings before insert or update on public.site_settings
  for each row execute function portfolio_private.validate_site_settings();

insert into public.site_settings
  (full_name, designation, site_title, seo_description, footer_text, social_profiles)
values (
  '[Your Name]', 'Game Developer', 'Game Developer Portfolio',
  'Explore game projects, gameplay engineering contributions and development experience.',
  '[Your Name]',
  '[{"name":"GitHub","url":null},{"name":"LinkedIn","url":null},{"name":"Itch.io","url":null,"showInMenu":false}]'
);

-- This fixed projection is the only public read path. Do not return entire rows
-- or raw profile objects, which could expose future private fields.
create function portfolio_private.published_site_settings()
returns table (
  full_name text, designation text, email text, social_profiles jsonb,
  resume_path text, site_title text, seo_description text, footer_text text
)
language sql stable security definer set search_path = ''
as $$
  select s.full_name, s.designation,
    case when s.email_visible then s.email end,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', item->>'name', 'url', item->>'url',
        'showInMenu', coalesce((item->>'showInMenu')::boolean, true)
      ) order by position_index)
      from jsonb_array_elements(s.social_profiles) with ordinality as p(item, position_index)
      where s.profiles_visible and item->>'url' is not null
        and coalesce((item->>'visible')::boolean, true)
    ), '[]'::jsonb),
    case when s.resume_visible then s.resume_path end,
    s.site_title, s.seo_description, s.footer_text
  from public.site_settings s
  where s.is_published;
$$;
revoke all on function portfolio_private.published_site_settings() from public;
grant execute on function portfolio_private.published_site_settings() to anon, authenticated;

create view public.published_site_settings with (security_invoker = true) as
  select * from portfolio_private.published_site_settings();
revoke all on public.published_site_settings from public, anon, authenticated, service_role;
grant select on public.published_site_settings to anon, authenticated;

-- Installation checks. Roll back every test edit before committing the schema.
savepoint settings_checks;
do $$
begin
  begin
    insert into public.site_settings select * from public.site_settings;
    raise exception 'Duplicate settings accepted';
  exception when unique_violation then null;
  end;
  begin
    update public.site_settings set social_profiles = '[{"name":"Bad","url":"javascript:void(0)"}]' where id = 1;
    raise exception 'Unsafe profile accepted';
  exception when check_violation then null;
  end;
end;
$$;

set local role anon;
do $$
begin
  if has_table_privilege(current_user, 'public.site_settings', 'SELECT, INSERT, UPDATE, DELETE')
     or has_table_privilege(current_user, 'public.published_site_settings', 'INSERT, UPDATE, DELETE')
     or exists (select from public.published_site_settings) then
    raise exception 'Anonymous permissions or unpublished visibility failed';
  end if;
end;
$$;
reset role;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  update public.site_settings set is_published = true where id = 1;
  if found or exists (select from public.site_settings) then
    raise exception 'Non-admin accessed private settings';
  end if;

  perform set_config('request.jwt.claim.sub', '__ADMIN_UID__', true);
  update public.site_settings set is_published = true, profiles_visible = true,
    email = 'test@example.invalid', resume_path = 'test.pdf',
    social_profiles = '[{"name":"Hidden","url":"https://hidden.invalid","visible":false},
                        {"name":"Shown","url":"https://shown.invalid","internal":"private"}]' where id = 1;
  if not found then raise exception 'Admin update failed'; end if;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if not exists (
    select from public.published_site_settings
    where email is null and resume_path is null
      and social_profiles = '[{"name":"Shown","url":"https://shown.invalid","showInMenu":true}]'::jsonb
  ) then raise exception 'Public filtering failed'; end if;
end;
$$;
rollback to savepoint settings_checks;
notify pgrst, 'reload schema';
commit;
