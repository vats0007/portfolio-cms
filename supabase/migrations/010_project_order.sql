-- Run after 009. The deferrable project_position constraint checks the pair
-- together at statement end. A stale pair rolls back the entire statement.
begin;
create function public.swap_project_order(
  first_id uuid, first_position integer, second_id uuid, second_position integer
) returns void language plpgsql security invoker set search_path = ''
as $$
declare
  changed integer;
begin
  if public.is_portfolio_admin() is not true then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  update public.projects
    set display_order = case when id = first_id then second_position else first_position end
    where (id = first_id and display_order = first_position)
       or (id = second_id and display_order = second_position);
  get diagnostics changed = row_count;
  if changed <> 2 then raise exception 'Refresh project order' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.swap_project_order(uuid,integer,uuid,integer) from public, anon, authenticated;
grant execute on function public.swap_project_order(uuid,integer,uuid,integer) to authenticated;

savepoint order_check;
do $$
declare
  admin_id uuid;
begin
  if has_function_privilege('anon','public.swap_project_order(uuid,integer,uuid,integer)','execute') then
    raise exception 'Anonymous swap access';
  end if;
  select user_id into strict admin_id from portfolio_private.administrators where is_active limit 1;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
end;
$$;
set local role authenticated;
do $$
declare
  pos integer;
  a uuid;
  b uuid;
begin
  select coalesce(max(display_order), 0) + 1 into pos from public.projects;
  insert into public.projects(title, slug, display_order) values ('A', gen_random_uuid()::text, pos) returning id into a;
  insert into public.projects(title, slug, display_order) values ('B', gen_random_uuid()::text, pos+1) returning id into b;
  perform public.swap_project_order(a,pos,b,pos+1);
  if not exists (select from public.projects where id=a and display_order=pos+1)
    or not exists (select from public.projects where id=b and display_order=pos) then
    raise exception 'Swap failed';
  end if;
  begin
    perform public.swap_project_order(a,pos,b,pos+1);
    raise exception 'Stale swap succeeded';
  exception when no_data_found then null;
  end;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  begin
    perform public.swap_project_order(a,pos+1,b,pos);
    raise exception 'Non-admin swapped projects';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
rollback to savepoint order_check;
commit;
