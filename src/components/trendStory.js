/** What the readings in view say, in words. Pure; only recorded readings. */
import { comfortState } from '../config/comfort.js';

/** Figures for one line of [{ t, v }] against its comfort range (null outdoors). */
export const figuresOf = (points, range) => {
  if (!points.length) return null;
  let low = points[0];
  let high = points[0];
  let sum = 0;
  const count = { low: 0, ok: 0, high: 0 };
  points.forEach((p) => {
    if (p.v < low.v) low = p;
    if (p.v > high.v) high = p;
    sum += p.v;
    if (range) count[comfortState(p.v, range)] += 1;
  });
  const n = points.length;
  return {
    low, high, avg: sum / n, last: points[n - 1],
    share: range ? { low: count.low / n, ok: count.ok / n, high: count.high / n } : null,
  };
};

/** Whole percent that never rounds "nearly" up to all or down to none. */
export const percent = (share) => {
  const p = Math.round(share * 100);
  if (p === 100 && share < 1) return 99;
  if (p === 0 && share > 0) return 1;
  return p;
};

const deg = (v) => `${Math.round(v)}°`;

/** { headline, detail } for [{ name, outdoor, figures }]. `when` reads like "in the last 24 hours". */
export const storyOf = (items, when, fmt) => {
  if (!items.length) return { headline: 'Choose a reading to chart', detail: 'Turn on a sensor or the outdoor temperature below.' };
  const read = items.filter((i) => i.figures);
  if (!read.length) return { headline: `No readings ${when}`, detail: 'Nothing was recorded for what you have turned on.' };
  const inside = read.filter((i) => !i.outdoor);
  const outside = read.find((i) => i.outdoor);

  if (!inside.length) {
    const f = outside.figures;
    const swing = Math.round(f.high.v) - Math.round(f.low.v);
    return {
      headline: swing ? `Outside swung ${swing}°, from ${deg(f.low.v)} to ${deg(f.high.v)}` : `Outside held at about ${deg(f.avg)}`,
      detail: `Warmest ${fmt(f.high.t)} · coldest ${fmt(f.low.t)} · latest here ${f.last.v.toFixed(1)}°`,
    };
  }

  const outsideNote = outside ? ` Outside averaged ${deg(outside.figures.avg)}.` : '';

  if (inside.length === 1) {
    const { name, figures: f } = inside[0];
    const { ok, low, high } = f.share;
    let headline;
    if (ok === 1) headline = `${name} stayed comfortable ${when}`;
    else if (low === 1) headline = `${name} was too cold the whole time ${when}`;
    else if (high === 1) headline = `${name} was too warm the whole time ${when}`;
    else if (low >= 0.5) headline = `${name} was mostly too cold ${when}`;
    else if (high >= 0.5) headline = `${name} was mostly too warm ${when}`;
    else headline = `${name} was comfortable ${percent(ok)}% of the time ${when}`;
    return { headline, detail: `In range for ${percent(ok)}% of readings, from ${f.low.v.toFixed(1)}° to ${f.high.v.toFixed(1)}°.${outsideNote}` };
  }

  const total = inside.length;
  const cold = inside.filter((i) => i.figures.share.low >= 0.5).length;
  const warm = inside.filter((i) => i.figures.share.high >= 0.5).length;
  const comfy = inside.filter((i) => i.figures.share.ok > 0.5).length;
  const some = (n) => (n === total ? `All ${total} sensors were` : `${n} of ${total} sensors ${n === 1 ? 'was' : 'were'}`);
  let headline;
  if (cold && warm) headline = `${cold} of ${total} sensors ran mostly cold and ${warm} mostly warm ${when}`;
  else if (cold) headline = `${some(cold)} mostly too cold ${when}`;
  else if (warm) headline = `${some(warm)} mostly too warm ${when}`;
  else if (comfy === total) headline = `Every sensor was mostly comfortable ${when}`;
  else headline = `${comfy} of ${total} sensors ${comfy === 1 ? 'was' : 'were'} mostly comfortable ${when}`;

  const sorted = [...inside].sort((a, b) => a.figures.avg - b.figures.avg);
  const coolest = sorted[0];
  const warmest = sorted[sorted.length - 1];
  return {
    headline,
    detail: `${coolest.name} ran coolest, averaging ${deg(coolest.figures.avg)}. ${warmest.name} ran warmest at ${deg(warmest.figures.avg)}.${outsideNote}`,
  };
};
