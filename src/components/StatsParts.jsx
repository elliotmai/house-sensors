import React, { useEffect, useId, useRef, useState } from 'react';
import { Box, ButtonBase } from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { useStill } from './StatsPieces.jsx';
import { enter } from './motion.js';
import { C, MOTION, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/** What Stats adds to the shared pieces: counting numbers, growing bars and rows that open. */

/** A number that counts to its value when it arrives, and travels when it changes. */
export const Count = ({ value, digits = 0, suffix = '' }) => {
  const still = useStill();
  const [shown, setShown] = useState(0);
  const current = useRef(0);
  useEffect(() => {
    if (still) return undefined;
    const from = current.current;
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / 800));
      current.current = t < 1 ? from + (value - from) * (1 - (1 - t) ** 3) : value;
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, still]);
  return `${(still ? value : shown).toFixed(digits)}${suffix}`;
};

/** Tells its children when they have come on screen, so bars grow where they can be seen. */
export const Seen = ({ children }) => {
  const ref = useRef(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setSeen(true);
    });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return <div ref={ref}>{children(seen)}</div>;
};

export const FOCUS = { '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 } };

/** A row that answers the pointer, and opens to say more when tapped. */
export const Row = ({ name, spoken, dot, value, children, detail }) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <Box sx={{ borderTop: `1px solid ${C.line}`, '&:first-of-type': { borderTop: 0 } }}>
      <ButtonBase onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={id} aria-label={spoken}
        sx={{
          display: 'block', width: '100%', textAlign: 'left', py: 1.25, px: 1, minHeight: 44, borderRadius: RADIUS.control, ...FOCUS,
          transition: `background-color ${MOTION.fast} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}`,
          '@media (hover: hover)': { '&:hover': { bgcolor: C.page }, '&:hover [data-bar]': { transform: 'scaleY(1.35)' } },
          '&:active': { transform: 'scale(0.99)' },
        }}>
        <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75 }}>
          {dot && <Box component="span" sx={{ width: 10, height: 10, flex: 'none', borderRadius: '50%', bgcolor: dot }} />}
          <Box component="span" sx={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: C.ink, overflowWrap: 'anywhere' }}>{name}</Box>
          <Box component="span" sx={{ ...TYPE.number, flex: 'none', fontSize: 20, color: C.ink }}>{value}</Box>
          <ExpandMore aria-hidden="true" sx={{ fontSize: 20, color: C.mute, transform: open ? 'rotate(180deg)' : 'none', transition: `transform ${MOTION.base} ${MOTION.ease}` }} />
        </Box>
        {children}
      </ButtonBase>
      <Box id={id} hidden={!open}>
        {open && <Box sx={{ px: 1, pb: 1.5, fontSize: 14, lineHeight: 1.6, color: C.inkSoft, ...enter(0) }}>{detail}</Box>}
      </Box>
    </Box>
  );
};

/** One track with things placed along it, as percentages of its width. */
export const Track = ({ children }) => (
  <Box component="span" data-bar sx={{ display: 'block', position: 'relative', height: 10, borderRadius: RADIUS.pill, bgcolor: 'rgba(28, 48, 40, 0.09)', transition: `transform ${MOTION.fast} ${MOTION.ease}` }}>
    {children}
  </Box>
);

const grow = `left 700ms ${MOTION.ease}, width 700ms ${MOTION.ease}`;

export const Span = ({ from = 0, to, color, seen }) => (
  <Box component="span" sx={{ position: 'absolute', top: 0, bottom: 0, left: `${seen ? from : 0}%`, width: seen ? `${Math.max(0, to - from)}%` : 0, bgcolor: color, borderRadius: RADIUS.pill, transition: grow }} />
);

/** A thin upright line, for the outdoor reading. */
export const Tick = ({ at }) => (
  <Box component="span" sx={{ position: 'absolute', top: -4, bottom: -4, left: `calc(${at}% - 1px)`, width: 2, bgcolor: C.ink }} />
);

export const Dot = ({ at, color, seen }) => (
  <Box component="span" sx={{ position: 'absolute', top: '50%', left: `${seen ? at : 0}%`, width: 14, height: 14, m: '-7px', boxSizing: 'border-box', borderRadius: '50%', bgcolor: color, border: `3px solid ${C.surface}`, boxShadow: SHADOW.rest, transition: grow }} />
);

export const Key = ({ items }) => (
  <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, mb: 1, px: 1, fontSize: 13, color: C.mute }}>
    {items.map(({ color, text, line }) => (
      <Box component="span" key={text} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
        <Box component="span" aria-hidden="true" sx={{ width: line ? 2 : 12, height: 12, borderRadius: line ? 0 : '4px', bgcolor: color }} />
        {text}
      </Box>
    ))}
  </Box>
);

/** A scale from the lowest to the highest of some temperatures, with a little room at each end. */
export const scaleOf = (values) => {
  const vs = values.filter((v) => Number.isFinite(v));
  const lo = vs.length ? Math.floor(Math.min(...vs)) - 2 : 0;
  const hi = vs.length ? Math.ceil(Math.max(...vs)) + 2 : 100;
  return (v) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
};
