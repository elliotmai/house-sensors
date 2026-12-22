/**
 * Comfort ranges: what "too cold" and "too hot" mean for each sensor.
 *
 * Two house-wide defaults (house rooms and the pool) live in pool.state under
 * the key `comfort`. A sensor can override them with its own min/max, stored on
 * its sensor record as `comfortMin` / `comfortMax` (°F). A sensor with no
 * override uses the default for its group, and `comfortGroup: 'pool'` puts a
 * sensor in the pool group. Everything here is pure so it can be unit-tested.
 */

/** Starting defaults, used until the household saves its own. */
export const DEFAULT_COMFORT = {
  house: { min: 68, max: 74 },
  pool: { min: 78, max: 88 },
};

/** Ranges outside this span are typos, not comfort settings. */
const LIMIT_MIN = 32;
const LIMIT_MAX = 120;

/** A usable °F pair: both numbers, inside the limits, min below max. */
export const isValidRange = (min, max) =>
  typeof min === 'number' && typeof max === 'number' &&
  Number.isFinite(min) && Number.isFinite(max) &&
  min >= LIMIT_MIN && max <= LIMIT_MAX && min < max;

/** Turn a sensor's group string into a known group name. */
export const comfortGroupOf = (sensorCfg) => (sensorCfg?.comfortGroup === 'pool' ? 'pool' : 'house');

/**
 * The range a sensor is held to, plus where it came from:
 *   source 'custom' → the sensor's own override
 *   source 'house' / 'pool' → the group default it inherits
 */
export const resolveComfort = (sensorCfg, defaults = DEFAULT_COMFORT) => {
  if (isValidRange(sensorCfg?.comfortMin, sensorCfg?.comfortMax)) {
    return { min: sensorCfg.comfortMin, max: sensorCfg.comfortMax, source: 'custom' };
  }
  const group = comfortGroupOf(sensorCfg);
  const d = defaults?.[group] && isValidRange(defaults[group].min, defaults[group].max)
    ? defaults[group]
    : DEFAULT_COMFORT[group];
  return { min: d.min, max: d.max, source: group };
};

/** 'low' | 'ok' | 'high', or 'unknown' with no reading. Edges count as comfortable. */
export const comfortState = (valueF, range) => {
  if (typeof valueF !== 'number' || !Number.isFinite(valueF)) return 'unknown';
  if (valueF < range.min) return 'low';
  if (valueF > range.max) return 'high';
  return 'ok';
};

/** Words for the state, so the UI never relies on colour alone. */
export const COMFORT_WORD = { low: 'Too cold', ok: 'Comfortable', high: 'Too warm', unknown: 'No reading' };

/** The line a settings row shows: 'Uses house range 68–74', 'Custom 64–70'. */
export const describeComfort = (resolved) => {
  const span = `${resolved.min}–${resolved.max}`;
  if (resolved.source === 'custom') return `Custom ${span}`;
  return `Uses ${resolved.source} range ${span}`;
};

/** How many sensors inherit a given group default (what a default change moves). */
export const countInheriting = (sensorConfig, group, defaults = DEFAULT_COMFORT) =>
  Object.values(sensorConfig || {}).filter((cfg) =>
    cfg?.enabled !== false && resolveComfort(cfg, defaults).source === group
  ).length;

/**
 * Fraction of readings inside the range, from an array of °F values
 * (null/undefined skipped). Returns null when there is nothing to count.
 */
export const timeInComfort = (values, range) => {
  const counted = (values || []).filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (!counted.length) return null;
  const ok = counted.filter((v) => comfortState(v, range) === 'ok').length;
  return ok / counted.length;
};

/** Read the stored defaults blob back into a safe shape. */
export const parseComfortDefaults = (stored) => {
  const out = { house: { ...DEFAULT_COMFORT.house }, pool: { ...DEFAULT_COMFORT.pool } };
  ['house', 'pool'].forEach((group) => {
    const r = stored?.[group];
    if (r && isValidRange(r.min, r.max)) out[group] = { min: r.min, max: r.max };
  });
  return out;
};

/**
 * Enabled sensors that keep their own range, in any group (the "M keep their
 * own" count shown after a default change).
 */
export const countOwnRange = (sensorConfig) =>
  Object.values(sensorConfig || {}).filter((cfg) =>
    cfg?.enabled !== false && isValidRange(cfg.comfortMin, cfg.comfortMax)
  ).length;
