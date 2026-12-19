-- Apply once after 014. Existing settings keep their publication state.
begin;
create function portfolio_private.valid_skills(groups_json jsonb)
returns boolean language plpgsql immutable strict set search_path = '' as $$
declare
  category jsonb;
  skill jsonb;
begin
  if jsonb_typeof(groups_json) <> 'array' or octet_length(groups_json::text)>65536 then return false; end if;
  for category in select value from jsonb_array_elements(groups_json) loop
    if jsonb_typeof(category)<>'object'
      or category - array['title','skills','visible'] <> '{}'::jsonb
      or jsonb_typeof(category->'title') is distinct from 'string'
      or length(btrim(category->>'title')) not between 1 and 100
      or jsonb_typeof(category->'visible') is distinct from 'boolean'
      or jsonb_typeof(category->'skills') is distinct from 'array' then return false; end if;
    if jsonb_array_length(category->'skills') = 0 then return false; end if;
    for skill in select value from jsonb_array_elements(category->'skills') loop
      if jsonb_typeof(skill)<>'string' or length(btrim(skill#>>'{}')) not between 1 and 120 then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end;
$$;
revoke all on function portfolio_private.valid_skills(jsonb) from public,anon;
grant execute on function portfolio_private.valid_skills(jsonb) to authenticated;
-- Null keeps the original static defaults until the first settings save.
alter table public.site_settings add column skill_categories jsonb
  check (portfolio_private.valid_skills(skill_categories));

create function portfolio_private.published_skills()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when s.skill_categories is null then null else coalesce((
    select jsonb_agg(jsonb_build_object('title',g->>'title','skills',g->'skills') order by n)
    from jsonb_array_elements(s.skill_categories) with ordinality as t(g,n)
    where g->'visible'='true'::jsonb
  ), '[]'::jsonb) end
  from public.site_settings s where s.id=1 and s.is_published;
$$;
revoke all on function portfolio_private.published_skills() from public;
grant execute on function portfolio_private.published_skills() to anon,authenticated;
create or replace view public.published_site_settings with (security_invoker=true) as
  select s.*,portfolio_private.published_skills() as skill_categories
  from portfolio_private.published_site_settings() s;

savepoint global_check;
do $$
declare uid uuid;
begin
  select user_id into strict uid from portfolio_private.administrators where is_active limit 1;
  perform set_config('request.jwt.claim.sub',uid::text,true);
end;
$$;
set local role authenticated;
do $$
declare
  path text := 'checks/'||gen_random_uuid()::text||'.pdf';
  stamp timestamptz;
begin
  insert into public.media(storage_path,mime_type,size_bytes) values(path,'application/pdf',100);
  select updated_at into strict stamp from public.site_settings where id=1;
  update public.site_settings set is_published=true, resume_visible=true,resume_path=path,
    email_visible=false,email='hidden@example.com',profiles_visible=false,
    skill_categories='[{"title":"Hidden","skills":["Private"],"visible":false},{"title":"Tools","skills":["Unity"],"visible":true}]'
    where id=1 and updated_at=stamp;
  if not found then raise exception 'Administrator update failed'; end if;
  update public.site_settings set full_name='Stale' where id=1 and updated_at=stamp;
  if found then raise exception 'Stale update allowed'; end if;
  begin
    update public.site_settings set skill_categories='[{"title":"X","skills":[],"visible":true}]' where id=1;
    raise exception 'Empty skill group accepted';
  exception when check_violation then null;
  end;
  perform set_config('checks.resume',path,true);
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  update public.site_settings set full_name='Non-admin' where id=1;
  if found then raise exception 'Non-admin write allowed'; end if;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if has_table_privilege('anon','public.site_settings','select') or
    not exists(select from public.published_site_settings
      where email is null and social_profiles='[]'::jsonb
      and skill_categories='[{"title":"Tools","skills":["Unity"]}]'::jsonb
      and resume_path=current_setting('checks.resume'))
    or not exists(select from public.media where storage_path=current_setting('checks.resume')) then
    raise exception 'Public projection failed';
  end if;
end;
$$;
reset role;
update public.site_settings set resume_visible=false,skill_categories='[]' where id=1;
set local role anon;
do $$
begin
  if not exists(select from public.published_site_settings where resume_path is null and skill_categories='[]'::jsonb)
    or exists(select from public.media where storage_path=current_setting('checks.resume')) then
    raise exception 'Hidden résumé or empty skills check failed';
  end if;
end;
$$;
reset role;
rollback to savepoint global_check;
commit;
