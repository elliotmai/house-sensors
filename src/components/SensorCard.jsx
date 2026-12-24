import React, { useMemo } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import AcUnit from '@mui/icons-material/AcUnit';
import Whatshot from '@mui/icons-material/Whatshot';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import SensorsOff from '@mui/icons-material/SensorsOff';
import DragIndicator from '@mui/icons-material/DragIndicator';
import TrendingUp from '@mui/icons-material/TrendingUp';
import TrendingDown from '@mui/icons-material/TrendingDown';
import TrendingFlat from '@mui/icons-material/TrendingFlat';
import DayLine from './DayLine';
import { Glide } from './motion.jsx';
import { stateMotion } from './motion.js';
import { comfortState, COMFORT_WORD } from '../config/comfort';
import { roomSeries, splitPlace, toneOf, trendOf } from '../config/house';
import { C, HATCH, MOTION, RADIUS, SHADOW, TYPE, tileFor } from '../config/theme.js';

/**
 * One sensor at a glance. The top half is filled by how far the reading is
 * from its comfort range; the lower half shows where it sits on the scale and
 * its last 24 hours. Everything drawn here is a real reading; when there is
 * none, the card says so.
 */

const DAY = 86400;

const ICON = { low: AcUnit, high: Whatshot, ok: CheckCircleOutline, unknown: SensorsOff };
const MARK = { low: C.cool, high: C.warn, ok: C.accent, unknown: C.mute };

const TREND = {
  rising: { Icon: TrendingUp, word: 'Rising' },
  falling: { Icon: TrendingDown, word: 'Falling' },
  steady: { Icon: TrendingFlat, word: 'Steady' },
};

