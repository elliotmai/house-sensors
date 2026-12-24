/** Turns recorded rows into what the Trends chart draws. Pure. */
import { resolveComfort } from '../config/comfort.js';
import { C } from '../config/theme.js';

const valid = (v) => typeof v === 'number' && Number.isFinite(v) && v > -99;

/** How long a silence must be before the line breaks, from how the rows are spaced. */
const gapOf = (rows) => {
  const steps = rows.slice(1).map((r, i) => r.unix_timestamp - rows[i].unix_timestamp).filter((s) => s > 0).sort((a, b) => a - b);
  return Math.max(1800, (steps[Math.floor(steps.length / 2)] || 0) * 3.5);
};

/** The chosen lines, each with its real readings. */
export const linesOf = (rows, sensors, visible, defaults) => {
  const gap = gapOf(rows);
  const points = (key) => rows.filter((r) => valid(r[key])).map((r) => ({ t: r.unix_timestamp, v: r[key] }));
  const lines = Object.entries(sensors)
    .filter(([key]) => visible[key])
    .map(([key, cfg]) => ({ key, name: cfg.displayName || key, color: cfg.color || C.accent, range: resolveComfort(cfg, defaults), points: points(key), gap }));
  if (visible.outdoor_temp && rows.some((r) => valid(r.outdoor_temp))) {
    const alone = lines.length === 0;
    lines.push({ key: 'outdoor_temp', name: 'Outdoor Temp', color: alone ? C.cool : C.mute, range: null, points: points('outdoor_temp'), gap, dashed: !alone });
  }
  return lines;
};

/** One band per distinct comfort range among the lines given. */
export const bandsOf = (lines) => {
  const ranges = new Map();
  lines.filter((l) => l.range).forEach(({ range }) => ranges.set(`${range.min}-${range.max}`, range));
  const tops = new Set();
  return [...ranges.values()].map(({ min, max }) => {
    const label = tops.has(max) ? '' : `Comfort ${min}–${max}°`;
    tops.add(max);
    return { min, max, label };
  });
};

/** Lowest and highest of the readings and bands, with a little air. */
export const domainOf = (lines, bands) => {
  let lo = Infinity;
  let hi = -Infinity;
  lines.forEach((l) => l.points.forEach((p) => { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); }));
  if (lo > hi) return { lo: 0, hi: 100 };
  bands.forEach((b) => { lo = Math.min(lo, b.min); hi = Math.max(hi, b.max); });
  return { lo: Math.floor(lo - 3), hi: Math.ceil(hi + 3) };
};
