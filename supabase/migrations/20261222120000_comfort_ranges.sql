-- Comfort ranges: house and pool defaults, written through a function.
--
-- Per-sensor overrides need no schema change: they are stored inside the
-- existing pool.sensors.data JSON as comfortMin / comfortMax / comfortGroup,
-- through the existing pool.set_sensor(hid, sensor, patch) function.
--
-- The house and pool defaults live in pool.state under key 'comfort'.
-- pool.state is not writable from the browser (only commands are), so the
-- browser calls this function instead.
--
-- NOT RUN. Applied later by Claude after review. Before applying, check the
-- membership test below against the one pool.set_sensor uses: this file
-- assumes a helper named pool.is_household_member(uuid) and must be changed
-- to match if set_sensor checks membership another way.

create or replace function pool.set_comfort_defaults(hid uuid, defaults jsonb)
returns void
language plpgsql
security definer
set search_path = pool, public
as $$
declare
  grp text;
  lo numeric;
  hi numeric;
begin
  if not pool.is_household_member(hid) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;

  -- Validate both groups before anything is written: numbers, inside the
  -- sane span, min strictly below max.
  foreach grp in array array['house', 'pool'] loop
    if defaults ? grp then
      lo := (defaults -> grp ->> 'min')::numeric;
      hi := (defaults -> grp ->> 'max')::numeric;
      if lo is null or hi is null or lo < 32 or hi > 120 or lo >= hi then
        raise exception 'comfort range for % must be 32-120 °F with min below max', grp
          using errcode = '22023';
      end if;
    end if;
  end loop;

  insert into pool.state (household_id, key, data, updated_at)
  values (hid, 'comfort', jsonb_build_object(
      'house', jsonb_build_object('min', (defaults -> 'house' ->> 'min')::numeric,
                                  'max', (defaults -> 'house' ->> 'max')::numeric),
      'pool',  jsonb_build_object('min', (defaults -> 'pool' ->> 'min')::numeric,
                                  'max', (defaults -> 'pool' ->> 'max')::numeric)),
    now())
  on conflict (household_id, key)
  do update set data = excluded.data, updated_at = excluded.updated_at;
end;
$$;

revoke all on function pool.set_comfort_defaults(uuid, jsonb) from public;
grant execute on function pool.set_comfort_defaults(uuid, jsonb) to authenticated;
