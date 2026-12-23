/**
 * Pure helpers behind the house map, the room sheet, Trends bands and Stats.
 * No React, no DOM, so they can be unit-tested with `node --test`.
 *
 * Every room here comes from a sensor's location text. Nothing is invented:
 * a room exists only if a sensor says it is there.
 */
import { comfortState, comfortGroupOf, resolveComfort, timeInComfort } from './comfort.js';
import { C } from './theme.js';

/** Common room names, in the order a house usually reads (kitchen next to living room, etc.). */
const ROOM_ORDER = [
  'living room', 'kitchen', 'dining room', 'bedroom', 'office', 'bathroom', 'bath',
  'nursery', 'hall', 'laundry', 'den', 'basement', 'utility', 'garage',
];

const orderRank = (name) => {
  const i = ROOM_ORDER.indexOf(name.trim().toLowerCase());
  return i === -1 ? ROOM_ORDER.length : i;
};

const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/** Pool probes are sensors in the 'pool' comfort group; they are drawn apart from rooms. */
export const isPoolSensor = (cfg) => comfortGroupOf(cfg) === 'pool';

/**
 * Rooms from enabled sensors, grouped by location text (or name when there is none).
 * Pool probes are left out. Returns [{ name, members: [{ key, cfg }] }].
 */
export const roomsFromSensors = (sensors) => {
  const byName = new Map();
  sensors.forEach(({ key, cfg }) => {
    if (isPoolSensor(cfg)) return;
    const name = (cfg.location || '').trim() || cfg.displayName || key;
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push({ key, cfg });
  });
  return [...byName.entries()]
    .map(([name, members]) => ({ name, members }))
    .sort((a, b) => orderRank(a.name) - orderRank(b.name) || a.name.localeCompare(b.name));
};

/** Pool probes among the sensors, as [{ key, cfg }]. */
export const poolSensorsOf = (sensors) => sensors.filter(({ cfg }) => isPoolSensor(cfg));

/**
 * Default plan layout: rooms fill rows of `cols` cells in ROOM_ORDER. A short
 * last row stretches its cells to the full width, so edges line up.
 * Returns { rects: [{ name, x, y, w, h }], cols, rows } in grid units.
 */
export const layoutRooms = (names, cols = 3) => {
  const rects = [];
  const rows = Math.ceil(names.length / cols);
  for (let r = 0; r < rows; r += 1) {
    const row = names.slice(r * cols, r * cols + cols);
    const span = cols / row.length;
    row.forEach((name, i) => rects.push({ name, x: i * span, y: r, w: span, h: 1 }));
  }
  return { rects, cols, rows };
};

/** Mean of the members' readings in `values` (a snapshot keyed by sensor), or null. */
export const averageOf = (members, values) => {
  const vs = members.map((m) => values?.[m.key]).filter(isFiniteNumber);
  return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
};

/** The comfort range a room is held to: its first sensor's range (rooms share one in practice). */
export const roomRange = (members, defaults) => resolveComfort(members[0].cfg, defaults);

/** Comfort state of a room's current average: 'low' | 'ok' | 'high' | 'unknown'. */
export const roomState = (members, values, defaults) =>
  comfortState(averageOf(members, values), roomRange(members, defaults));

/**
 * The room's average at one moment of history: the nearest row within `maxGapSec`.
 * Returns a snapshot-like object (sensor key -> °F), or null.
 */
export const snapshotAt = (rows, unixSec, maxGapSec = 1800) => {
  let best = null;
  let bestGap = Infinity;
  (rows || []).forEach((r) => {
    const gap = Math.abs(r.unix_timestamp - unixSec);
    if (gap < bestGap) { best = r; bestGap = gap; }
  });
  return best && bestGap <= maxGapSec ? best : null;
};

/**
 * A room's average over time: [{ t, v }] for rows in [sinceSec, untilSec].
 * Rows where no member reports are skipped (a gap, not a zero).
 */
