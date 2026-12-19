-- Apply after 016 alongside the app version that names the cover and resume joins.
begin;
alter table public.projects
  add column seo_title text check(length(btrim(seo_title)) between 1 and 160),
  add column seo_description text check(length(btrim(seo_description)) between 1 and 500),
  add column share_image_id uuid constraint project_share_media references public.media(id) on delete restrict;
alter table public.site_settings
  add column share_image_id uuid constraint site_share_media references public.media(id) on delete restrict;
grant update(seo_title,seo_description,share_image_id) on public.projects to authenticated;
create index projects_by_share_image on public.projects(share_image_id) where share_image_id is not null;

create function portfolio_private.check_share_image() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.share_image_id is not null and not exists (
    select from public.media where id=new.share_image_id and mime_type like 'image/%'
  ) then raise exception 'Select a library image' using errcode='23514'; end if;
  return new;
end $$;
revoke all on function portfolio_private.check_share_image() from public;
create trigger project_share_check before insert or update of share_image_id on public.projects
  for each row execute function portfolio_private.check_share_image();
create trigger site_share_check before update of share_image_id on public.site_settings
  for each row execute function portfolio_private.check_share_image();

create function portfolio_private.published_share_image() returns uuid
language sql stable security definer set search_path='' as $$
  select share_image_id from public.site_settings where id=1 and is_published;
$$;
revoke all on function portfolio_private.published_share_image() from public;
grant execute on function portfolio_private.published_share_image() to anon,authenticated;
create or replace view public.published_site_settings with (security_invoker=true) as
  select s.*,portfolio_private.published_skills() as skill_categories,
    portfolio_private.published_share_image() as share_image_id
  from portfolio_private.published_site_settings() s;

create policy read_published_sharing on public.media for select to anon,authenticated using (
  id=(select portfolio_private.published_share_image()) or exists(
    select from public.projects p where p.share_image_id=media.id and p.status='published'
  )
);

create function public.save_project_with_seo(project_key uuid, expected_update timestamptz, fields jsonb, sections jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare target uuid;
begin
  target := public.save_visual_case_study(project_key,expected_update,fields,sections);
  update public.projects set seo_title=fields->>'seo_title',seo_description=fields->>'seo_description',
    share_image_id=(fields->>'share_image_id')::uuid where id=target;
  return target;
end $$;
revoke all on function public.save_project_with_seo(uuid,timestamptz,jsonb,jsonb) from public,anon,service_role;
grant execute on function public.save_project_with_seo(uuid,timestamptz,jsonb,jsonb) to authenticated;

savepoint sharing_test;
do $$ declare uid uuid;
begin
  if has_function_privilege('anon','public.save_project_with_seo(uuid,timestamptz,jsonb,jsonb)','execute') then
    raise exception 'Anonymous save allowed';
  end if;
  select user_id into strict uid from portfolio_private.administrators where is_active limit 1;
  perform set_config('request.jwt.claim.sub',uid::text,true);
end $$;
set local role authenticated;
do $$
declare pic uuid; doc uuid; target uuid; fields jsonb;
begin
  insert into public.media(storage_path,mime_type,size_bytes)
    values('checks/'||gen_random_uuid()::text||'.png','image/png',20) returning id into pic;
  insert into public.media(storage_path,mime_type,size_bytes)
    values('checks/'||gen_random_uuid()::text||'.pdf','application/pdf',20) returning id into doc;
  begin
    update public.site_settings set share_image_id=doc;
    raise exception 'Invalid sharing file accepted';
  exception when check_violation then null;
  end;
  select jsonb_build_object('title','Test','slug',gen_random_uuid()::text,'description','Demo',
    'status','published','is_featured',false,'display_order',coalesce(max(display_order),0)+1,
    'tools','[]'::jsonb,'platforms','[]'::jsonb,'external_links','[]'::jsonb,
    'contributions','[]'::jsonb,'critical_reception','[]'::jsonb,
    'seo_title','Test preview','share_image_id',pic) into fields from public.projects;
  target := public.save_project_with_seo(null,null,fields,'[]');
  perform set_config('checks.project',target::text,true);
  perform set_config('checks.image',pic::text,true);
end $$;
reset role;
set local role anon;
do $$ begin
  if not exists(select from public.media where id=current_setting('checks.image')::uuid)
    or not exists(select from public.projects where id=current_setting('checks.project')::uuid and seo_title='Test preview')
    then raise exception 'Published preview missing'; end if;
end $$;
reset role;
update public.projects set status='draft' where id=current_setting('checks.project')::uuid;
set local role anon;
do $$ begin
  if exists(select from public.media where id=current_setting('checks.image')::uuid)
    then raise exception 'Draft artwork visible'; end if;
end $$;
reset role;
update public.site_settings set is_published=true,share_image_id=current_setting('checks.image')::uuid;
set local role anon;
do $$ begin
  if not exists(select from public.published_site_settings where share_image_id=current_setting('checks.image')::uuid)
    or not exists(select from public.media where id=current_setting('checks.image')::uuid)
    then raise exception 'Site preview missing'; end if;
end $$;
reset role;
rollback to savepoint sharing_test;
commit;
