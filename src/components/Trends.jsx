import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Box, Button, ButtonBase, IconButton, Typography, useMediaQuery } from '@mui/material';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { getSensorConfig, getEnabledSensors } from '../config/settingsUtils';
import ExportButton from './ExportButton';
import TrendChart from './TrendChart';
import { CARD, FigureCard, HeatStrip, LineChip, Segments } from './TrendParts';
import { figuresOf, storyOf } from './trendStory';
import { bandsOf, domainOf, linesOf } from './trendView';
import { trendExport } from './useTrendExport';
import { enter } from './motion.js';
import { resolveComfort } from '../config/comfort';
import { C, MOTION, PAGE, TYPE } from '../config/theme.js';

// Each window names which range App should fetch and, for the short ones, how
// many hours of the 7-day readings to page through.
const WINDOWS = {
  '1h': { label: '1H', fetch: '7d', hours: 1, when: 'in the last hour' },
  '6h': { label: '6H', fetch: '7d', hours: 6, when: 'in the last 6 hours' },
  '12h': { label: '12H', fetch: '7d', hours: 12, when: 'in the last 12 hours' },
  '24h': { label: '24H', fetch: '7d', hours: 24, when: 'in the last 24 hours' },
  '7d': { label: '7D', fetch: '7d', days: 7, when: 'in the last 7 days', note: 'All readings, last 7 days' },
  '30d': { label: '30D', fetch: '30d', days: 30, when: 'in the last 30 days', note: 'Hourly averages' },
  '6mo': { label: '6M', fetch: '6mo', days: 182, when: 'in the last 6 months', note: 'Daily averages' },
  '1y': { label: '1Y', fetch: '1y', days: 365, when: 'in the last year', note: 'Daily averages' },
};

