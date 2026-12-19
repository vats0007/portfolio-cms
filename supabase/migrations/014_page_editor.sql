-- Run once after 013. No existing page is published by installing this migration.
begin;
alter table public.page_sections
  add column arrangement text not null default 'above' check (arrangement in ('above','below','left','right')),
  add column text_width integer not null default 50 check (text_width in (40,50,60)),
  add column alignment text not null default 'start' check (alignment in ('start','center','end')),
  add column columns_count integer not null default 1 check (columns_count between 1 and 4),
  add column spacing text not null default 'normal' check (spacing in ('compact','normal','airy'));
grant insert(arrangement,text_width,alignment,columns_count,spacing),
  update(arrangement,text_width,alignment,columns_count,spacing) on public.page_sections to authenticated;

-- Page and project placements share the existing exactly-one-parent constraint.
alter table public.media_references drop constraint one_source,
  add constraint one_source check (
    (media_id is not null and youtube_id is null and start_seconds is null) or
    (media_id is null and youtube_id is not null and crop is null));

create function public.save_page_sections(page_key uuid, expected_update timestamptz, sections jsonb)
returns timestamptz language plpgsql security invoker set search_path = '' as $$
declare
  stamp timestamptz;
  row_data jsonb;
  sid uuid;
  kept uuid[] := '{}';
  pos integer := 0;
  ref jsonb;
  file_pos integer;
  kind text;
begin
  if public.is_portfolio_admin() is not true then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  if jsonb_typeof(sections) is distinct from 'array' then
    raise exception 'Sections required' using errcode='23514';
  end if;
  update public.pages set is_visible=true where id=page_key and updated_at=expected_update
    returning updated_at into stamp;
  if not found then raise exception 'Stale page' using errcode='P0002'; end if;
  set constraints public.section_position deferred;
  for row_data in select value from jsonb_array_elements(sections) loop
    pos := pos+1;
    sid := (row_data->>'id')::uuid;
    kind := row_data->>'section_type';
    if sid is null then
      if kind is distinct from 'text' then raise exception 'Only custom sections can be added' using errcode='23514'; end if;
      insert into public.page_sections(page_id,section_type,heading,content,is_visible,display_order)
        values(page_key,kind,row_data->>'heading',row_data->'content',(row_data->>'is_visible')::boolean,pos)
        returning id into sid;
    else
      update public.page_sections set heading=row_data->>'heading',content=row_data->'content',
        is_visible=(row_data->>'is_visible')::boolean,display_order=pos
        where id=sid and page_id=page_key and section_type=kind and not (id=any(kept));
      if not found then raise exception 'Invalid page section' using errcode='23514'; end if;
    end if;
    kept := array_append(kept,sid);
    if kind='text' then
      if jsonb_typeof(row_data->'media_references') is distinct from 'array' then
        raise exception 'Missing placement data' using errcode='23514';
      end if;
      update public.page_sections set arrangement=row_data->>'arrangement',
        layout=case when row_data->>'arrangement' in ('left','right') then 'split'
          when (row_data->>'columns_count')::integer>1 then 'grid' else 'full' end,
        text_width=(row_data->>'text_width')::integer,alignment=row_data->>'alignment',
        columns_count=(row_data->>'columns_count')::integer,spacing=row_data->>'spacing' where id=sid;
      delete from public.media_references where page_section_id=sid;
      file_pos := 0;
      for ref in select value from jsonb_array_elements(row_data->'media_references') loop
        file_pos := file_pos+1;
        insert into public.media_references(page_section_id,media_id,youtube_id,start_seconds,crop,
          display_order,layout,caption,alt_text,is_visible)
        values(sid,(ref->>'media_id')::uuid,ref->>'youtube_id',(ref->>'start_seconds')::integer,
          nullif(ref->'crop','null'::jsonb),file_pos,'detail',ref->>'caption',ref->>'alt_text',(ref->>'is_visible')::boolean);
      end loop;
    end if;
  end loop;
  if exists(select from public.page_sections where page_id=page_key and section_type<>'text' and not(id=any(kept))) then
    raise exception 'Missing built-in section' using errcode='23514';
  end if;
  delete from public.page_sections where page_id=page_key and section_type='text' and not(id=any(kept));
  set constraints public.section_position immediate;
  return stamp;
end;
$$;
revoke all on function public.save_page_sections(uuid,timestamptz,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_page_sections(uuid,timestamptz,jsonb) to authenticated;

-- Simulate the first save and concurrent edits without publishing any data.
savepoint page_editor_checks;
do $$
declare uid uuid;
begin
  if has_function_privilege('anon','public.save_page_sections(uuid,timestamptz,jsonb)','execute') then
    raise exception 'Anonymous save permission';
  end if;
  select user_id into strict uid from portfolio_private.administrators where is_active limit 1;
  perform set_config('request.jwt.claim.sub',uid::text,true);
end;
$$;
set local role authenticated;
do $$
declare
  page_key uuid;
  original timestamptz;
  saved timestamptz;
  sections jsonb;
  picture uuid;
begin
  select id,updated_at into strict page_key,original from public.pages where slug='/';
  select jsonb_agg(to_jsonb(s) || '{"is_visible":false}' order by display_order desc)
    into sections from public.page_sections s where page_id=page_key and section_type<>'text';
  insert into public.media(storage_path,mime_type,size_bytes) values ('checks/'||gen_random_uuid()::text||'.jpg','image/jpeg',10) returning id into picture;
  sections := sections || jsonb_build_array(jsonb_build_object('section_type','text','heading','Fixture',
    'content','{"text":"Example"}'::jsonb,'is_visible',true,'arrangement','left','alignment','start',
    'columns_count',2,'spacing','normal','text_width',50,'media_references',jsonb_build_array(
      jsonb_build_object('media_id',picture,'is_visible',true),
      '{"youtube_id":"Ab12_34-567","start_seconds":5,"is_visible":true}'::jsonb)));
  saved := public.save_page_sections(page_key,original,sections);
  begin
    perform public.save_page_sections(page_key,original,sections);
    raise exception 'Stale save accepted';
  exception when no_data_found then null;
  end;
  begin
    perform public.save_page_sections(page_key,saved,'[]');
    raise exception 'Built-in deletion accepted';
  exception when check_violation then null;
  end;
  perform set_config('checks.page',page_key::text,true);
  perform set_config('checks.picture',picture::text,true);
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  begin
    perform public.save_page_sections(page_key,saved,sections);
    raise exception 'Non-admin save accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if (select count(*) from public.page_sections where page_id=current_setting('checks.page')::uuid)<>1
    or not exists(select from public.media where id=current_setting('checks.picture')::uuid) then
    raise exception 'Page publication or media read failed';
  end if;
end;
$$;
reset role;
rollback to savepoint page_editor_checks;
commit;
