import React, { useState, useMemo, useEffect } from 'react';
import { Box, Button, ButtonBase, Typography, IconButton, useMediaQuery } from '@mui/material';
import ShowChart from '@mui/icons-material/ShowChart';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceArea } from 'recharts';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ArrowForward from '@mui/icons-material/ArrowForward';
import { getSensorConfig, getEnabledSensors, isSensorEnabled } from '../config/settingsUtils';
import ExportButton from './ExportButton';
import { round1 } from '../services/exportData';
import { comfortBands, hourOfDayAverages } from '../config/house';
import { resolveComfort, comfortState, COMFORT_WORD } from '../config/comfort';
import { Page, PageHeader, Panel, Segmented, Block, PRESSABLE } from './ui';
import { CHART } from './chartStyle';
import { C, MOTION, RADIUS, SHADOW, tileFor } from '../config/theme.js';

// Each selectable window maps to (a) which tier/range App should fetch and
// (b) an optional fixed sub-window (in hours) that we page through client-side.
// 1H-24H page through the 7-day raw tier; 7D/30D/6M/1Y show a whole tier.
const WINDOWS = {
  '1h': { label: '1H', fetch: '7d', hours: 1 },
  '6h': { label: '6H', fetch: '7d', hours: 6 },
  '12h': { label: '12H', fetch: '7d', hours: 12 },
  '24h': { label: '24H', fetch: '7d', hours: 24 },
  '7d': { label: '7D', fetch: '7d', hours: null },
  '30d': { label: '30D', fetch: '30d', hours: null },
  '6mo': { label: '6M', fetch: '6mo', hours: null },
  '1y': { label: '1Y', fetch: '1y', hours: null },
};

const RANGE_NOTE = {
  '7d': 'all readings, last 7 days',
  '30d': 'hourly averages',
  '6mo': 'daily averages',
  '1y': 'daily averages',
};

