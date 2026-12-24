import React, { useState } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { Glide } from './motion.jsx';
import { enter } from './motion.js';
import { percent } from './trendStory';
import { hourOfDayAverages } from '../config/house';
import { comfortState, COMFORT_WORD } from '../config/comfort';
import { C, MOTION, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/** Trends' pieces: the range pill, the line toggles, the figure cards and the hour strip. */

export const CARD = { bgcolor: C.surface, borderRadius: RADIUS.panel, boxShadow: SHADOW.rest };

const RING = { '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 } };

export const Segments = ({ options, value, onChange }) => (
  <Box role="group" aria-label="Time range" sx={{
    display: 'grid', gridTemplateColumns: { xs: 'repeat(4, minmax(0, 1fr))', sm: `repeat(${options.length}, minmax(52px, auto))` },
    gap: '2px', p: '3px', bgcolor: C.page, borderRadius: { xs: '22px', sm: RADIUS.pill }, width: { xs: '100%', sm: 'auto' },
  }}>
    {options.map(([key, label]) => (
      <ButtonBase key={key} aria-pressed={value === key} onClick={() => onChange(key)}
        sx={{ minHeight: 44, px: 1.5, borderRadius: RADIUS.pill, fontSize: 14, fontWeight: 600,
          bgcolor: value === key ? C.accent : 'transparent', color: value === key ? C.surface : C.inkSoft,
          transition: `background-color ${MOTION.base} ${MOTION.ease}, color ${MOTION.base} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}`,
          '&:active': { transform: 'scale(0.95)' }, ...RING }}>
        {label}
      </ButtonBase>
    ))}
  </Box>
);

/** One line's on/off switch, which doubles as its readout. */
export const LineChip = ({ name, color, on, value, onToggle, onHighlight }) => (
  <ButtonBase aria-label={name} aria-pressed={on} onClick={onToggle}
    onPointerEnter={(e) => { if (e.pointerType === 'mouse' && on) onHighlight(true); }}
    onPointerLeave={() => onHighlight(false)}
    onFocus={(e) => { if (on && e.target.matches(':focus-visible')) onHighlight(true); }}
    onBlur={() => onHighlight(false)}
    sx={{ minHeight: 44, maxWidth: '100%', px: 1.5, gap: 1, borderRadius: RADIUS.pill, fontSize: 14, fontWeight: 600,
      border: `1px solid ${on ? color : C.line}`, bgcolor: on ? C.surface : C.page, color: on ? C.ink : C.mute,
      boxShadow: on ? SHADOW.rest : 'none',
      transition: `border-color ${MOTION.base} ${MOTION.ease}, background-color ${MOTION.base} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}`,
      '@media (hover: hover)': { '&:hover': { transform: 'translateY(-2px)' } }, '&:active': { transform: 'scale(0.96)' }, ...RING }}>
    <Box component="span" aria-hidden="true" sx={{ width: 12, height: 12, flex: 'none', boxSizing: 'border-box', borderRadius: '50%', bgcolor: on ? color : 'transparent', border: `2px solid ${on ? color : C.mute}`, transition: `background-color ${MOTION.base} ${MOTION.ease}` }} />
    <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</Box>
    {on && <Box component="span" sx={{ ...TYPE.number, fontSize: 15, minWidth: 40, textAlign: 'right' }}>{value == null ? '--' : `${value.toFixed(1)}°`}</Box>}
  </ButtonBase>
);

const PARTS = [['low', C.cool, 'too cold'], ['ok', '#7FB39E', 'in range'], ['high', C.warn, 'too warm']];

/** One line's figures over the readings in view. */
export const FigureCard = ({ index, name, color, figures, range, onHighlight }) => (
  <Box component="section" aria-label={`${name} figures`}
    onPointerEnter={(e) => { if (e.pointerType === 'mouse') onHighlight(true); }}
    onPointerLeave={() => onHighlight(false)}
    sx={{ ...CARD, p: { xs: 2, md: 2.5 }, minWidth: 0, borderTop: `4px solid ${color}`, ...enter(3 + index),
      transition: `transform ${MOTION.base} ${MOTION.ease}, box-shadow ${MOTION.base} ${MOTION.ease}`,
      '@media (hover: hover)': { '&:hover': { transform: 'translateY(-4px)', boxShadow: SHADOW.lift } } }}>
    <Typography component="h2" sx={{ ...TYPE.title, fontSize: 16, color: C.ink, overflowWrap: 'anywhere' }}>{name}</Typography>
    {!figures ? (
      <Typography sx={{ mt: 1.5, fontSize: 14, color: C.mute }}>No readings in this view.</Typography>
    ) : (
      <>
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mt: 1.5 }}>
          <Typography component="span" sx={{ ...TYPE.number, fontSize: 40, color: C.ink }}><Glide value={figures.avg} />°</Typography>
          <Typography component="span" sx={{ fontSize: 13, color: C.mute }}>average</Typography>
        </Box>
        <Box component="dl" sx={{ display: 'flex', gap: 3, m: 0, mt: 1.5 }}>
          {[['Low', figures.low.v], ['High', figures.high.v]].map(([term, v]) => (
            <Box key={term}>
              <Box component="dt" sx={{ fontSize: 12, color: C.mute }}>{term}</Box>
              <Box component="dd" sx={{ ...TYPE.number, m: 0, mt: 0.5, fontSize: 20, color: C.ink }}><Glide value={v} />°</Box>
            </Box>
          ))}
        </Box>
        {range && figures.share && (
          <Box sx={{ mt: 2 }}>
            <Box aria-hidden="true" sx={{ display: 'flex', height: 8, borderRadius: RADIUS.pill, overflow: 'hidden', bgcolor: C.page }}>
              {PARTS.map(([key, fill]) => (
                <Box key={key} sx={{ width: `${figures.share[key] * 100}%`, bgcolor: fill, transition: `width ${MOTION.slow} ${MOTION.ease}` }} />
              ))}
            </Box>
            <Typography sx={{ mt: 1, fontSize: 13, lineHeight: 1.5, color: C.inkSoft }}>
              {PARTS.filter(([key]) => figures.share[key] > 0).map(([key, , word]) => `${percent(figures.share[key])}% ${word}`).join(' · ')}
            </Typography>
            <Typography sx={{ fontSize: 12.5, color: C.mute }}>{`Comfort range ${range.min}–${range.max}°`}</Typography>
          </Box>
        )}
      </>
    )}
  </Box>
);

