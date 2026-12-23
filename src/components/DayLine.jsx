import React, { useId } from 'react';
import { Box } from '@mui/material';
import { C, MOTION, RADIUS } from '../config/theme.js';

const GAP = 1800; // a break longer than half an hour is a break in the line
const W = 200;

/**
 * The last 24 hours as a line that ends in a dot at the newest reading. Real
 * readings only: a break in them is a break in the line. `series` is [{ t, v }].
 */
const DayLine = ({ series, since, until, color, ready, height = 48, dark = false }) => {
  const id = `day${useId().replace(/\W/g, '')}`;
  if (!ready && series.length < 2) {
    return <Box component="span" sx={{ display: 'block', height, borderRadius: RADIUS.control, bgcolor: dark ? 'rgba(239, 232, 218, 0.1)' : 'rgba(28, 48, 40, 0.07)', animation: MOTION.pulse }} />;
  }
  if (series.length < 2) {
    return (
      <Box component="span" sx={{ display: 'flex', alignItems: 'center', height, fontSize: 12, lineHeight: 1.4, color: dark ? 'inherit' : C.mute }}>
        No history for the last 24 hours
      </Box>
    );
  }
  const vs = series.map((p) => p.v);
  // At least 4 °F tall, so ordinary sensor wobble doesn't look like a swing.
  const mid = (Math.min(...vs) + Math.max(...vs)) / 2;
  const half = Math.max(2, (Math.max(...vs) - Math.min(...vs)) / 2);
  const x = (t) => (((t - since) / (until - since)) * W).toFixed(1);
  const y = (v) => (height / 2 - ((v - mid) / half) * (height / 2 - 5)).toFixed(1);
  const runs = [];
  series.forEach((p, i) => {
    if (!i || p.t - series[i - 1].t > GAP) runs.push([]);
    runs[runs.length - 1].push(p);
  });
  const line = (run) => run.map((p, i) => `${i ? 'L' : 'M'}${x(p.t)} ${y(p.v)}`).join(' ');
  const last = series[series.length - 1];
  return (
    <Box component="span" aria-hidden="true" sx={{ display: 'block', position: 'relative', height, mr: '5px' }}>
      {/* Draws itself once, when the history first appears. */}
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" style={{ display: 'block', width: '100%', height, animation: `hs-draw 700ms ${MOTION.ease}` }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.28" />
            <stop offset="1" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {runs.map((run) => (
          <path key={`a${run[0].t}`} d={`${line(run)} L${x(run[run.length - 1].t)} ${height} L${x(run[0].t)} ${height} Z`} fill={`url(#${id})`} />
        ))}
        {runs.map((run) => (
          <path key={`l${run[0].t}`} d={line(run)} fill="none" stroke={color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <Box component="span" sx={{ position: 'absolute', left: `${(x(last.t) / W) * 100}%`, top: `${y(last.v)}px`, width: 9, height: 9, m: '-4.5px', borderRadius: '50%', bgcolor: color, transition: `left ${MOTION.slow} ${MOTION.ease}, top ${MOTION.slow} ${MOTION.ease}` }} />
    </Box>
  );
};

export default DayLine;
