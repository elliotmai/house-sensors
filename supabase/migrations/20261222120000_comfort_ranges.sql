-- Comfort ranges: house and pool defaults, plus per-sensor overrides.
--
-- NOT RUN. Written for review; nothing has been applied to any database.
--
-- What this file changes, and why each piece is needed:
--
-- 1. pool.state.key has a check constraint (from Hive's pool migration) that
--    lists the allowed keys. 'comfort' is not on it, so the defaults insert
--    would fail. The constraint is replaced with the same list plus 'comfort'.
--
-- 2. pool.set_sensor (Hive's pool migration) only accepts displayName, color,
--    alive and location. Per-sensor comfort saves send comfortMin, comfortMax
--    and comfortGroup, which would be rejected. The function is replaced with
--    the same body, extended to those three keys, with the same SECURITY
--    INVOKER and grants. Row-level security still decides who may write.
--
-- 3. pool.set_comfort_defaults checked membership with a helper that does not
--    exist, pool.is_household_member. The check now uses core.is_member(hid),
--    the same test that row-level security uses for pool.sensors and that
--    pool.set_sensor relies on.
--
-- 4. set_comfort_defaults wrote both groups every time, so a call with only
--    'house' nulled 'pool'. It now merges: only the groups provided change.

-- 1. Allow the 'comfort' key on pool.state.
alter table pool.state drop constraint if exists pool_state_key_check;
alter table pool.state add constraint pool_state_key_check check (key in (
  'live', 'diagnostics', 'sdr_recovery', 'stats/records',
  'commands/restart', 'commands/reset_sdr', 'non-weather-latest', 'comfort'
));

-- 2. Accept the comfort keys in per-sensor saves, with the same checks as the
--    rest of the settings: a known group, and a range inside 32-120 °F, min below max.
create or replace function pool.set_sensor(hid uuid, sensor text, patch jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  lo numeric;
  hi numeric;
begin
  if exists (select 1 from jsonb_object_keys(patch) k where k not in
      ('displayName', 'color', 'alive', 'location', 'comfortMin', 'comfortMax', 'comfortGroup')) then
    raise exception 'only displayName, color, alive, location and comfort settings can be changed' using errcode = '22023';
  end if;
  if (patch->>'comfortGroup') is not null and (patch->>'comfortGroup') not in ('house', 'pool') then
    raise exception 'comfortGroup must be house or pool' using errcode = '22023';
  end if;
  lo := (patch->>'comfortMin')::numeric;
  hi := (patch->>'comfortMax')::numeric;
  if lo is not null and (lo < 32 or lo > 120) then
    raise exception 'comfortMin must be 32-120 °F' using errcode = '22023';
  end if;
  if hi is not null and (hi < 32 or hi > 120) then
    raise exception 'comfortMax must be 32-120 °F' using errcode = '22023';
  end if;
  if lo is not null and hi is not null and lo >= hi then
    raise exception 'comfortMin must be below comfortMax' using errcode = '22023';
  end if;
  insert into pool.sensors (household_id, id, data) values (hid, sensor, patch)
    on conflict (household_id, id) do update set data = pool.sensors.data || excluded.data;
end $$;
revoke execute on function pool.set_sensor(uuid, text, jsonb) from public, anon;
grant execute on function pool.set_sensor(uuid, text, jsonb) to authenticated, service_role;

-- 3 and 4. House and pool defaults, merged into pool.state under 'comfort'.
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
  current jsonb;
begin
  if not core.is_member(hid) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  if jsonb_typeof(defaults) is distinct from 'object' then
    raise exception 'defaults must be an object' using errcode = '22023';
  end if;

  -- Validate every group that was sent before anything is written.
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

  -- Start from what is stored, then replace only the groups that were sent.
  select data into current from pool.state where household_id = hid and key = 'comfort';
  current := coalesce(current, '{}'::jsonb);

  foreach grp in array array['house', 'pool'] loop
    if defaults ? grp then
      current := jsonb_set(current, array[grp], jsonb_build_object(
        'min', (defaults -> grp ->> 'min')::numeric,
        'max', (defaults -> grp ->> 'max')::numeric));
    end if;
  end loop;

  insert into pool.state (household_id, key, data, updated_at)
  values (hid, 'comfort', current, now())
  on conflict (household_id, key)
  do update set data = excluded.data, updated_at = excluded.updated_at;
end;
$$;

revoke all on function pool.set_comfort_defaults(uuid, jsonb) from public, anon;
grant execute on function pool.set_comfort_defaults(uuid, jsonb) to authenticated;