const fmtSeen = (unix) => new Date(unix * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Where the reading sits against its comfort range, on one 45–90 °F scale for every card. */
const Gauge = ({ value, range, color }) => {
  const pct = (v) => Math.max(0, Math.min(100, ((v - 45) / 45) * 100));
  const mid = pct((range.min + range.max) / 2);
  return (
    <Box component="span" sx={{ display: 'block', position: 'relative', height: 36 }}>
      <Box component="span" sx={{ position: 'absolute', top: 4, left: 0, right: 0, height: 8, borderRadius: RADIUS.pill, bgcolor: 'rgba(28, 48, 40, 0.1)' }} />
      <Box component="span" sx={{ position: 'absolute', top: 4, height: 8, left: `${pct(range.min)}%`, width: `${pct(range.max) - pct(range.min)}%`, bgcolor: '#7FB39E', borderRadius: '3px' }} />
      {value != null && (
        <Box component="span" sx={{ position: 'absolute', top: 0, left: `clamp(0px, calc(${pct(value)}% - 8px), calc(100% - 16px))`, width: 16, height: 16, boxSizing: 'border-box', borderRadius: '50%', bgcolor: color, border: `3px solid ${C.surface}`, boxShadow: '0 1px 3px rgba(20, 40, 32, 0.45)', transition: `left ${MOTION.slow} ${MOTION.ease}, background-color ${MOTION.slow} ${MOTION.ease}` }} />
      )}
      <Box component="span" sx={{ position: 'absolute', top: 18, left: `${mid}%`, transform: `translateX(-${mid}%)`, fontSize: 12, lineHeight: '18px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: C.mute }}>
        {`${range.min}–${range.max}°`}
      </Box>
    </Box>
  );
};

const SensorCard = ({ sensorKey, value, config, range, historical, historyReady, nowSec, onOpen, isDragging, dragProps, gripProps, live }) => {
  const reading = typeof value === 'number' && Number.isFinite(value) ? value : null;
  const state = comfortState(reading, range);
  const Icon = ICON[state];
  const tile = tileFor(state, toneOf(reading, range).strength);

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
    low: `${(range.min - reading).toFixed(1)}° below range`,
    high: `${(reading - range.max).toFixed(1)}° above range`,
    ok: 'Inside its range',
    unknown: config.lastSeen ? `Last read ${fmtSeen(config.lastSeen)}` : 'Not heard from yet',
  }[state];

  return (
    <Box
      draggable
      {...dragProps}
      sx={{
        position: 'relative',
        height: '100%',
        borderRadius: RADIUS.panel,
        bgcolor: C.surface,
        boxShadow: isDragging ? SHADOW.lift : SHADOW.rest,
        opacity: isDragging ? 0.6 : 1,
        transition: `box-shadow ${MOTION.base} ${MOTION.ease}, opacity ${MOTION.fast} ${MOTION.ease}, transform ${MOTION.base} ${MOTION.ease}`,
        userSelect: 'none',
        WebkitUserSelect: 'none',
        '& [data-reading]': { transformOrigin: '0 100%', transition: `transform ${MOTION.base} ${MOTION.ease}` },
        '@media (hover: hover)': { '&:hover': { boxShadow: `0 0 0 2px ${MARK[state]}, ${SHADOW.lift}`, transform: 'translateY(-4px)' }, '&:hover [data-reading]': { transform: 'scale(1.06)' } },
        '&:has(.Mui-focusVisible)': { boxShadow: SHADOW.lift, transform: 'translateY(-4px)' },
        '&:has(.Mui-focusVisible) [data-reading]': { transform: 'scale(1.06)' },
        '&:active': { transform: 'scale(0.97)' },
      }}
    >
      <ButtonBase
        component="div"
        onClick={onOpen}
        // The name stays the same as readings move; the reading is read out as its description.
        aria-label={`${config.displayName}. Open details`}
        aria-describedby={`reading-${sensorKey}`}
        sx={{
          width: '100%', height: '100%', borderRadius: RADIUS.panel, overflow: 'hidden',
          display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', textAlign: 'left',
          '&.Mui-focusVisible': { outline: `3px solid ${C.accent}`, outlineOffset: 3 },
        }}
      >
        <Box component="span" sx={{
          flex: 1, display: 'flex', flexDirection: 'column', p: { xs: '14px', sm: '20px' }, color: tile.text, bgcolor: tile.fill,
          // The shade is laid over the fill, so the fill itself can change colour smoothly.
          backgroundImage: state === 'unknown' ? HATCH : state === 'ok' ? 'none' : 'linear-gradient(165deg, transparent, rgba(0, 0, 0, 0.2))',
          transition: `background-color ${MOTION.slow} ${MOTION.ease}, color ${MOTION.slow} ${MOTION.ease}`,
        }}>
          <Box component="span" sx={{ display: 'block', pr: '28px', minHeight: { xs: 56, sm: 44 } }}>
            <Typography component="span" sx={{ display: 'block', fontSize: { xs: 15, sm: 17 }, fontWeight: 600, lineHeight: 1.25, overflowWrap: 'anywhere' }}>
              {config.displayName}
            </Typography>
            {place && (
              <Typography component="span" sx={{ display: 'block', mt: '2px', fontSize: 13, lineHeight: 1.4, color: tile.soft, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {place}
              </Typography>
            )}
          </Box>

          <Typography component="span" data-reading sx={{ ...TYPE.number, display: 'block', mt: { xs: 1.5, sm: 2.5 }, fontSize: { xs: 42, sm: 64 }, whiteSpace: 'nowrap' }}>
            <Glide value={reading} />
            <Box component="span" sx={{ fontSize: { xs: 16, sm: 22 }, fontWeight: 500, letterSpacing: 0, color: tile.soft, ml: '3px' }}>°F</Box>
          </Typography>

          <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, mt: 1.25 }}>
            <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: { xs: 14, sm: 15 }, fontWeight: 700, lineHeight: 1.4 }}>
              <Icon aria-hidden="true" sx={{ fontSize: 18, ...(live ? stateMotion(state) : {}) }} />
              {COMFORT_WORD[state]}
            </Box>
            <Box component="span" sx={{ fontSize: 13, lineHeight: 1.5, color: tile.soft }}>{detail}</Box>
          </Box>
        </Box>

        <Box component="span" sx={{ display: 'block', p: { xs: '14px', sm: '18px 20px' } }}>
          <Gauge value={reading} range={range} color={MARK[state]} />
          <Box component="span" sx={{ display: 'block', mt: 1.25 }}>
            <DayLine series={series} since={nowSec - DAY} until={nowSec} color={config.color || C.accent} ready={historyReady} />
          </Box>
          <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 1, mt: 1, minHeight: 20, fontSize: 12.5, lineHeight: 1.6, color: C.mute }}>
            <span>{span}</span>
            {trend && (
              <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600, color: C.inkSoft }}>
                <trend.Icon aria-hidden="true" sx={{ fontSize: 16 }} />
                {trend.word}
              </Box>
            )}
          </Box>
        </Box>
      </ButtonBase>
      <span id={`reading-${sensorKey}`} hidden>{`${reading != null ? `${reading.toFixed(1)} °F` : 'no reading'}, ${COMFORT_WORD[state]}`}</span>

      {/* The grip is the only part that takes over touch, so a finger anywhere else on the card scrolls. */}
      <Box
        aria-hidden="true"
        {...gripProps}
        sx={{ position: 'absolute', top: 2, right: 2, width: 44, height: 44, display: 'grid', placeItems: 'center', color: tile.soft, cursor: 'grab', touchAction: 'none', '&:active': { cursor: 'grabbing' } }}
      >
        <DragIndicator sx={{ fontSize: 20 }} />
      </Box>
    </Box>
  );
};

export default SensorCard;
