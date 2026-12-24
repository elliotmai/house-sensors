import React, { useCallback, useId, useMemo, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { runsOf, useGlide } from './chartShape';
import { C, MOTION, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/**
 * The big chart on Trends: comfort bands, lines that draw themselves in and
 * glide between ranges, and a readout that follows a pointer, finger or the
 * arrow keys. `lines` are [{ key, name, color, points: [{ t, v }], gap, dashed }].
 */

const LEFT = 36;
const RIGHT = 12;
const TOP = 26;
const BOTTOM = 30;

const stepFor = (span) => [1, 2, 5, 10, 20, 50].find((s) => span / s <= 6) || 100;

const TrendChart = ({ lines, from, to, lo, hi, bands, sig, highlight, at, onAt, tickLabel, fmt, label, height }) => {
  const id = `trend${useId().replace(/\W/g, '')}`;
  const [width, setWidth] = useState(0);
  const measure = useCallback((node) => {
    if (!node) return undefined;
    setWidth(node.clientWidth);
    const watch = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  const glide = useGlide(sig, { lines, from, to, lo, hi });

  const min = glide ? glide.lo : lo;
  const max = glide ? glide.hi : hi;
  const plotW = Math.max(1, width - LEFT - RIGHT);
  const plotH = height - TOP - BOTTOM;
  const x = (t) => LEFT + ((t - from) / (to - from || 1)) * plotW;
  const y = (v) => TOP + plotH - ((v - min) / (max - min || 1)) * plotH;
  const floor = TOP + plotH;

  const times = useMemo(
    () => [...new Set(lines.flatMap((l) => l.points.map((p) => p.t)))].sort((a, b) => a - b),
    [lines],
  );
  const index = at == null || !times.length ? null
    : times.reduce((best, t, i) => (Math.abs(t - at) < Math.abs(times[best] - at) ? i : best), 0);
  const moment = index == null ? null : times[index];

  const valueAt = (line, t) => line.points.find((p) => p.t === t)?.v ?? null;

  const look = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const share = Math.max(0, Math.min(1, (e.clientX - box.left - LEFT) / plotW));
    onAt(from + share * (to - from));
  };

  // Each line as runs of [x, y], from the real readings or, mid-glide, the in-between picture.
  const shapes = lines.map((line) => {
    let runs;
    if (glide) {
      runs = [];
      let open = false;
      (glide.samples[line.key] || []).forEach((v, i, all) => {
        if (v == null) { open = false; return; }
        if (!open) runs.push([]);
        open = true;
        runs[runs.length - 1].push([LEFT + (i / (all.length - 1)) * plotW, y(v)]);
      });
    } else {
      runs = runsOf(line.points, line.gap).map((run) => run.map((p) => [x(p.t), y(p.v)]));
    }
    return { line, runs };
  });
  const path = (run) => run.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ')
    + (run.length === 1 ? 'h0.1' : '');

  const step = stepFor(max - min);
  const grid = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) grid.push(v);
  const count = width < 520 ? 4 : 7;
  const ticks = Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));

  // With a single line, its lowest and highest readings are marked on it.
  const only = lines.length === 1 && !glide && moment == null ? lines[0] : null;
  const marks = only && only.points.length > 1 ? [
    ['High', only.points.reduce((a, b) => (b.v > a.v ? b : a)), -10],
    ['Low', only.points.reduce((a, b) => (b.v < a.v ? b : a)), 19],
  ] : [];

  const cursorX = moment == null ? null : x(moment);
  const floating = moment != null && width >= 520;

  return (
    <Box ref={measure} onPointerMove={look} onPointerDown={look}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') onAt(null); }}
      sx={{ position: 'relative', height, touchAction: 'pan-y', cursor: 'crosshair', userSelect: 'none', borderRadius: RADIUS.control, '&:focus-within': { outline: `2px solid ${C.accent}`, outlineOffset: 2 } }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={label} style={{ display: 'block', overflow: 'visible' }}>
          <defs>
            {lines.map((l, i) => (
              <linearGradient key={l.key} id={`${id}-${i}`} x1="0" y1={TOP} x2="0" y2={floor} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor={l.color} stopOpacity="0.26" />
                <stop offset="1" stopColor={l.color} stopOpacity="0.01" />
              </linearGradient>
            ))}
            <clipPath id={`${id}-plot`}><rect x={LEFT - 3} y={TOP - 4} width={plotW + 6} height={plotH + 8} /></clipPath>
          </defs>

          {bands.map((b) => (
            <g key={`${b.min}-${b.max}`}>
              <rect x={LEFT} y={y(b.max)} width={plotW} height={Math.max(0, y(b.min) - y(b.max))} fill={C.ok} opacity="0.1" />
              {[b.min, b.max].map((v) => (
                <line key={v} x1={LEFT} x2={LEFT + plotW} y1={y(v)} y2={y(v)} stroke={C.ok} strokeOpacity="0.55" strokeDasharray="5 4" />
              ))}
              <text x={LEFT + plotW - 6} y={y(b.max) - 5} textAnchor="end" fontSize="12" fontWeight="600" fill={C.accent}>{b.label}</text>
            </g>
          ))}

          {grid.map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={LEFT + plotW} y1={y(v)} y2={y(v)} stroke={C.line} />
              <text x={LEFT - 7} y={y(v) + 4} textAnchor="end" fontSize="12" fill={C.mute}>{`${v}°`}</text>
            </g>
          ))}
          {ticks.map((t, i) => (
            <text key={i} x={x(t)} y={height - 8} fontSize="12" fill={C.mute}
              textAnchor={i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle'}>{tickLabel(t)}</text>
          ))}

          {shapes.map(({ line, runs }, i) => (
            <g key={line.key} clipPath={`url(#${id}-plot)`}
              style={{ opacity: highlight && highlight !== line.key ? 0.14 : 1, transition: `opacity ${MOTION.base} ${MOTION.ease}` }}>
              {/* A new line wipes in from the left; the empty rect makes that wipe cover the whole plot. */}
              <g style={{ animation: `hs-draw 900ms ${MOTION.ease} backwards` }}>
                <rect x={LEFT - 3} y={TOP - 4} width={plotW + 6} height={plotH + 8} fill="none" />
                {lines.length <= 2 && !(lines.length === 2 && line.dashed) && runs.map((run, r) => (
                  <path key={`a${r}`} d={`${path(run)} L${run[run.length - 1][0]} ${floor} L${run[0][0]} ${floor} Z`} fill={`url(#${id}-${i})`} />
                ))}
                {runs.map((run, r) => (
                  <path key={`l${r}`} d={path(run)} fill="none" stroke={line.color} strokeWidth={highlight === line.key || lines.length === 1 ? 2.75 : 2}
                    strokeDasharray={line.dashed ? '6 5' : undefined} strokeLinejoin="round" strokeLinecap="round" />
                ))}
              </g>
            </g>
          ))}

          {marks.map(([word, p, dy]) => (
            <g key={word} style={{ animation: `hs-rise ${MOTION.slow} ${MOTION.ease} 600ms backwards` }}>
              <circle cx={x(p.t)} cy={y(p.v)} r="5" fill={C.surface} stroke={only.color} strokeWidth="2.5" />
              <text x={Math.max(LEFT + 34, Math.min(LEFT + plotW - 34, x(p.t)))} y={y(p.v) + dy} textAnchor="middle" fontSize="12.5" fontWeight="700" fill={C.ink}
                stroke={C.surface} strokeWidth="4" paintOrder="stroke">{`${word} ${p.v.toFixed(1)}°`}</text>
            </g>
          ))}

          {cursorX != null && (
            <g style={{ pointerEvents: 'none' }}>
              <line x1={cursorX} x2={cursorX} y1={TOP} y2={floor} stroke={C.ink} strokeOpacity="0.45" />
              {!glide && lines.map((l) => {
                const v = valueAt(l, moment);
                return v == null ? null : <circle key={l.key} cx={cursorX} cy={y(v)} r="5.5" fill={l.color} stroke={C.surface} strokeWidth="2.5" />;
              })}
            </g>
          )}
        </svg>
      )}

      {floating && (
        <Box aria-hidden="true" sx={{
          position: 'absolute', top: TOP, left: 0, width: 216, boxSizing: 'border-box', p: 1.5, pointerEvents: 'none',
          transform: `translateX(${cursorX > width / 2 ? cursorX - 232 : cursorX + 16}px)`, transition: `transform ${MOTION.fast} ${MOTION.ease}`,
          bgcolor: 'rgba(255, 255, 255, 0.96)', borderRadius: RADIUS.card, boxShadow: SHADOW.lift,
        }}>
          <Typography sx={{ ...TYPE.title, fontSize: 13, color: C.ink, mb: 0.75 }}>{fmt(moment)}</Typography>
          {lines.map((l) => {
            const v = valueAt(l, moment);
            return (
              <Box key={l.key} sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 13, lineHeight: 1.7, color: C.inkSoft }}>
                <Box sx={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', bgcolor: l.color }} />
                <Box sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</Box>
                <Box sx={{ ...TYPE.number, fontSize: 14, color: C.ink }}>{v == null ? '--' : `${v.toFixed(1)}°`}</Box>
              </Box>
            );
          })}
        </Box>
      )}

      {times.length > 0 && (
        <input type="range" aria-label="Step through the chart" min={0} max={times.length - 1}
          value={index ?? times.length - 1}
          aria-valuetext={[fmt(times[index ?? times.length - 1]), ...lines.map((l) => {
            const v = valueAt(l, times[index ?? times.length - 1]);
            return `${l.name} ${v == null ? 'no reading' : `${v.toFixed(1)} degrees`}`;
          })].join(', ')}
          onChange={(e) => onAt(times[Number(e.target.value)])}
          onFocus={(e) => { if (at == null && e.target.matches(':focus-visible')) onAt(times[times.length - 1]); }}
          onBlur={() => onAt(null)}
          onKeyDown={(e) => { if (e.key === 'Escape') onAt(null); }}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, pointerEvents: 'none' }} />
      )}
    </Box>
  );
};

export default TrendChart;