export const roomSeries = (rows, members, sinceSec, untilSec) => {
  const out = [];
  (rows || []).forEach((r) => {
    if (r.unix_timestamp < sinceSec || r.unix_timestamp > untilSec) return;
    const v = averageOf(members, r);
    if (v != null) out.push({ t: r.unix_timestamp, v });
  });
  return out;
};

/**
 * Share of a room's readings inside its range over the rows given, or null.
 * Each row contributes one averaged value, so a room with three sensors counts once per row.
 */
export const roomTimeInComfort = (rows, members, defaults) => {
  const range = roomRange(members, defaults);
  const series = (rows || []).map((r) => averageOf(members, r));
  return timeInComfort(series, range);
};

/**
 * Time in comfort for every room, in room order.
 * Returns [{ name, share, samples }]; share is null when a room has no readings.
 */
export const timeInComfortByRoom = (rows, rooms, defaults) =>
  rooms.map(({ name, members }) => {
    const samples = (rows || []).filter((r) => averageOf(members, r) != null).length;
    return { name, share: roomTimeInComfort(rows, members, defaults), samples };
  });

/**
 * Average value per local hour of day (0-23) for one sensor key.
 * Returns 24 entries { hour, avg, n }; avg is null for an hour with no data.
 */
export const hourOfDayAverages = (rows, key) => {
  const acc = Array.from({ length: 24 }, () => ({ sum: 0, n: 0 }));
  (rows || []).forEach((r) => {
    const v = r[key];
    if (!isFiniteNumber(v)) return;
    const h = new Date(r.unix_timestamp * 1000).getHours();
    acc[h].sum += v;
    acc[h].n += 1;
  });
  return acc.map((a, hour) => ({ hour, avg: a.n ? a.sum / a.n : null, n: a.n }));
};

