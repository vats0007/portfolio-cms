-- Apply once after 011. Existing files, crops and case study content stay in place.
begin;
create function portfolio_private.frame_valid(f jsonb)
returns boolean language sql immutable strict set search_path = '' as $$
  select coalesce(jsonb_typeof(f)='object' and f - array['ratio','x','y','zoom']='{}'
    and jsonb_typeof(f->'ratio')='number' and (f->>'ratio')::numeric between 0.05 and 20
    and jsonb_typeof(f->'x')='number' and (f->>'x')::numeric between 0 and 100
    and jsonb_typeof(f->'y')='number' and (f->>'y')::numeric between 0 and 100
    and jsonb_typeof(f->'zoom')='number' and (f->>'zoom')::numeric between 1 and 4,false);
$$;
create function portfolio_private.crop_valid(c jsonb)
returns boolean language sql immutable strict set search_path = '' as $$
  select coalesce(jsonb_typeof(c)='object' and c - array['desktop','mobile']='{}'
    and portfolio_private.frame_valid(c->'desktop')
    and (not c ? 'mobile' or portfolio_private.frame_valid(c->'mobile')),false);
$$;
revoke all on function portfolio_private.frame_valid(jsonb), portfolio_private.crop_valid(jsonb) from public,anon;
grant execute on function portfolio_private.frame_valid(jsonb), portfolio_private.crop_valid(jsonb) to authenticated;

alter table public.media add column default_crop jsonb
  check (default_crop is null or (mime_type <> 'application/pdf' and portfolio_private.crop_valid(default_crop)));
alter table public.projects add column cover_crop jsonb check (portfolio_private.crop_valid(cover_crop));
grant insert(default_crop),update(default_crop) on public.media to authenticated;
grant update(cover_crop) on public.projects to authenticated;

create table public.project_blocks (
  section_id uuid not null references public.project_sections(id) on delete cascade,
  position_no integer not null check(position_no>0),
  heading text not null default '' check(length(heading)<=160),
  paragraphs jsonb not null default '[]' check (jsonb_typeof(paragraphs)='array'
    and portfolio_private.section_content_valid(jsonb_build_object('paragraphs',paragraphs))),
  arrangement text not null check(arrangement in ('above','below','left','right')),
  text_width integer not null check(text_width in (40,50,60)),
  alignment text not null check(alignment in ('start','center','end')),
  columns_count integer not null check(columns_count between 1 and 4),
  spacing text not null check(spacing in ('compact','normal','airy')),
  is_visible boolean not null default false,
  primary key(section_id,position_no)
);
alter table public.project_blocks enable row level security;
revoke all on public.project_blocks from public,anon,authenticated,service_role;
grant select on public.project_blocks to anon,authenticated;
grant insert,delete on public.project_blocks to authenticated;
create policy manage_blocks on public.project_blocks for all to authenticated
 using ((select portfolio_private.is_admin())) with check ((select portfolio_private.is_admin()));
create policy visible_blocks on public.project_blocks for select to anon,authenticated
 using (is_visible and exists(select from public.project_sections s where s.id=section_id and s.is_visible));

alter table public.media_references
  alter column media_id drop not null,
  add column block_position integer,
  add column crop jsonb check(portfolio_private.crop_valid(crop)),
  add column youtube_id text check(youtube_id ~ '^[a-zA-Z0-9_-]{11}$'),
  add column start_seconds integer check(start_seconds between 0 and 604800),
  add constraint one_source check (
    (media_id is not null and youtube_id is null and start_seconds is null) or
    (media_id is null and youtube_id is not null and crop is null and project_section_id is not null)),
  add constraint block_context check(block_position is null or (project_section_id is not null and step_id is null)),
  add constraint block_parent foreign key(project_section_id,block_position)
    references public.project_blocks(section_id,position_no) on delete cascade,
  drop constraint media_position,
  add constraint media_position unique nulls not distinct
    (page_section_id,project_section_id,block_position,step_id,display_order) deferrable initially immediate;
grant insert(block_position,crop,youtube_id,start_seconds) on public.media_references to authenticated;
-- The existing section, step and placement policies still apply. A hidden
-- block must also prevent the attached file from becoming publicly readable.
create policy block_guard on public.media_references as restrictive for select to anon,authenticated
 using (block_position is null or (select portfolio_private.is_admin()) or exists(
   select from public.project_blocks b where b.section_id=project_section_id and b.position_no=block_position));

