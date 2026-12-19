-- Run after 010. Only the authenticated administrator may save.
-- Project fields, section order and media placements commit together.
begin;
create or replace function public.save_case_study(
  project_key uuid, expected_update timestamptz, fields jsonb, sections jsonb
) returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  p public.projects;
  target uuid;
  section_key uuid;
  kept uuid[] := '{}';
  block jsonb;
  placement jsonb;
  position_no integer := 0;
  media_position_no integer;
begin
  if public.is_portfolio_admin() is not true then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  if jsonb_typeof(sections) is distinct from 'array' or jsonb_typeof(fields) is distinct from 'object' then
    raise exception 'Incomplete editor data' using errcode = '23514';
  end if;
  p := jsonb_populate_record(null::public.projects, fields);
  if project_key is null then
    insert into public.projects(title,slug,description,category,release_year,cover_path,image_alt,
      role,studio,engine,tools,platforms,team_size,duration,contributions,critical_reception,
      results,development_process_url,external_links,status,is_featured,display_order)
    values(p.title,p.slug,p.description,p.category,p.release_year,p.cover_path,p.image_alt,
      p.role,p.studio,p.engine,p.tools,p.platforms,p.team_size,p.duration,p.contributions,p.critical_reception,
      p.results,p.development_process_url,p.external_links,p.status,p.is_featured,p.display_order)
    returning id into target;
  else
    update public.projects set title=p.title,slug=p.slug,description=p.description,category=p.category,
      release_year=p.release_year,cover_path=p.cover_path,image_alt=p.image_alt,role=p.role,studio=p.studio,
      engine=p.engine,tools=p.tools,platforms=p.platforms,team_size=p.team_size,duration=p.duration,
      contributions=p.contributions,critical_reception=p.critical_reception,results=p.results,
      development_process_url=p.development_process_url,external_links=p.external_links,status=p.status,
      is_featured=p.is_featured,display_order=p.display_order
      where id=project_key and updated_at=expected_update returning id into target;
    if not found then raise exception 'Stale edit' using errcode = 'P0002'; end if;
  end if;
  set constraints public.project_section_position deferred;
  for block in select value from jsonb_array_elements(sections) loop
    position_no := position_no + 1;
    section_key := (block->>'id')::uuid;
    if jsonb_typeof(block->'media_references') is distinct from 'array' then
      raise exception 'Missing placements' using errcode = '23514';
    end if;
    if section_key is null then
      insert into public.project_sections(project_id,section_type,heading,layout,pair_key,content,is_visible,display_order)
        values(target,block->>'section_type',block->>'heading',block->>'layout',block->>'pair_key',
          block->'content',(block->>'is_visible')::boolean,position_no) returning id into section_key;
    else
      if section_key = any(kept) or not exists(select from public.project_sections where id=section_key and project_id=target) then
        raise exception 'Invalid section' using errcode = '23514';
      end if;
      -- Detach placements before changing steps. The library files stay intact.
      delete from public.media_references where project_section_id=section_key;
      update public.project_sections set section_type=block->>'section_type',heading=block->>'heading',
        layout=block->>'layout',pair_key=block->>'pair_key',content=block->'content',
        is_visible=(block->>'is_visible')::boolean,display_order=position_no
        where id=section_key and project_id=target;
    end if;
    kept := array_append(kept,section_key);
    media_position_no := 0;
    for placement in select value from jsonb_array_elements(block->'media_references') loop
      if placement->>'step_id' is null then media_position_no := media_position_no + 1; end if;
      insert into public.media_references(media_id,project_section_id,step_id,display_order,layout,caption,alt_text,is_visible)
        values((placement->>'media_id')::uuid,section_key,placement->>'step_id',
          case when placement->>'step_id' is null then media_position_no else 1 end,
          placement->>'layout',placement->>'caption',placement->>'alt_text',(placement->>'is_visible')::boolean);
    end loop;
  end loop;
  delete from public.project_sections where project_id=target and not (id=any(kept));
  set constraints public.project_section_position immediate;
  return target;
end;
$$;
revoke all on function public.save_case_study(uuid,timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.save_case_study(uuid,timestamptz,jsonb,jsonb) to authenticated;

savepoint verify_editor;
do $$
declare
  admin_id uuid;
begin
  if has_function_privilege('anon','public.save_case_study(uuid,timestamptz,jsonb,jsonb)','execute') then
    raise exception 'Anonymous editor access';
  end if;
  select user_id into strict admin_id from portfolio_private.administrators where is_active limit 1;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
end;
$$;
set local role authenticated;
do $$
declare
  fields jsonb;
  blocks jsonb;
  asset uuid;
  target uuid;
  stamp timestamptz;
  key_name text := 'checks/' || gen_random_uuid()::text || '.png';
begin
  insert into public.media(storage_path,mime_type,size_bytes) values(key_name,'image/png',42) returning id into asset;
  select jsonb_build_object('title','Editor check','slug',gen_random_uuid()::text,'description','Test',
    'status','draft','is_featured',false,'display_order',coalesce(max(display_order),0)+1,
    'tools','[]'::jsonb,'platforms','[]'::jsonb,'external_links','[]'::jsonb,
    'contributions','[]'::jsonb,'critical_reception','[]'::jsonb) into fields from public.projects;
  blocks := jsonb_build_array(jsonb_build_object('section_type','gallery','heading','Gallery','layout','gallery',
    'is_visible',true,'content','{}'::jsonb,'media_references',jsonb_build_array(
      jsonb_build_object('media_id',asset,'layout','wide','is_visible',true))),
    '{"section_type":"custom","heading":"Notes","layout":"full","is_visible":false,"content":{"body":"Hidden"},"media_references":[]}'::jsonb);
  target := public.save_case_study(null,null,fields,blocks);
  select updated_at into stamp from public.projects where id=target;
  select jsonb_agg((blocks->(display_order-1)) || jsonb_build_object('id',id) order by display_order desc)
    into blocks from public.project_sections where project_id=target;
  fields := fields || '{"status":"published"}'::jsonb;
  begin
    perform public.save_case_study(target,stamp,fields,jsonb_set(blocks,'{1,media_references,0,step_id}','"missing"'));
    raise exception 'Unknown step accepted';
  exception when check_violation then null;
  end;
  if not exists(select from public.projects where id=target and status='draft' and updated_at=stamp) then
    raise exception 'Failed write leaked changes';
  end if;
  perform public.save_case_study(target,stamp,fields,blocks);
  begin
    perform public.save_case_study(target,stamp,fields,'[]');
    raise exception 'Stale edit succeeded';
  exception when no_data_found then null;
  end;
  perform set_config('checks.project',target::text,true);
  perform set_config('checks.asset',asset::text,true);
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  begin
    perform public.save_case_study(null,null,fields,blocks);
    raise exception 'Non-admin save accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if (select count(*) from public.project_sections where project_id=current_setting('checks.project')::uuid) <> 1
    or not exists(select from public.project_sections where project_id=current_setting('checks.project')::uuid
      and display_order=2 and section_type='gallery')
    or not exists(select from public.media where id=current_setting('checks.asset')::uuid) then
    raise exception 'Published gallery or hidden section check failed';
  end if;
end;
$$;
reset role;
rollback to savepoint verify_editor;
commit;
