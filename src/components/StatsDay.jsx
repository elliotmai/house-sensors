import React, { useState } from 'react';
import { Box, ButtonBase } from '@mui/material';
import { Panel } from './StatsPieces.jsx';
import { FOCUS } from './StatsParts.jsx';
import { C, MOTION, RADIUS } from '../config/theme.js';

/** A typical day: every room's average by hour, with an hour you can move through. */

const W = 1000;
const H = 220;
const hourName = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

const DayRhythm = ({ data, keys, nameOf, colorOf }) => {
  const [hour, setHour] = useState(() => new Date().getHours());
  const [picked, setPicked] = useState(null);
  const values = data.flatMap((p) => keys.map((k) => p[k])).filter(Number.isFinite);
  if (!values.length) return null;
  const lo = Math.floor(Math.min(...values)) - 1;
  const hi = Math.ceil(Math.max(...values)) + 1;
  const x = (h) => (h / 23) * W;
  const y = (v) => H - ((v - lo) / (hi - lo)) * H;
  // A missing hour breaks the line.
  const path = (k) => data.map((p, h) => (Number.isFinite(p[k]) ? `${h && Number.isFinite(data[h - 1][k]) ? 'L' : 'M'}${x(h).toFixed(1)} ${y(p[k]).toFixed(1)}` : '')).join(' ');
  const scrub = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    setHour(Math.max(0, Math.min(23, Math.round(((e.clientX - box.left) / box.width) * 23))));
  };
  const ranked = [...keys].sort((a, b) => (data[hour][b] ?? -Infinity) - (data[hour][a] ?? -Infinity));
  return (
    <Panel i={4} title="A typical day" note="Average by hour over the past 30 days. Slide through the hours, and pick a room to follow it." sx={{ mb: 2 }}>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Box aria-hidden="true" sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: H, fontSize: 12, color: C.mute }}>
          <span>{hi}°</span><span>{Math.round((hi + lo) / 2)}°</span><span>{lo}°</span>
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box onPointerMove={scrub} onPointerDown={scrub} sx={{ position: 'relative', height: H, cursor: 'crosshair', touchAction: 'pan-y' }}>
            <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ display: 'block', width: '100%', height: H, overflow: 'visible', animation: `hs-draw 900ms ${MOTION.ease}` }}>
              {[0, H / 2, H].map((g) => <line key={g} x1="0" x2={W} y1={g} y2={g} stroke={C.line} vectorEffect="non-scaling-stroke" />)}
              {keys.map((k) => (
                <path key={k} d={path(k)} fill="none" stroke={colorOf(k)} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"
                  strokeWidth={picked === k ? 4 : 2.25} opacity={picked && picked !== k ? 0.18 : 1} style={{ transition: `opacity ${MOTION.base} ${MOTION.ease}` }} />
              ))}
            </svg>
            <Box sx={{ position: 'absolute', top: 0, bottom: 0, left: `${(hour / 23) * 100}%`, width: 2, ml: '-1px', bgcolor: C.inkSoft, opacity: 0.5, pointerEvents: 'none', transition: `left ${MOTION.fast} ${MOTION.ease}` }} />
          </Box>
          <Box component="input" type="range" min="0" max="23" step="1" value={hour} onChange={(e) => setHour(Number(e.target.value))}
            aria-label="Hour of day" aria-valuetext={hourName(hour)}
            sx={{ display: 'block', width: '100%', height: 44, m: 0, accentColor: C.accent, cursor: 'pointer' }} />
        </Box>
      </Box>
      <Box component="p" aria-live="polite" sx={{ m: 0, mb: 1, fontSize: 16, fontWeight: 700, color: C.ink }}>{`Around ${hourName(hour)}`}</Box>
      <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' } }}>
        {ranked.map((k) => (
          <ButtonBase key={k} onClick={() => setPicked(picked === k ? null : k)} aria-pressed={picked === k} aria-label={`Follow ${nameOf(k)}`}
            sx={{
              minHeight: 44, px: 1.5, py: 0.75, gap: 1, justifyContent: 'flex-start', textAlign: 'left', borderRadius: RADIUS.control, ...FOCUS,
              bgcolor: C.page, boxShadow: picked === k ? `inset 0 0 0 2px ${C.accent}` : 'none',
              transition: `box-shadow ${MOTION.fast} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}`,
              '@media (hover: hover)': { '&:hover': { bgcolor: C.accentSoft } }, '&:active': { transform: 'scale(0.97)' },
            }}>
            <Box component="span" sx={{ width: 10, height: 10, flex: 'none', borderRadius: '50%', bgcolor: colorOf(k) }} />
            <Box component="span" sx={{ flex: 1, minWidth: 0, fontSize: 13, color: C.ink, overflowWrap: 'anywhere' }}>{nameOf(k)}</Box>
            <Box component="span" sx={{ fontSize: 15, fontWeight: 700, color: C.ink }}>{Number.isFinite(data[hour][k]) ? `${data[hour][k].toFixed(1)}°` : '—'}</Box>
          </ButtonBase>
        ))}
      </Box>
    </Panel>
  );
};

export default DayRhythm;