const date = (unix, options) => new Date(unix * 1000).toLocaleString('en-US', options);
const stamp = (unix) => date(unix, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const momentFormat = (key) => (unix) => {
  if (key === '6mo' || key === '1y') return date(unix, { month: 'short', day: 'numeric', year: 'numeric' });
  if (key === '30d') return date(unix, { month: 'short', day: 'numeric', hour: 'numeric' });
  return date(unix, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
};

const tickFormat = (key, spanSec) => (unix) => {
  if (WINDOWS[key].hours) return date(unix, WINDOWS[key].hours === 1 ? { hour: 'numeric', minute: '2-digit' } : { hour: 'numeric' });
  if (spanSec < 2 * 86400) return date(unix, { hour: 'numeric' });
  return date(unix, { month: 'short', day: 'numeric' });
};

const PAGER = { width: 44, height: 44, color: C.accent, border: `1px solid ${C.line}`, '&.Mui-disabled': { color: C.faint } };
const LINK = { minHeight: 44, textTransform: 'none', fontWeight: 600, fontSize: 14, color: C.accent };

const Trends = ({ latest, historical, historyRange, failed, onRetry, comfortDefaults, onRangeChange, focus = null }) => {
  const [windowKey, setWindowKey] = useState('24h');
  const [offset, setOffset] = useState(0); // how many windows back from now
  const [at, setAt] = useState(null); // the moment being read
  const [highlight, setHighlight] = useState(null);
  const wide = useMediaQuery('(min-width:900px)');
  const win = WINDOWS[windowKey];

  useEffect(() => { onRangeChange(win.fetch); }, [win.fetch, onRangeChange]);

  const SENSOR_CONFIG = getSensorConfig();
  const sensors = getEnabledSensors(SENSOR_CONFIG);

  // Opened from Home or a room: just that reading, with outside for comparison.
  const [chosen, setChosen] = useState(() => Object.fromEntries(Object.keys(sensors).map((key) => [key, !focus || key === focus])));
  const visible = { outdoor_temp: chosen.outdoor_temp ?? true };
  Object.keys(sensors).forEach((key) => { visible[key] = chosen[key] ?? true; });
  const toggle = (key) => { setHighlight(null); setChosen((prev) => ({ ...prev, [key]: !visible[key] })); };

  // App keeps the previous range's rows until the new ones arrive.
  const ready = historyRange === win.fetch;
  const rows = useMemo(() => historical || [], [historical]);

  const now = Math.floor(Date.now() / 1000);
  const end = win.hours ? now - offset * win.hours * 3600 : now;
  const start = end - (win.hours ? win.hours * 3600 : win.days * 86400);
  const shown = win.hours ? rows.filter((r) => r.unix_timestamp > start && r.unix_timestamp <= end) : rows;

  // Long windows span only what has been recorded, and say so.
  const first = shown.length ? shown[0].unix_timestamp : start;
  const from = win.hours ? start : first;
  const to = win.hours ? end : Math.max(first + 3600, shown.length ? shown[shown.length - 1].unix_timestamp : end);
  const short = !win.hours && shown.length > 0 && first - start > (end - start) * 0.2;
  const when = offset ? 'in this stretch' : short ? `since ${date(first, { month: 'short', day: 'numeric' })}` : win.when;

  const lines = linesOf(shown, sensors, visible, comfortDefaults);
  const items = lines.map((l) => ({ key: l.key, name: l.name, color: l.color, range: l.range, outdoor: l.key === 'outdoor_temp', figures: figuresOf(l.points, l.range) }));
  const hasOutdoor = shown.some((r) => r.outdoor_temp != null && r.outdoor_temp > -99);
  const chosenSensors = Object.keys(sensors).filter((key) => visible[key]);

  const fmt = momentFormat(windowKey);
  const current = {
    lines, from, to, key: windowKey,
    sig: `${windowKey}|${offset}|${lines.map((l) => l.key).join()}`,
    story: storyOf(items, when, fmt),
  };
  // While another range is on its way, the old picture stays up, dimmed.
  const last = useRef(null);
  if (ready) last.current = current;
  const view = ready ? current : last.current;
  const lit = view && view.lines.some((l) => l.key === highlight) ? highlight : null;
  const bands = view ? bandsOf(view.lines.filter((l) => !lit || l.key === lit)) : [];
  const domain = view ? domainOf(view.lines, bandsOf(view.lines)) : null;
  const plotted = !!view && view.lines.some((l) => l.points.length);

  const headline = ready ? view.story.headline : failed ? 'This range didn’t load' : `Getting the readings ${win.when.replace(/^in /, 'for ')}…`;
  const detail = ready ? view.story.detail : failed ? 'Check that you’re online, then try again.' : 'This can take a moment.';

  const weather = latest?.weather;
  const outdoorOnly = lines.length > 0 && lines.every((l) => l.key === 'outdoor_temp');
  const outsideNow = outdoorOnly && typeof weather?.temp_f === 'number' && weather.temp_f > -99
    ? [`Outside now ${weather.temp_f.toFixed(1)}°`, weather.description !== 'None' && weather.description,
      weather.humidity != null && weather.humidity > -99 && `Humidity ${weather.humidity}%`].filter(Boolean).join(' · ')
    : null;

  const valueFor = (key) => {
    const line = view?.lines.find((l) => l.key === key);
    if (!line || !line.points.length) return null;
    if (at == null) return line.points[line.points.length - 1].v;
    const times = view.lines.flatMap((l) => l.points.map((p) => p.t));
    const moment = times.reduce((best, t) => (Math.abs(t - at) < Math.abs(best - at) ? t : best), times[0]);
    return line.points.find((p) => p.t === moment)?.v ?? null;
  };
  const readAt = at == null || !plotted ? null
    : view.lines.flatMap((l) => l.points).reduce((best, p) => (Math.abs(p.t - at) < Math.abs(best.t - at) ? p : best)).t;

  const choose = (key) => { setWindowKey(key); setOffset(0); setAt(null); };
  const page = (to_) => { setOffset(to_); setAt(null); };
  const canBack = win.hours && ready && rows.length > 0 && start > rows[0].unix_timestamp;
  const rangeText = win.hours ? `${stamp(start)} – ${stamp(end)}` : win.note;
  const exported = trendExport(shown, sensors, SENSOR_CONFIG);

  const chips = [
    ...Object.entries(sensors).map(([key, c]) => [key, c.displayName || key, c.color || C.accent]),
    ...(hasOutdoor ? [['outdoor_temp', 'Outdoor Temp', chosenSensors.length ? C.mute : C.cool]] : []),
  ];
  const height = wide ? 440 : 300;

  return (
    <Box sx={{ ...PAGE, pt: { xs: 3, md: 3 }, pb: 2 }}>
      <Box sx={{ mb: 2.5, ...enter(0) }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Typography component="p" sx={{ fontSize: 14, fontWeight: 700, color: C.accent }}>{`Trends · ${offset ? 'Earlier' : win.when.replace('in the l', 'L')}`}</Typography>
          <ExportButton filename={`house-weather-trends-${windowKey}`} columns={exported.columns} rows={exported.rows} disabled={!ready || !shown.length} sx={{ flex: 'none', fontSize: '14px' }} />
        </Box>
        <Box key={ready ? headline : 'wait'} aria-live="polite" sx={enter(1)}>
          <Typography component="h1" sx={{ ...TYPE.headline, fontSize: { xs: 28, md: 44 }, color: C.ink, maxWidth: '24ch' }}>{headline}</Typography>
          <Typography sx={{ mt: 1, fontSize: { xs: 15, md: 17 }, lineHeight: 1.5, color: C.inkSoft, maxWidth: '70ch' }}>{detail}</Typography>
        </Box>
        {outsideNow && <Typography sx={{ mt: 0.5, fontSize: 14, color: C.mute }}>{outsideNow}</Typography>}
        {!ready && failed && <Button variant="outlined" onClick={onRetry} sx={{ ...LINK, mt: 1.5, borderColor: C.accent }}>Load this range again</Button>}
      </Box>

      <Box sx={{ ...CARD, p: { xs: 1.5, md: 3 }, ...enter(2) }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
          <Segments options={Object.entries(WINDOWS).map(([key, w]) => [key, w.label])} value={windowKey} onChange={choose} />
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, width: { xs: '100%', md: 'auto' } }}>
            {win.hours && <IconButton aria-label="Earlier readings" disabled={!canBack} onClick={() => page(offset + 1)} sx={PAGER}><ChevronLeft /></IconButton>}
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: C.inkSoft, textAlign: 'center', minWidth: 0, fontVariantNumeric: 'tabular-nums' }}>{rangeText}</Typography>
            {win.hours && <IconButton aria-label="Later readings" disabled={!offset} onClick={() => page(Math.max(0, offset - 1))} sx={PAGER}><ChevronRight /></IconButton>}
          </Box>
        </Box>
        {offset > 0 && <Box sx={{ textAlign: { xs: 'center', md: 'right' } }}><Button onClick={() => page(0)} sx={LINK}>Jump to now</Button></Box>}

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2 }}>
          {chips.map(([key, name, color]) => (
            <LineChip key={key} name={name} color={color} on={!!visible[key]} value={valueFor(key)}
              onToggle={() => toggle(key)} onHighlight={(yes) => setHighlight(yes ? key : null)} />
          ))}
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 2, minHeight: 44, mt: 0.5 }}>
          <Typography sx={{ fontSize: 13, color: readAt ? C.ink : C.mute, fontWeight: readAt ? 700 : 400, fontVariantNumeric: 'tabular-nums' }}>
            {readAt ? `Showing ${fmt(readAt)}` : `Point, drag or use the arrow keys to read a moment. Values shown are the latest${win.days >= 30 ? (win.days > 30 ? ' daily averages' : ' hourly averages') : ''}.`}
          </Typography>
          {readAt && <ButtonBase onClick={() => setAt(null)} sx={{ ...LINK, px: 1, borderRadius: '10px' }}>Back to latest</ButtonBase>}
        </Box>

        <Box aria-busy={!ready && !failed} sx={{ opacity: ready ? 1 : 0.4, transition: `opacity ${MOTION.base} ${MOTION.ease}` }}>
          {plotted ? (
            <TrendChart lines={view.lines} from={view.from} to={view.to} lo={domain.lo} hi={domain.hi} bands={bands} sig={view.sig}
              highlight={lit} at={at} onAt={setAt} tickLabel={tickFormat(view.key, view.to - view.from)} fmt={momentFormat(view.key)}
              label={`Temperature chart. ${view.story.headline}.`} height={height} />
          ) : (
            <Box role="status" sx={{ height, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 1, px: 2, bgcolor: C.page, borderRadius: '16px', animation: ready || failed ? 'none' : 'hs-pulse 1.6s ease-in-out infinite' }}>
              <Typography sx={{ ...TYPE.title, fontSize: 18, color: C.ink }}>
                {!ready ? (failed ? 'Nothing to draw yet' : 'Drawing your chart…') : !lines.length ? 'Nothing is turned on' : 'No readings to draw'}
              </Typography>
              {ready && (
                <Typography sx={{ fontSize: 14, color: C.mute }}>
                  {!lines.length ? 'Choose a sensor above to chart it.' : 'Nothing was recorded in this stretch of time.'}
                </Typography>
              )}
              {ready && lines.length > 0 && windowKey !== '7d' && <Button onClick={() => choose('7d')} sx={LINK}>Show the last 7 days</Button>}
            </Box>
          )}
        </Box>
        <Typography sx={{ mt: 1, fontSize: 12.5, color: C.mute }}>
          {[bands.length ? 'The green band is the comfort range.' : null, ready && shown.length ? `${shown.length} reading${shown.length === 1 ? '' : 's'}.` : null].filter(Boolean).join(' ')}
        </Typography>
      </Box>

      {ready && items.length > 0 && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(auto-fill, minmax(240px, 1fr))' }, gap: { xs: 1.5, sm: 2.5 }, mt: 2.5 }}>
          {items.map((item, i) => (
            <FigureCard key={item.key} index={i} name={item.name} color={item.color} figures={item.figures} range={item.range}
              onHighlight={(yes) => setHighlight(yes ? item.key : null)} />
          ))}
        </Box>
      )}

      {ready && (win.fetch === '7d' || win.fetch === '30d') && (
        <Box sx={{ ...CARD, p: { xs: 2, md: 3 }, mt: 2.5, ...enter(5) }}>
          <Typography component="h2" sx={{ ...TYPE.title, fontSize: 18, color: C.ink }}>By hour of day</Typography>
          <Typography sx={{ mt: 0.5, fontSize: 13, lineHeight: 1.5, color: C.mute }}>
            {`Each hour’s average over the last ${win.fetch === '7d' ? '7' : '30'} days. Pale green is in range, dark teal too cold, rust too warm.`}
          </Typography>
          {!chosenSensors.length && <Typography sx={{ mt: 2, fontSize: 14, color: C.mute }}>Turn on a sensor above to see its hours.</Typography>}
          {chosenSensors.map((key) => (
            <HeatStrip key={key} name={sensors[key].displayName} rows={rows} sensorKey={key} range={resolveComfort(sensors[key], comfortDefaults)} />
          ))}
        </Box>
      )}

      <Typography sx={{ textAlign: 'center', fontSize: 12, color: C.mute, pt: 2 }}>
        Last updated: {latest?.timestamp ? stamp(latest.unix_timestamp) : 'Never'}
      </Typography>
    </Box>
  );
};

export default Trends;
