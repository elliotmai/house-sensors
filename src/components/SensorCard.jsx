import React, { useMemo } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import AcUnit from '@mui/icons-material/AcUnit';
import Whatshot from '@mui/icons-material/Whatshot';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import SensorsOff from '@mui/icons-material/SensorsOff';
import DragIndicator from '@mui/icons-material/DragIndicator';
import TrendingUp from '@mui/icons-material/TrendingUp';
import TrendingDown from '@mui/icons-material/TrendingDown';
import TrendingFlat from '@mui/icons-material/TrendingFlat';
import { comfortState, COMFORT_WORD } from '../config/comfort';
import { roomSeries, splitPlace, trendOf } from '../config/house';
import { C, MOTION, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/**
 * One sensor at a glance: its reading, how that sits against its comfort range,
 * and its last 24 hours. Everything drawn here is a real reading; when there is
 * none, the card says so.
 */

const DAY = 86400;
const GAP = 1800; // a break longer than half an hour is a break in the line

const LOOK = {
  low: { Icon: AcUnit, color: C.cool, tint: C.coolTint },
  high: { Icon: Whatshot, color: C.warn, tint: C.warmTint },
  ok: { Icon: CheckCircleOutline, color: C.accent, tint: C.surface },
  unknown: { Icon: SensorsOff, color: C.mute, tint: C.surface },
};

const TREND = {
  rising: { Icon: TrendingUp, word: 'Rising' },
  falling: { Icon: TrendingDown, word: 'Falling' },
  steady: { Icon: TrendingFlat, word: 'Steady' },
};

const fmtSeen = (unix) => new Date(unix * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Where the reading sits against its comfort range, on one 45–90 °F scale for every card. */
const Gauge = ({ value, range, color }) => {
  const pct = (v) => Math.max(0, Math.min(100, ((v - 45) / 45) * 100));
  return (
    <Box component="span" sx={{ display: 'block', position: 'relative', height: 8, borderRadius: RADIUS.pill, bgcolor: 'rgba(28, 48, 40, 0.1)' }}>
      <Box component="span" sx={{ position: 'absolute', top: 0, bottom: 0, left: `${pct(range.min)}%`, width: `${pct(range.max) - pct(range.min)}%`, bgcolor: C.accent, opacity: 0.45, borderRadius: RADIUS.pill }} />
      {value != null && (
        <Box component="span" sx={{ position: 'absolute', top: -4, left: `clamp(0px, calc(${pct(value)}% - 8px), calc(100% - 16px))`, width: 16, height: 16, boxSizing: 'border-box', borderRadius: '50%', bgcolor: color, border: `3px solid ${C.surface}`, boxShadow: '0 1px 3px rgba(20, 40, 32, 0.4)' }} />
      )}
    </Box>
  );
};

const History = ({ series, since, until, color, ready }) => {
  if (!ready && series.length < 2) {
    return <Box component="span" sx={{ display: 'block', height: 44, borderRadius: '8px', bgcolor: 'rgba(28, 48, 40, 0.07)', animation: MOTION.pulse }} />;
  }
  if (series.length < 2) {
    return (
      <Box component="span" sx={{ display: 'flex', alignItems: 'center', height: 44, fontSize: 12, color: C.mute }}>
        No history for the last 24 hours
      </Box>
    );
  }
  const W = 200;
  const H = 44;
  const vs = series.map((p) => p.v);
  // At least 4 °F tall, so ordinary sensor wobble doesn't look like a swing.
  const mid = (Math.min(...vs) + Math.max(...vs)) / 2;
  const half = Math.max(2, (Math.max(...vs) - Math.min(...vs)) / 2);
  const x = (t) => (((t - since) / (until - since)) * W).toFixed(1);
  const y = (v) => (H / 2 - ((v - mid) / half) * (H / 2 - 3)).toFixed(1);
  const runs = [];
  series.forEach((p, i) => {
    if (!i || p.t - series[i - 1].t > GAP) runs.push([]);
    runs[runs.length - 1].push(p);
  });
  const line = (run) => run.map((p, i) => `${i ? 'L' : 'M'}${x(p.t)} ${y(p.v)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" style={{ display: 'block', width: '100%', height: H }}>
      {runs.map((run) => (
        <path key={`a${run[0].t}`} d={`${line(run)} L${x(run[run.length - 1].t)} ${H} L${x(run[0].t)} ${H} Z`} fill={color} opacity="0.13" />
      ))}
      {runs.map((run) => (
        <path key={`l${run[0].t}`} d={line(run)} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
};

const SensorCard = ({ sensorKey, value, config, range, historical, historyReady, nowSec, onOpen, isDragging, dragProps, gripProps }) => {
  const reading = typeof value === 'number' && Number.isFinite(value) ? value : null;
  const state = comfortState(reading, range);
  const { Icon, color, tint } = LOOK[state];
  const lineColor = config.color || C.accent;

  const series = useMemo(
    () => roomSeries(historical, [{ key: sensorKey }], nowSec - DAY, nowSec),
    [historical, sensorKey, nowSec],
  );
  const trend = reading == null ? null : TREND[trendOf(historical, sensorKey, nowSec)];
  const vs = series.map((p) => p.v);
  const span = vs.length > 1 ? `${Math.round(Math.min(...vs))}–${Math.round(Math.max(...vs))}° in 24 h` : null;

  const { room, spot } = splitPlace(config.location);
  const place = spot || (room && room.toLowerCase() !== config.displayName.toLowerCase() ? room : null);

  const detail = {
    low: `${(range.min - reading).toFixed(1)}° below ${range.min}–${range.max}°`,
    high: `${(reading - range.max).toFixed(1)}° above ${range.min}–${range.max}°`,
    ok: `Within ${range.min}–${range.max}°`,
    unknown: config.lastSeen ? `Last read ${fmtSeen(config.lastSeen)}` : 'Not heard from yet',
  }[state];

  return (
    <Box
      draggable
      {...dragProps}
      sx={{
        position: 'relative',
        height: '100%',
        borderRadius: RADIUS.card,
        bgcolor: C.surface,
        backgroundImage: `linear-gradient(180deg, ${tint} 0%, ${C.surface} 62%)`,
        boxShadow: isDragging ? SHADOW.lift : SHADOW.rest,
        opacity: isDragging ? 0.6 : 1,
        transition: `box-shadow ${MOTION.base} ${MOTION.ease}, opacity ${MOTION.fast} ${MOTION.ease}`,
        userSelect: 'none',
        WebkitUserSelect: 'none',
        '@media (hover: hover)': { '&:hover': { boxShadow: SHADOW.lift } },
      }}
    >
      <ButtonBase
        component="div"
        onClick={onOpen}
        aria-label={`${config.displayName}: ${reading != null ? `${reading.toFixed(1)} °F` : 'no reading'}, ${COMFORT_WORD[state]}. Open its chart`}
        sx={{
          width: '100%', height: '100%', boxSizing: 'border-box', borderRadius: RADIUS.card,
          p: { xs: '14px', sm: '18px' }, display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', textAlign: 'left',
          '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 },
        }}
      >
        <Box component="span" sx={{ display: 'block', pr: '28px', minHeight: { xs: 56, sm: 42 } }}>
          <Typography component="span" sx={{ display: 'block', fontSize: { xs: 14, sm: 15 }, fontWeight: 600, lineHeight: 1.3, color: C.ink, overflowWrap: 'anywhere' }}>
            {config.displayName}
          </Typography>
          {place && (
            <Typography component="span" sx={{ display: 'block', fontSize: 12.5, lineHeight: 1.4, color: C.mute, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {place}
            </Typography>
          )}
        </Box>

        <Typography component="span" sx={{ ...TYPE.number, display: 'block', mt: 1, fontSize: { xs: 38, sm: 50 }, color: reading == null ? C.mute : C.ink, whiteSpace: 'nowrap' }}>
          {reading == null ? '--' : reading.toFixed(1)}
          <Box component="span" sx={{ fontSize: { xs: 16, sm: 20 }, fontWeight: 500, letterSpacing: 0, color: C.mute, ml: '3px' }}>°F</Box>
        </Typography>

        <Box component="span" sx={{ display: 'block', mt: 1.25, mb: 1.5, flex: 1 }}>
          <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: '5px', color, fontSize: 14, fontWeight: 700, lineHeight: 1.4 }}>
            <Icon aria-hidden="true" sx={{ fontSize: 17 }} />
            {COMFORT_WORD[state]}
          </Box>
          <Box component="span" sx={{ display: 'block', fontSize: 12.5, lineHeight: 1.4, color: C.inkSoft }}>{detail}</Box>
        </Box>

        <Gauge value={reading} range={range} color={color} />

        <Box component="span" sx={{ display: 'block', mt: 2 }}>
          <History series={series} since={nowSec - DAY} until={nowSec} color={lineColor} ready={historyReady} />
        </Box>
        <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 1, mt: 0.75, minHeight: 18, fontSize: 12, lineHeight: 1.5, color: C.mute }}>
          <span>{span}</span>
          {trend && (
            <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600, color: C.inkSoft }}>
              <trend.Icon aria-hidden="true" sx={{ fontSize: 16 }} />
              {trend.word}
            </Box>
          )}
        </Box>
      </ButtonBase>

      {/* The grip is the only part that takes over touch, so a finger anywhere else on the card scrolls. */}
      <Box
        aria-hidden="true"
        {...gripProps}
        sx={{ position: 'absolute', top: 0, right: 0, width: 44, height: 44, display: 'grid', placeItems: 'center', color: C.mute, cursor: 'grab', touchAction: 'none', '&:active': { cursor: 'grabbing' } }}
      >
        <DragIndicator sx={{ fontSize: 20 }} />
      </Box>
    </Box>
  );
};

export default SensorCard;