// Keys match comfortState: 'low' (too cold), 'ok', 'high' (too warm), 'unknown' (no reading).
const HEAT = { low: C.cool, ok: '#C4DDD1', high: tileFor('high').fill, unknown: 'transparent' };
const hourLabelShort = (h) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`);

/** One sensor's 24 hours as coloured cells. Words in the label, so colour is not the only cue. */
const HeatStrip = ({ name, rows, sensorKey, range }) => {
  const hours = hourOfDayAverages(rows, sensorKey);
  const withData = hours.filter((h) => h.avg != null);
  const warmest = withData.reduce((a, b) => (b.avg > a.avg ? b : a), withData[0]);
  const coolest = withData.reduce((a, b) => (b.avg < a.avg ? b : a), withData[0]);
  const summary = withData.length
    ? `${name} by hour: warmest around ${hourLabelShort(warmest.hour)}, coolest around ${hourLabelShort(coolest.hour)}.`
    : `${name}: no readings by hour.`;
  return (
    <Box sx={{ mb: 2 }}>
      <Typography sx={{ fontSize: '14px', fontWeight: 600, color: C.ink, mb: 0.5 }}>
        {name} <Box component="span" sx={{ fontWeight: 400, color: C.mute }}>· range {range.min}–{range.max}°F</Box>
      </Typography>
      <Box role="img" aria-label={summary} sx={{ display: 'grid', gridTemplateColumns: 'repeat(24, minmax(0, 1fr))', gap: '2px' }}>
        {hours.map((h) => {
          const st = h.avg == null ? 'unknown' : comfortState(h.avg, range);
          return (
            <Box key={h.hour} title={h.avg == null ? `${hourLabelShort(h.hour)}: no reading` : `${hourLabelShort(h.hour)}: ${h.avg.toFixed(1)}°F, ${COMFORT_WORD[st]}`}
              sx={{ height: 26, borderRadius: '4px', bgcolor: HEAT[st], transition: `background-color ${MOTION.slow} ${MOTION.ease}`,
                border: st === 'unknown' ? '1px dashed #c7c7cc' : 'none' }} />
          );
        })}
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', mt: 0.25 }}>
        {['12a', '6a', '12p', '6p'].map((t) => (
          <Typography key={t} sx={{ fontSize: '12px', color: C.mute }}>{t}</Typography>
        ))}
      </Box>
    </Box>
  );
};

const Trends = ({ latest, historical, comfortDefaults, onRangeChange, focus = null, historyReady = true }) => {
  const still = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true });
  const phone = useMediaQuery('(max-width:599px)');
  const [windowKey, setWindowKey] = useState('24h');
  const [offset, setOffset] = useState(0); // how many windows back from now

  const win = WINDOWS[windowKey];

  // Tell App which tier to fetch; only refetches when the tier actually changes.
  const fetchKey = win.fetch;
  useEffect(() => {
    onRangeChange(fetchKey);
  }, [fetchKey, onRangeChange]);

  // Disabled sensors get no line and no toggle chip. They do keep an export
  // column — see exportColumns below.
  const SENSOR_CONFIG = getSensorConfig();
  const aliveSensors = getEnabledSensors(SENSOR_CONFIG);

  const [visibleLines, setVisibleLines] = useState(() => {
    // Opened from an Overview card: just that reading, with the outdoor
    // temperature for comparison. The chips below turn the rest back on.
    const initial = { outdoor_temp: true };
    Object.keys(aliveSensors).forEach(key => { initial[key] = !focus || key === focus; });
    return initial;
  });
  useEffect(() => {
    setVisibleLines(prev => {
      const updated = { ...prev };
      Object.keys(aliveSensors).forEach(key => { if (!(key in updated)) updated[key] = true; });
      return Object.keys(updated).length !== Object.keys(prev).length ? updated : prev;
    });
  }, [aliveSensors]);

  const toggleLine = (lineKey) => setVisibleLines(prev => ({ ...prev, [lineKey]: !prev[lineKey] }));

  const handleWindowChange = (newKey) => {
    if (newKey !== windowKey) {
      setWindowKey(newKey);
      setOffset(0); // reset paging when switching window
    }
  };

  const rows = useMemo(() => historical || [], [historical]);

  // The sub-window [start, end] currently in view (only for 1H-24H).
  const viewWindow = useMemo(() => {
    if (!win.hours) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    const span = win.hours * 3600;
    const end = nowSec - offset * span;
    return { start: end - span, end };
  }, [win.hours, offset]);

  // Rows actually plotted.
  const shown = useMemo(() => {
    if (!viewWindow) return rows;
    return rows.filter(r => r.unix_timestamp > viewWindow.start && r.unix_timestamp <= viewWindow.end);
  }, [rows, viewWindow]);

  // Paging bounds: can we go further back (older raw exists) / forward (not at now)?
  const earliestTs = rows.length ? rows[0].unix_timestamp : null;
  const canBack = viewWindow && earliestTs != null && viewWindow.start > earliestTs;
  const canForward = viewWindow && offset > 0;

  const temperatureDomain = useMemo(() => {
    const temps = [];
    shown.forEach(r => {
      Object.keys(aliveSensors).forEach(name => {
        if (typeof r[name] === 'number') temps.push(r[name]);
      });
      if (typeof r.outdoor_temp === 'number') temps.push(r.outdoor_temp);
    });
    if (!temps.length) return ['auto', 'auto'];
    return [Math.floor(Math.min(...temps) - 2), Math.ceil(Math.max(...temps) + 2)];
  }, [shown, aliveSensors]);

  const hasOutdoorData = useMemo(
    () => shown.some(r => r.outdoor_temp !== null && r.outdoor_temp !== undefined),
    [shown]
  );

  // Export mirrors the chart — the same rows, window and page — with sensors
  // under their display names rather than their raw keys.
  //
  // Disabled sensors keep a column so their readings aren't lost, but it comes
  // after the enabled ones and its header says "disabled". This table is one
  // column per sensor rather than one row, so that header is where the flag
  // has to live: select a range across the enabled columns and a disabled
  // sensor can't quietly join the average.
  const exportColumns = useMemo(() => {
    const columns = [
      { key: 'timestamp', label: 'Timestamp' },
      { key: 'unix_timestamp', label: 'Unix Timestamp' },
      { key: 'time', label: 'Label' },
    ];
    Object.entries(aliveSensors).forEach(([sensorName, config]) => {
      columns.push({ key: sensorName, label: `${config.displayName} (°F)` });
    });
    if (hasOutdoorData) {
      columns.push(
        { key: 'outdoor_temp', label: 'Outdoor Temp (°F)' },
        { key: 'outdoor_humidity', label: 'Outdoor Humidity (%)' },
        { key: 'weather_description', label: 'Conditions' },
      );
    }
    Object.entries(SENSOR_CONFIG)
      .filter(([sensorName]) => !isSensorEnabled(sensorName, SENSOR_CONFIG))
      .forEach(([sensorName, config]) => {
        columns.push({ key: sensorName, label: `${config.displayName} (°F, disabled)` });
      });
    return columns;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aliveSensors, hasOutdoorData, SENSOR_CONFIG]);

  const exportRows = useMemo(() => shown.map(row => {
    const out = {};
    exportColumns.forEach(({ key }) => {
      const value = row[key];
      out[key] = key === 'unix_timestamp' ? value : (round1(value) ?? '');
    });
    return out;
  }), [shown, exportColumns]);

  const fmt = (unixSec) => new Date(unixSec * 1000).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  });
  const windowLabel = viewWindow ? `${fmt(viewWindow.start)} – ${fmt(viewWindow.end)}` : (RANGE_NOTE[windowKey] || '');

  const shownKeys = Object.keys(aliveSensors).filter((k) => visibleLines[k]);
  // One shaded band per distinct comfort range, so shared ranges don't pile up into a darker block.
  const bands = [...new Map(comfortBands(shownKeys, aliveSensors, comfortDefaults).map((b) => [`${b.min}-${b.max}`, b])).values()];
  const lines = [
    ...Object.entries(aliveSensors).map(([key, config]) => ({ key, name: config.displayName, color: config.color || C.accent })),
    ...(hasOutdoorData ? [{ key: 'outdoor_temp', name: 'Outdoor Temp', color: C.mute, dashed: true }] : []),
  ];
  const loadingHistory = !historyReady && !rows.length;
  const arrow = { width: 44, height: 44, color: C.accent, bgcolor: C.page, '&.Mui-disabled': { color: C.faint } };

  return (
    <Page>
      <PageHeader
        title="Trends"
        actions={(
          <ExportButton
            filename={`house-weather-trends-${windowKey}`}
            columns={exportColumns}
            rows={exportRows}
            disabled={exportRows.length === 0}
            sx={{ fontSize: '14px' }}
          />
        )}
      >
        {shown.length ? `${shown.length} reading${shown.length !== 1 ? 's' : ''}` : loadingHistory ? 'Loading history…' : 'No data for this window'}
        {` · Last updated ${latest?.timestamp ? new Date(latest.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never'}`}
      </PageHeader>

      <Panel i={1}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2 }}>
          <Segmented
            label="Chart window"
            value={windowKey}
            onChange={handleWindowChange}
            options={Object.entries(WINDOWS).map(([key, cfg]) => ({ key, label: cfg.label }))}
            // Phones: two even rows of four, so no label is left alone on a line.
            sx={{ '@media (max-width:599px)': { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', width: '100%' } }}
          />
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, flex: '1 1 260px', minWidth: 0 }}>
            {win.hours ? (
              <IconButton aria-label="Earlier readings" onClick={() => setOffset(o => o + 1)} disabled={!canBack} sx={arrow}>
                <ArrowBack fontSize="small" />
              </IconButton>
            ) : null}
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 600, color: C.ink, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
                {windowLabel}
              </Typography>
              {offset > 0 && <Button onClick={() => setOffset(0)}>Jump to now</Button>}
            </Box>
            {win.hours ? (
              <IconButton aria-label="Later readings" onClick={() => setOffset(o => Math.max(0, o - 1))} disabled={!canForward} sx={arrow}>
                <ArrowForward fontSize="small" />
              </IconButton>
            ) : null}
          </Box>
        </Box>

        {/* The sensor switches double as the chart's key. */}
        <Box role="group" aria-label="Lines on the chart" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
          {lines.map(({ key, name, color, dashed }) => {
            const on = !!visibleLines[key];
            return (
              <ButtonBase key={key} aria-pressed={on} onClick={() => toggleLine(key)}
                sx={{ ...PRESSABLE, minHeight: 44, px: 1.75, gap: 1, borderRadius: RADIUS.pill, fontSize: 14, fontWeight: 600,
                  color: on ? C.ink : C.mute, bgcolor: on ? C.surface : C.page, boxShadow: on ? SHADOW.rest : 'none' }}>
                <Box component="span" aria-hidden="true" sx={{ width: 14, height: 14, boxSizing: 'border-box', borderRadius: '50%', flex: 'none',
                  border: `3px ${dashed ? 'dotted' : 'solid'} ${color}`, bgcolor: on && !dashed ? color : 'transparent',
                  transition: `background-color ${MOTION.base} ${MOTION.ease}` }} />
                {name}
              </ButtonBase>
            );
          })}
        </Box>

        {bands.length > 0 && shown.length > 0 && (
          <Typography sx={{ fontSize: 13, color: C.mute, mb: 1 }}>
            {`Shaded: comfort range ${bands.map((b) => `${b.min}–${b.max}°F`).join(' and ')}.`}
          </Typography>
        )}
        <Box sx={{ height: { xs: 300, md: 380 } }}>
          {shown.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={shown} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...CHART.grid} />
                {bands.map((b) => (
                  <ReferenceArea key={`band-${b.min}-${b.max}`} y1={b.min} y2={b.max} {...CHART.band} ifOverflow="extendDomain" />
                ))}
                <XAxis dataKey="time" {...CHART.axis} minTickGap={phone ? 24 : 40} />
                <YAxis domain={temperatureDomain} {...CHART.axis} width={40} tickFormatter={(v) => `${Math.round(v)}°`} />
                <Tooltip {...CHART.tooltip} formatter={(value) => (typeof value === 'number' ? `${value.toFixed(1)}°F` : 'N/A')} />
                {lines.filter((l) => visibleLines[l.key]).map((l) => (
                  <Line key={l.key} type="monotone" dataKey={l.key} stroke={l.color} strokeWidth={2.25} strokeDasharray={l.dashed ? '5 5' : undefined}
                    name={l.name} dot={false} activeDot={{ r: 5 }} connectNulls isAnimationActive={!still} animationDuration={600} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          ) : loadingHistory ? (
            <Block sx={{ height: '100%' }} />
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, alignItems: 'center', justifyContent: 'center', height: '100%', color: C.mute, textAlign: 'center' }}>
              <ShowChart aria-hidden="true" sx={{ fontSize: 40, color: C.accent }} />
              <Typography sx={{ fontSize: 15 }}>No data available for this window</Typography>
            </Box>
          )}
        </Box>
      </Panel>

      {/* Hour-of-day heat strip: one row per visible sensor, coloured by its own comfort range. */}
      {(win.fetch === '7d' || win.fetch === '30d') && (
        <Panel i={2} title="By hour of day" sx={{ mt: 2.5 }}
          note="Average for each hour across these readings. Dark green is too cold, rust is too warm, pale green is in range.">
          {shownKeys.length === 0 && (
            <Typography sx={{ fontSize: 14, color: C.mute }}>Turn on a sensor above to see its hours.</Typography>
          )}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, columnGap: 4 }}>
            {shownKeys.map((key) => (
              <HeatStrip key={key} name={aliveSensors[key].displayName} rows={rows} sensorKey={key} range={resolveComfort(aliveSensors[key], comfortDefaults)} />
            ))}
          </Box>
        </Panel>
      )}
    </Page>
  );
};

export default Trends;
