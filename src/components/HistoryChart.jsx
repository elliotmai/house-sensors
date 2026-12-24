import React, { useState } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { timeInComfort } from '../config/comfort';
import { roomSeries } from '../config/house';
import { PALETTE } from './houseCanvas';
import { MOTION, TYPE } from '../config/theme.js';

/**
 * A sensor's or room's recorded readings: 24 hours, or 7 days when there is
 * anything older than a day. Point at the line, drag along it, or use the arrow
 * keys to read one moment.
 */

const DAY = 86400;
const W = 300;
const H = 120;
const PAD = 8;

const fmt = (unix) => new Date(unix * 1000).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });

const HistoryChart = ({ historical, members, min, max, nowSec, name, ready }) => {
  const [days, setDays] = useState(1);
  const [at, setAt] = useState(null); // index of the reading being looked at

  const week = roomSeries(historical, members, nowSec - 7 * DAY, nowSec);
  if (!week.length) {
    return (
      <Typography sx={{ fontSize: 14, color: PALETTE.mute }}>{ready ? 'No history recorded in the last 7 days.' : 'Loading history…'}</Typography>
    );
  }
  const hasOlder = week[0].t < nowSec - DAY;
  const span = hasOlder ? days : 1;
  const since = nowSec - span * DAY;
  const series = week.filter((p) => p.t >= since);
  const label = span === 1 ? 'Last 24 hours' : 'Last 7 days';

  const vs = series.map((p) => p.v);
  const lo = Math.min(...vs, min) - 2;
  const hi = Math.max(...vs, max) + 2;
  const x = (t) => ((t - since) / (span * DAY)) * W;
  const y = (v) => H - PAD - ((v - lo) / (hi - lo)) * (H - PAD * 2);
  const d = series.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const inRange = vs.length ? Math.round(timeInComfort(vs, { min, max }) * 100) : null;
  const point = at == null ? null : series[Math.min(at, series.length - 1)];

  const look = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const t = since + ((e.clientX - box.left) / box.width) * span * DAY;
    let best = 0;
    series.forEach((p, i) => { if (Math.abs(p.t - t) < Math.abs(series[best].t - t)) best = i; });
    setAt(best);
  };

  const figures = vs.length ? [
    ['Low', `${Math.min(...vs).toFixed(1)}°`],
    ['Average', `${(vs.reduce((a, b) => a + b, 0) / vs.length).toFixed(1)}°`],
    ['High', `${Math.max(...vs).toFixed(1)}°`],
    ['In range', `${inRange}%`],
  ] : [];

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap', mb: 1 }}>
        <Typography component="h3" sx={{ fontSize: 14, fontWeight: 600 }}>{label}</Typography>
        {hasOlder && (
          <Box role="group" aria-label="History length" sx={{ display: 'inline-flex', p: '3px', borderRadius: '999px', bgcolor: PALETTE.night }}>
            {[[1, '24 hours'], [7, '7 days']].map(([n, text]) => (
              <ButtonBase key={n} aria-pressed={span === n} onClick={() => { setDays(n); setAt(null); }}
                sx={{ minHeight: 44, px: 2, borderRadius: '999px', fontSize: 14, fontWeight: 600,
                  bgcolor: span === n ? PALETTE.plaster : 'transparent', color: span === n ? PALETTE.night : PALETTE.plaster,
                  transition: `background-color ${MOTION.base} ${MOTION.ease}, color ${MOTION.base} ${MOTION.ease}`,
                  '&.Mui-focusVisible': { outline: `2px solid ${PALETTE.frost}`, outlineOffset: 2 } }}>
                {text}
              </ButtonBase>
            ))}
          </Box>
        )}
      </Box>

      {!series.length ? (
        <Typography sx={{ fontSize: 14, color: PALETTE.mute, py: 2 }}>No readings in the last 24 hours.</Typography>
      ) : (
        <>
          <Typography aria-live="polite" sx={{ fontSize: 14, minHeight: 22, color: point ? PALETTE.plaster : PALETTE.mute, fontVariantNumeric: 'tabular-nums' }}>
            {point ? `${fmt(point.t)} · ${point.v.toFixed(1)} °F` : 'Point or drag along the line to read a moment.'}
          </Typography>
          <Box onPointerMove={look} onPointerDown={look} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null); }}
            sx={{ position: 'relative', height: H, touchAction: 'pan-y', cursor: 'crosshair', borderRadius: '8px', '&:focus-within': { outline: `2px solid ${PALETTE.plaster}`, outlineOffset: 2 } }}>
            <svg key={span} viewBox={`0 0 ${W} ${H}`} role="img" preserveAspectRatio="none"
              aria-label={`${name}, ${label.toLowerCase()}: ${Math.min(...vs).toFixed(0)} to ${Math.max(...vs).toFixed(0)} °F. ${inRange}% of readings in range.`}
              style={{ width: '100%', height: H, display: 'block', animation: `hs-draw 700ms ${MOTION.ease} backwards` }}>
              <rect x="0" y={y(max)} width={W} height={Math.max(0, y(min) - y(max))} fill={PALETTE.frost} opacity="0.18" />
              <line x1="0" x2={W} y1={y(max)} y2={y(max)} stroke={PALETTE.frost} strokeOpacity="0.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
              <line x1="0" x2={W} y1={y(min)} y2={y(min)} stroke={PALETTE.frost} strokeOpacity="0.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
              <path d={d} fill="none" stroke={PALETTE.plaster} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {point && (
              <Box aria-hidden="true" sx={{ position: 'absolute', top: 0, bottom: 0, left: `${(x(point.t) / W) * 100}%`, width: '1px', bgcolor: PALETTE.mute, pointerEvents: 'none' }}>
                <Box sx={{ position: 'absolute', top: y(point.v) - 6, left: -6, width: 12, height: 12, boxSizing: 'border-box', borderRadius: '50%', bgcolor: PALETTE.ember, border: `2px solid ${PALETTE.plaster}` }} />
              </Box>
            )}
            {/* For keyboards and screen readers: arrow keys step through the readings. */}
            <input type="range" aria-label="Step through readings" min={0} max={series.length - 1}
              value={at == null ? series.length - 1 : Math.min(at, series.length - 1)}
              aria-valuetext={point ? `${fmt(point.t)}, ${point.v.toFixed(1)} °F` : 'Latest reading'}
              onChange={(e) => setAt(Number(e.target.value))}
              onFocus={() => setAt((i) => i ?? series.length - 1)}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, pointerEvents: 'none' }} />
          </Box>
          <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 1, m: 0, mt: 1.5 }}>
            {figures.map(([term, figure]) => (
              <Box key={term} sx={{ bgcolor: PALETTE.night, borderRadius: '10px', px: 1, py: 1 }}>
                <Box component="dt" sx={{ fontSize: 12, color: PALETTE.mute }}>{term}</Box>
                <Box component="dd" sx={{ ...TYPE.number, m: 0, mt: 0.5, fontSize: 18 }}>{figure}</Box>
              </Box>
            ))}
          </Box>
          <Typography sx={{ fontSize: 12.5, color: PALETTE.mute, mt: 1, lineHeight: 1.5 }}>
            The shaded band is the comfort range.
          </Typography>
        </>
      )}
    </Box>
  );
};

export default HistoryChart;