const HEAT = { low: C.cool, ok: '#cfe3da', high: C.warn };
const hourLabel = (h) => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);

/** One sensor's 24 hours as colored cells. Point at or tap a cell to read it. */
export const HeatStrip = ({ name, rows, sensorKey, range }) => {
  const [picked, setPicked] = useState(null);
  const hours = hourOfDayAverages(rows, sensorKey);
  const withData = hours.filter((h) => h.avg != null);
  const warmest = withData.reduce((a, b) => (b.avg > a.avg ? b : a), withData[0]);
  const coolest = withData.reduce((a, b) => (b.avg < a.avg ? b : a), withData[0]);
  const summary = withData.length
    ? `Warmest around ${hourLabel(warmest.hour)}, coolest around ${hourLabel(coolest.hour)}`
    : 'No readings by hour';
  const read = (h) => (h.avg == null ? `${hourLabel(h.hour)}: no reading`
    : `${hourLabel(h.hour)}: ${h.avg.toFixed(1)}°, ${COMFORT_WORD[comfortState(h.avg, range)].toLowerCase()}`);
  return (
    <Box sx={{ mt: 2.5 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 2, mb: 0.75 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{name}</Typography>
        <Typography sx={{ fontSize: 13, color: C.mute, fontVariantNumeric: 'tabular-nums' }}>{picked == null ? summary : read(hours[picked])}</Typography>
      </Box>
      <Box role="img" aria-label={`${name} by hour. ${summary}.`} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null); }}
        sx={{ display: 'grid', gridTemplateColumns: 'repeat(24, minmax(0, 1fr))', gap: '2px', animation: `hs-draw 900ms ${MOTION.ease} backwards` }}>
        {hours.map((h) => (
          <Box key={h.hour} onPointerEnter={() => setPicked(h.hour)} onPointerDown={() => setPicked(h.hour)}
            sx={{ height: 30, borderRadius: '4px', bgcolor: h.avg == null ? 'transparent' : HEAT[comfortState(h.avg, range)],
              border: h.avg == null ? `1px dashed ${C.faint}` : 'none',
              transform: picked === h.hour ? 'scaleY(1.25)' : 'none', transition: `transform ${MOTION.fast} ${MOTION.ease}, background-color ${MOTION.base} ${MOTION.ease}` }} />
        ))}
      </Box>
      <Box aria-hidden="true" sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', mt: 0.5, fontSize: 12, color: C.mute }}>
        {[0, 6, 12, 18].map((h) => <span key={h}>{hourLabel(h)}</span>)}
      </Box>
    </Box>
  );
};