-- Keep the tested project/section write and stale-edit checks from 011.
-- Detach old placements there, then rebuild the ordered blocks and their
-- placements in this same transaction. An invalid attachment rolls it all back.
create function public.save_visual_case_study(
  project_key uuid, expected_update timestamptz, fields jsonb, sections jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  target uuid;
  sec jsonb;
  clean jsonb;
  sid uuid;
  b jsonb;
  r jsonb;
  si integer := 0;
  bi integer;
  ri integer;
begin
  if public.is_portfolio_admin() is not true then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  if jsonb_typeof(sections) is distinct from 'array' or exists(
    select from jsonb_array_elements(sections) s where jsonb_typeof(s->'blocks') is distinct from 'array'
       or jsonb_typeof(s->'media_references') is distinct from 'array') then
    raise exception 'Incomplete case study' using errcode='23514';
  end if;
  select coalesce(jsonb_agg((v - 'blocks') || '{"media_references":[]}'::jsonb order by n),'[]')
    into clean from jsonb_array_elements(sections) with ordinality as x(v,n);
  target := public.save_case_study(project_key,expected_update,fields,clean);
  update public.projects set cover_crop=nullif(fields->'cover_crop','null'::jsonb) where id=target;
  for sec in select value from jsonb_array_elements(sections) loop
    si := si+1;
    select id into strict sid from public.project_sections where project_id=target and display_order=si;
    delete from public.project_blocks where section_id=sid;
    bi := 0;
    for b in select value from jsonb_array_elements(jsonb_build_array(sec - 'blocks') || (sec->'blocks')) loop
      if bi>0 then
        insert into public.project_blocks(section_id,position_no,heading,paragraphs,arrangement,
          text_width,alignment,columns_count,spacing,is_visible)
        values(sid,bi,b->>'heading',b->'paragraphs',b->>'arrangement',(b->>'text_width')::int,
          b->>'alignment',(b->>'columns_count')::int,b->>'spacing',(b->>'is_visible')::boolean);
      end if;
      if jsonb_typeof(b->'media_references') is distinct from 'array' then
        raise exception 'Missing block media' using errcode='23514';
      end if;
      ri := 0;
      for r in select value from jsonb_array_elements(b->'media_references') loop
        if r->>'step_id' is null then ri := ri+1; end if;
        insert into public.media_references(project_section_id,step_id,block_position,
          media_id,youtube_id,start_seconds,crop,display_order,layout,caption,alt_text,is_visible)
        values(sid,r->>'step_id',nullif(bi,0),(r->>'media_id')::uuid,r->>'youtube_id',
          (r->>'start_seconds')::integer,nullif(r->'crop','null'::jsonb),
          case when r->>'step_id' is null then ri else 1 end,r->>'layout',r->>'caption',
          r->>'alt_text',(r->>'is_visible')::boolean);
      end loop;
      bi := bi+1;
    end loop;
  end loop;
  return target;
end;
$$;
revoke all on function public.save_visual_case_study(uuid,timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.save_visual_case_study(uuid,timestamptz,jsonb,jsonb) to authenticated;

savepoint visual_checks;
do $$
declare admin_id uuid;
begin
  if has_function_privilege('anon','public.save_visual_case_study(uuid,timestamptz,jsonb,jsonb)','execute') then
    raise exception 'Anonymous write access';
  end if;
  select user_id into strict admin_id from portfolio_private.administrators where is_active limit 1;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
end;
$$;
set local role authenticated;
do $$
declare
  fields jsonb;
  sections jsonb;
  target uuid;
  asset uuid;
  stamp timestamptz;
  crop jsonb := '{"desktop":{"ratio":1.5,"zoom":2,"x":35,"y":25},"mobile":{"ratio":0.8,"zoom":1,"x":50,"y":50}}';
  block jsonb := '{"heading":"Example","paragraphs":["Test"],"arrangement":"right","text_width":40,
    "alignment":"start","columns_count":3,"spacing":"normal","is_visible":true,"media_references":[]}';
begin
  insert into public.media(storage_path,mime_type,size_bytes,default_crop)
  values('checks/'||gen_random_uuid()::text||'.png','image/png',42,crop) returning id into asset;
  select jsonb_build_object('title','Visual check','slug',gen_random_uuid()::text,'description','Test',
    'status','published','is_featured',true,'display_order',coalesce(max(display_order),0)+1,
    'tools','[]'::jsonb,'platforms','[]'::jsonb,'external_links','[]'::jsonb,
    'contributions','[]'::jsonb,'critical_reception','[]'::jsonb) into fields from public.projects;
  sections := jsonb_build_array(jsonb_build_object('section_type','custom','heading','Test','layout','full',
    'content','{}'::jsonb,'is_visible',true,'media_references','[]'::jsonb,'blocks',jsonb_build_array(
      block || '{"media_references":[{"youtube_id":"Ab12_34-567","layout":"detail","start_seconds":32,"is_visible":true}]}'::jsonb,
      block || jsonb_build_object('is_visible',false,'media_references',jsonb_build_array(
        jsonb_build_object('media_id',asset,'layout','detail','is_visible',true,'crop',crop))))));
  target := public.save_visual_case_study(null,null,fields,sections);
  select updated_at into stamp from public.projects where id=target;
  select jsonb_set(sections,'{0,id}',to_jsonb(id)) into sections from public.project_sections where project_id=target;
  begin
    perform public.save_visual_case_study(target,stamp,fields,jsonb_set(sections,'{0,blocks,1,media_references,0,crop,desktop,x}','101'));
    raise exception 'Invalid crop accepted';
  exception when check_violation then null;
  end;
  if (select updated_at from public.projects where id=target) is distinct from stamp then raise exception 'Rollback failed'; end if;
  perform public.save_visual_case_study(target,stamp,fields,sections);
  perform set_config('checks.visual_section',sections#>>'{0,id}',true);
  perform set_config('checks.visual_asset',asset::text,true);
  perform set_config('request.jwt.claim.sub','',true);
end;
$$;
reset role;
set local role anon;
do $$
declare sid uuid := current_setting('checks.visual_section')::uuid;
begin
  if (select count(*) from public.project_blocks where section_id=sid)<>1
    or (select count(*) from public.media_references where project_section_id=sid)<>1
    or not exists(select from public.media_references where project_section_id=sid and start_seconds=32)
    or exists(select from public.media where id=current_setting('checks.visual_asset')::uuid) then
    raise exception 'Block publication test failed';
  end if;
end;
$$;
reset role;
rollback to savepoint visual_checks;
commit;
