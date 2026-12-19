-- Apply once after 015. Reuse the existing page save and media RLS in one transaction.
begin;
create function public.save_about_sections(page_key uuid, expected_update timestamptz, sections jsonb)
returns timestamptz language plpgsql security invoker set search_path = '' as $$
declare
  stamp timestamptz;
  intro jsonb;
  refs jsonb;
  asset jsonb;
  sid uuid;
begin
  if public.is_portfolio_admin() is not true then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  select value into strict intro from jsonb_array_elements(sections)
    where value->>'section_type'='about_intro';
  sid := (intro->>'id')::uuid;
  if not exists (select from public.pages p join public.page_sections s on s.page_id=p.id
    where p.id=page_key and p.slug='/about' and s.id=sid and s.section_type='about_intro') then
    raise exception 'Invalid About page' using errcode='23514';
  end if;
  refs := intro->'media_references';
  if jsonb_typeof(refs) is distinct from 'array' or jsonb_array_length(refs)>1 then
    raise exception 'Expected at most one image' using errcode='23514';
  end if;
  stamp := public.save_page_sections(page_key,expected_update,sections);
  delete from public.media_references where page_section_id=sid;
  asset := refs->0;
  if asset is not null then
    if asset->>'youtube_id' is not null or not exists(select from public.media
        where id=(asset->>'media_id')::uuid and mime_type like 'image/%') then
      raise exception 'Choose a library image' using errcode='23514';
    end if;
    insert into public.media_references(page_section_id,media_id,crop,display_order,layout,caption,alt_text,is_visible)
    values(sid,(asset->>'media_id')::uuid,nullif(asset->'crop','null'::jsonb),1,'detail',
      asset->>'caption',asset->>'alt_text',(asset->>'is_visible')::boolean);
  end if;
  return stamp;
end;
$$;
revoke all on function public.save_about_sections(uuid,timestamptz,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_about_sections(uuid,timestamptz,jsonb) to authenticated;

-- All fixture changes are rolled back, including changes to existing page rows.
savepoint check_artwork;
do $$
declare uid uuid;
begin
  if has_function_privilege('anon','public.save_about_sections(uuid,timestamptz,jsonb)','execute') then
    raise exception 'Visitor write access';
  end if;
  select user_id into strict uid from portfolio_private.administrators where is_active limit 1;
  perform set_config('request.jwt.claim.sub',uid::text,true);
end;
$$;
set local role authenticated;
do $$
declare
  pid uuid;
  stamp timestamptz;
  original timestamptz;
  pic uuid;
  rows_json jsonb;
  idx int;
begin
  select id,updated_at into strict pid,original from public.pages where slug='/about';
  insert into public.media(storage_path,mime_type,size_bytes)
    values('checks/'||gen_random_uuid()::text||'.png','image/png',100) returning id into pic;
  select jsonb_agg(to_jsonb(s)||jsonb_build_object('media_references',case when section_type='about_intro'
    then jsonb_build_array(jsonb_build_object('media_id',pic,'caption','Fixture','is_visible',true)) else '[]'::jsonb end)
    order by display_order) into rows_json from public.page_sections s where page_id=pid and section_type<>'text';
  select n-1 into idx from jsonb_array_elements(rows_json) with ordinality t(r,n) where r->>'section_type'='about_intro';
  rows_json := jsonb_set(rows_json,array[idx::text,'is_visible'],'true');
  stamp := public.save_about_sections(pid,original,rows_json);
  begin
    perform public.save_about_sections(pid,original,rows_json);
    raise exception 'Stale save accepted';
  exception when sqlstate 'P0002' then null;
  end;
  begin
    perform public.save_about_sections(pid,stamp,jsonb_set(rows_json,array[idx::text,'media_references'],'[{"youtube_id":"abc"}]'));
    raise exception 'Non-image accepted';
  exception when check_violation then null;
  end;
  perform set_config('checks.pic',pic::text,true);
  perform set_config('checks.rows',rows_json::text,true);
end;
$$;
reset role;
set local role anon;
do $$ begin
  if not exists(select from public.media where id=current_setting('checks.pic')::uuid) then
    raise exception 'Visible artwork unavailable';
  end if;
end $$;
reset role;
set local role authenticated;
do $$
declare
  rows_json jsonb := current_setting('checks.rows')::jsonb;
  idx int;
begin
  select n-1 into idx from jsonb_array_elements(rows_json) with ordinality t(r,n) where r->>'section_type'='about_intro';
  perform public.save_about_sections(id,updated_at,jsonb_set(rows_json,array[idx::text,'media_references','0','is_visible'],'false'))
    from public.pages where slug='/about';
end $$;
reset role;
set local role anon;
do $$ begin
  if exists(select from public.media where id=current_setting('checks.pic')::uuid) then
    raise exception 'Hidden artwork exposed';
  end if;
end $$;
reset role;
rollback to savepoint check_artwork;
commit;
