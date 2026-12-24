/** The chart's geometry, and the glide from one picture to the next. */
import { useEffect, useRef, useState } from 'react';

const SAMPLES = 96;

/** Runs of points with no long break between them. */
export const runsOf = (points, gap) => {
  const runs = [];
  points.forEach((p, i) => {
    if (!i || p.t - points[i - 1].t > gap) runs.push([]);
    runs[runs.length - 1].push(p);
  });
  return runs;
};

/** A line's value at evenly spaced moments, null in breaks. Only used while gliding. */
const sample = (points, from, to, gap) => {
  let j = 0;
  return Array.from({ length: SAMPLES }, (_, i) => {
    const t = from + ((to - from) * i) / (SAMPLES - 1);
    while (j < points.length - 1 && points[j + 1].t <= t) j += 1;
    const a = points[j];
    const b = points[j + 1];
    if (!a) return null;
    if (b && t >= a.t && b.t - a.t <= gap) return a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
    return Math.abs(t - a.t) <= gap / 2 ? a.v : null;
  });
};

const still = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * When `sig` changes (another range or set of lines), returns the in-between
 * picture until the new one is reached: { lo, hi, samples } while moving, else null.
 */
export const useGlide = (sig, { lines, from, to, lo, hi }) => {
  const shown = useRef(null); // what is on screen
  const start = useRef(null);
  const seen = useRef(sig);
  const [step, setStep] = useState({ sig, t: 1 });
  if (seen.current !== sig) {
    seen.current = sig;
    start.current = shown.current;
  }
  const t = step.sig === sig ? step.t : (start.current && !still() ? 0 : 1);

  useEffect(() => {
    if (!start.current || still()) { setStep({ sig, t: 1 }); return undefined; }
    let frame;
    const began = performance.now();
    const tick = (now) => {
      const next = Math.min(1, Math.max(0, (now - began) / 520));
      setStep({ sig, t: next });
      if (next < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [sig]);

  const target = () => Object.fromEntries(lines.map((l) => [l.key, sample(l.points, from, to, l.gap)]));
  if (t >= 1 || !start.current) {
    shown.current = lines.length ? { lo, hi, lines, from, to } : null;
    return null;
  }
  const e = 1 - (1 - t) ** 3;
  const mix = (a, b) => a + (b - a) * e;
  const old = start.current;
  const oldSamples = old.samples
    || Object.fromEntries(old.lines.map((l) => [l.key, sample(l.points, old.from, old.to, l.gap)]));
  const samples = target();
  Object.entries(samples).forEach(([key, values]) => {
    const before = oldSamples[key];
    if (before) samples[key] = values.map((v, i) => (v == null || before[i] == null ? v : mix(before[i], v)));
  });
  const frame = { lo: mix(old.lo, lo), hi: mix(old.hi, hi), samples };
  // Remember the frame, so a change in mid-glide carries on from here.
  shown.current = frame;
  return frame;
};