/** Local calendar day key, e.g. '2026-12-22'. */
const dayKey = (unixSec) => {
  const d = new Date(unixSec * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Best and worst day by time in comfort, across all rooms, from hourly rows.
 * A day counts only with at least `minSamples` readings, so a half day cannot win.
 * Returns { best, worst }, each { day, unix, share, samples }, or null when fewer than two days qualify.
 */
export const bestAndWorstDay = (hourlyRows, rooms, defaults, minSamples = 12) => {
  const days = new Map();
  (hourlyRows || []).forEach((r) => {
    const key = dayKey(r.unix_timestamp);
    if (!days.has(key)) days.set(key, { unix: r.unix_timestamp, ok: 0, total: 0 });
    const d = days.get(key);
    d.unix = Math.min(d.unix, r.unix_timestamp);
    rooms.forEach(({ members }) => {
      const v = averageOf(members, r);
      if (v == null) return;
      const range = roomRange(members, defaults);
      d.total += 1;
      if (comfortState(v, range) === 'ok') d.ok += 1;
    });
  });
  const qualified = [...days.entries()]
    .filter(([, d]) => d.total >= minSamples)
    .map(([day, d]) => ({ day, unix: d.unix, share: d.ok / d.total, samples: d.total }))
    .sort((a, b) => b.share - a.share || a.unix - b.unix);
  if (qualified.length < 2) return null;
  return { best: qualified[0], worst: qualified[qualified.length - 1] };
};

/**
 * Trend of one sensor over the last hour against the hour before it.
 * Returns 'rising' | 'falling' | 'steady' | null (not enough readings).
 */
export const trendOf = (rows, key, nowSec, threshold = 0.5) => {
  const avgBetween = (from, to) => {
    const vs = (rows || []).filter((r) => r.unix_timestamp > from && r.unix_timestamp <= to)
      .map((r) => r[key]).filter(isFiniteNumber);
    return vs.length >= 2 ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
  };
  const recent = avgBetween(nowSec - 3600, nowSec);
  const before = avgBetween(nowSec - 7200, nowSec - 3600);
  if (recent == null || before == null) return null;
  if (recent - before > threshold) return 'rising';
  if (before - recent > threshold) return 'falling';
  return 'steady';
};

/**
 * Comfort bands for the sensors shown on a chart: one per visible sensor, in its own colour.
 * Returns [{ key, min, max, color, source }].
 */
export const comfortBands = (visibleKeys, sensorConfig, defaults) =>
  visibleKeys
    .filter((key) => sensorConfig[key])
    .map((key) => {
      const cfg = sensorConfig[key];
      const range = resolveComfort(cfg, defaults);
      return { key, min: range.min, max: range.max, color: cfg.color || C.accent, source: range.source };
    });

/**
 * How a room looks for its temperature: 'cold' | 'warm' | 'ok' | 'none', with a
 * strength from 0 to 1 that grows the further the value is outside its range
 * (8 °F outside = full strength). Drives the glow on the map.
 */
export const toneOf = (value, range) => {
  if (!isFiniteNumber(value)) return { tone: 'none', strength: 0 };
  if (value < range.min) return { tone: 'cold', strength: Math.min(1, (range.min - value) / 8) };
  if (value > range.max) return { tone: 'warm', strength: Math.min(1, (value - range.max) / 8) };
  return { tone: 'ok', strength: 0 };
};

/**
 * Where everything sits on the map, as fractions of the map box (0-1 both ways),
 * so the canvas and the HTML labels line up at any size.
 * `names` are the room names in layout order; the pool sits to the right when present.
 */
export const houseGeometry = ({ names, cols = 3, hasPool = false }) => {
  const { rects, rows } = layoutRooms(names, cols);
  const x0 = 0.05;
  const x1 = hasPool ? 0.72 : 0.95;
  const y0 = 0.25;
  const y1 = 0.9;
  const cw = (x1 - x0) / cols;
  const ch = rows ? (y1 - y0) / rows : 0;
  return {
    sky: { left: x0, top: 0.04, width: x1 - x0, height: 0.15 },
    house: { left: x0, top: y0, width: x1 - x0, height: rows * ch },
    rooms: rects.map((r) => ({
      name: r.name,
      left: x0 + r.x * cw,
      top: y0 + r.y * ch,
      width: r.w * cw,
      height: r.h * ch,
    })),
    pool: hasPool ? { left: 0.76, top: 0.46, width: 0.2, height: 0.27 } : null,
  };
};

/** Split location text like 'Laundry Room - counter under window' into the room and the spot in it. */
export const splitPlace = (name) => {
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(name || '');
  return m ? { room: m[1], spot: m[2] } : { room: name || '', spot: null };
};

/** Short labels for the map: just the room, unless two locations would then read the same. */
export const shortNames = (names) => {
  const count = {};
  names.forEach((n) => { const { room } = splitPlace(n); count[room] = (count[room] || 0) + 1; });
  return Object.fromEntries(names.map((n) => {
    const { room } = splitPlace(n);
    return [n, count[room] === 1 ? room : n];
  }));
};

/**
 * The house in one sentence, from items with a `tone` ('cold' | 'warm' | 'ok' | 'none').
 * Rooms with no signal are never counted as comfortable: `silent` says how many there are.
 */
export const houseSummary = (items) => {
  const of = (tone) => items.filter((r) => r.tone === tone).length;
  const cold = of('cold');
  const warm = of('warm');
  const silent = of('none');
  const total = items.length - silent;
  const rooms = (n) => `${n} room${n === 1 ? '' : 's'}`;
  let text;
  if (!total) text = 'No rooms are reporting';
  else if (cold && warm) text = `${rooms(cold)} too cold, ${warm} too warm`;
  else if (cold || warm) {
    const n = cold || warm;
    const word = cold ? 'too cold' : 'too warm';
    if (n === total && total > 1 && !silent) text = `Every room is ${word}`;
    else text = `${rooms(n)} ${n === 1 ? 'is' : 'are'} ${word}`;
  } else if (silent) text = `${rooms(total)} comfortable, ${silent} quiet`;
  else text = total === 1 ? 'The room is comfortable' : 'Every room is comfortable';
  return { text, cold, warm, silent, total };
};
