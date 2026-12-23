import React, { useEffect, useRef, useState } from 'react';
import { NIGHT } from '../config/theme.js';

/** Home's moving pieces: a reading that glides, and the "current" dot. */

const stillPreferred = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * A reading that travels from its old value to its new one. The first value, and
 * one arriving after "no reading", show at once: nothing counts up from zero.
 */
export const Glide = ({ value, digits = 1 }) => {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (from === value) return undefined;
    if (!Number.isFinite(from) || !Number.isFinite(value) || stillPreferred()) {
      current.current = value;
      setShown(value);
      return undefined;
    }
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / 600));
      current.current = t < 1 ? from + (value - from) * (1 - (1 - t) ** 3) : value;
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const n = Number.isFinite(value) && Number.isFinite(shown) ? shown : value;
  if (!Number.isFinite(n)) return '--';
  return digits ? n.toFixed(digits) : String(Math.round(n));
};

/** A dot that sends out a ring while readings are current. */
export const LiveDot = ({ color = NIGHT.frost }) => (
  <span aria-hidden="true" data-live-dot style={{ position: 'relative', display: 'inline-block', width: 8, height: 8, marginRight: 8, borderRadius: '50%', background: color }}>
    <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `1px solid ${color}`, opacity: 0, animation: 'hs-ring 2.8s ease-out infinite' }} />
  </span>
);
