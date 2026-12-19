-- Read-only verification after migration 017. Run as postgres.
do $$
declare
  target regclass;
  routine regprocedure;
begin
  foreach target in array array[
    'portfolio_private.administrators'::regclass, 'public.projects'::regclass,
    'public.project_sections'::regclass, 'public.project_blocks'::regclass,
    'public.pages'::regclass, 'public.page_sections'::regclass,
    'public.media'::regclass, 'public.media_references'::regclass,
    'public.site_settings'::regclass
  ] loop
    if not (select relrowsecurity from pg_class where oid = target) then
      raise exception 'RLS missing on %', target;
    end if;
    if has_any_column_privilege('anon',target,'INSERT,UPDATE,REFERENCES')
       or has_table_privilege('anon',target,'DELETE,TRUNCATE,TRIGGER') then
      raise exception 'Anonymous write privileges on %', target;
    end if;
  end loop;
  foreach routine in array array[
    'public.is_portfolio_admin()'::regprocedure,
    'public.save_project_with_seo(uuid,timestamptz,jsonb,jsonb)'::regprocedure
  ] loop
    if has_function_privilege('anon',routine,'EXECUTE')
       or not has_function_privilege('authenticated',routine,'EXECUTE') then
      raise exception 'Unexpected caller permissions on %', routine;
    end if;
  end loop;
  if not exists (select from pg_class where oid='public.published_site_settings'::regclass
      and 'security_invoker=true'=any(reloptions)) then
    raise exception 'Settings view must use caller permissions';
  end if;
end;
$$;
