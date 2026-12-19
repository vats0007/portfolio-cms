-- Run after 012. Preserve existing crops. Size is a percentage of the fitted frame.
begin;
create or replace function portfolio_private.frame_valid(f jsonb)
returns boolean language sql immutable strict set search_path = '' as $$
  select coalesce(jsonb_typeof(f)='object' and f - array['ratio','x','y','zoom','size']='{}'
    and jsonb_typeof(f->'ratio')='number' and (f->>'ratio')::numeric between 0.05 and 20
    and jsonb_typeof(f->'x')='number' and (f->>'x')::numeric between 0 and 100
    and jsonb_typeof(f->'y')='number' and (f->>'y')::numeric between 0 and 100
    and jsonb_typeof(f->'zoom')='number' and (f->>'zoom')::numeric between 1 and 4
    and (not (f ? 'size') or (jsonb_typeof(f->'size')='number'
      and (f->>'size')::numeric between 25 and 150)),false);
$$;

do $$
declare
  original jsonb := '{"ratio":0.5625,"zoom":1,"x":50,"y":50}';
  bad jsonb;
begin
  if not portfolio_private.frame_valid(original)
     or not portfolio_private.crop_valid(jsonb_build_object(
        'desktop',original || '{"size":25}', 'mobile',original || '{"size":150}')) then
    raise exception 'Existing or resized frames rejected';
  end if;
  for bad in select value from jsonb_array_elements(
    '[{"size":24},{"size":151},{"size":null},{"size":"50"},{"zoom":0},{"size":50,"extra":true}]') loop
    if portfolio_private.frame_valid(original || bad) then
      raise exception 'Invalid size or crop accepted';
    end if;
  end loop;
end;
$$;
commit;
