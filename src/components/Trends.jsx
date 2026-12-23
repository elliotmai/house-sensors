import React, { useState, useMemo, useEffect } from 'react';
import { Box, Button, ButtonBase, Typography, IconButton } from '@mui/material';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceArea } from 'recharts';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ArrowForward from '@mui/icons-material/ArrowForward';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { getSensorConfig, getEnabledSensors, isSensorEnabled } from '../config/settingsUtils';
import ExportButton from './ExportButton';
import { round1 } from '../services/exportData';
import { comfortBands, hourOfDayAverages } from '../config/house';
import { resolveComfort, comfortState, COMFORT_WORD } from '../config/comfort';
import { C, MOTION, RADIUS, TYPE } from '../config/theme.js';
import { Page, PageTitle, Panel, Segmented, Empty, Loading, CHART, useStill } from './pieces.jsx';
import ShowChart from '@mui/icons-material/ShowChart';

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
const HEAT = { low: C.cool, ok: '#D8DEDB', high: '#C2572E', unknown: 'transparent' };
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
    <Box sx={{ mt: 2 }}>
      <Typography sx={{ fontSize: '13px', fontWeight: 600, color: C.ink, mb: 0.5 }}>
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
  const still = useStill();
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
    setWindowKey(newKey);
    setOffset(0); // reset paging when switching window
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

  const lines = [
    ...Object.entries(aliveSensors).map(([key, cfg]) => ({ key, name: cfg.displayName, color: cfg.color || C.accent })),
    ...(hasOutdoorData ? [{ key: 'outdoor_temp', name: 'Outdoor Temp', color: C.mute }] : []),
  ];
  const bands = comfortBands(Object.keys(aliveSensors).filter((k) => visibleLines[k]), aliveSensors, comfortDefaults);
  const heatKeys = Object.keys(aliveSensors).filter((k) => visibleLines[k]);
  const arrow = { color: C.accent, bgcolor: C.page, width: 44, height: 44, '&.Mui-disabled': { color: C.faint } };

  return (
    <Page>
      <PageTitle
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
        Last updated: {latest?.timestamp ? new Date(latest.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never'}
        {' · '}
        {shown.length ? `${shown.length} reading${shown.length !== 1 ? 's' : ''}` : historyReady ? 'No data for this window' : 'Loading history…'}
      </PageTitle>

      <Panel i={1}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2 }}>
          <Segmented
            label="Time span"
            value={windowKey}
            onChange={handleWindowChange}
            options={Object.entries(WINDOWS).map(([key, cfg]) => ({ key, label: cfg.label }))}
            sx={{ display: { xs: 'grid', sm: 'inline-flex' }, gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', width: { xs: '100%', sm: 'auto' } }}
          />
          {/* Back/forward paging — only for the fixed sub-windows */}
          {win.hours ? (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, width: { xs: '100%', sm: 'auto' } }}>
              <IconButton aria-label="Earlier readings" onClick={() => setOffset(o => o + 1)} disabled={!canBack} sx={arrow}>
                <ArrowBack fontSize="small" />
              </IconButton>
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: { xs: 0, sm: 220 } }}>
                <Typography sx={{ fontSize: 13, color: C.ink, fontWeight: 600, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
                  {windowLabel}
                </Typography>
                {offset > 0 && <Button onClick={() => setOffset(0)}>Jump to now</Button>}
              </Box>
              <IconButton aria-label="Later readings" onClick={() => setOffset(o => Math.max(0, o - 1))} disabled={!canForward} sx={arrow}>
                <ArrowForward fontSize="small" />
              </IconButton>
            </Box>
          ) : (
            <Typography sx={{ fontSize: 13, color: C.mute }}>{windowLabel}</Typography>
          )}
        </Box>

        {/* Line visibility toggles */}
        <Box role="group" aria-label="Lines shown" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {lines.map(({ key, name, color }) => {
            const on = !!visibleLines[key];
            const Eye = on ? Visibility : VisibilityOff;
            return (
              <ButtonBase key={key} onClick={() => toggleLine(key)} aria-pressed={on}
                sx={{
                  minHeight: 44, px: 1.75, gap: 1, borderRadius: RADIUS.pill, fontSize: 14, fontWeight: 600,
                  border: `2px solid ${on ? color : C.line}`, color: on ? C.ink : C.mute, bgcolor: on ? C.surface : C.page,
                  transition: `border-color ${MOTION.base} ${MOTION.ease}, background-color ${MOTION.base} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}`,
                  '@media (hover: hover)': { '&:hover': { bgcolor: C.accentSoft } },
                  '&:active': { transform: 'scale(0.96)' },
                  '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 },
                }}>
                <Box component="span" aria-hidden="true" sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: on ? color : C.faint }} />
                {name}
                <Eye aria-hidden="true" sx={{ fontSize: 16 }} />
              </ButtonBase>
            );
          })}
        </Box>

        <Box sx={{ mt: 2.5, height: { xs: 340, md: 440 } }}>
          {shown.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={shown} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...CHART.grid} />
                <XAxis dataKey="time" tick={CHART.tick} minTickGap={32} tickMargin={8} tickLine={false} axisLine={false} />
                <YAxis domain={temperatureDomain} tick={CHART.tick} width={44} unit="°" tickLine={false} axisLine={false} />
                <Tooltip {...CHART.tooltip}
                  formatter={(value) => (value != null && typeof value === 'number') ? [`${value.toFixed(1)}°F`] : ['N/A']}
                />
                <Legend {...CHART.legend} />
                {bands.map((b) => (
                  <ReferenceArea key={`band-${b.key}`} y1={b.min} y2={b.max} fill="#7FB39E" fillOpacity={0.16} stroke="none" ifOverflow="extendDomain" />
                ))}
                {Object.entries(aliveSensors).map(([sensorName, config]) =>
                  visibleLines[sensorName] && (
                    <Line key={sensorName} type="monotone" dataKey={sensorName} stroke={config.color} strokeWidth={2.5} name={config.displayName} dot={false} activeDot={{ r: 5 }} connectNulls isAnimationActive={!still} animationDuration={600} />
                  )
                )}
                {visibleLines['outdoor_temp'] && hasOutdoorData && (
                  <Line type="monotone" dataKey="outdoor_temp" stroke={C.mute} strokeWidth={2} strokeDasharray="5 5" name="Outdoor Temp" dot={false} connectNulls isAnimationActive={!still} animationDuration={600} />
                )}
              </LineChart>
            </ResponsiveContainer>
          ) : !historyReady ? (
            <Loading label="Loading history…" heights={[260]} />
          ) : (
            <Empty Icon={ShowChart} title="No data available for this window">Try a longer time span or step back to later readings.</Empty>
          )}
        </Box>
        {shown.length > 0 && bands.length > 0 && (
          <Typography sx={{ mt: 1, fontSize: 13, color: C.mute }}>The shaded band is the comfort range. Temperatures are in °F.</Typography>
        )}
      </Panel>

      {/* Hour-of-day heat strip: one row per visible sensor, coloured by its own comfort range. */}
      {(win.fetch === '7d' || win.fetch === '30d') && (
        <Panel i={3} title="By hour of day" note="Average for each hour across these readings. Green is too cold, orange is too warm, grey is in range." sx={{ mt: 2.5 }}>
          {heatKeys.length === 0 && (
            <Typography sx={{ ...TYPE.title, fontSize: 15, color: C.mute }}>Turn on a sensor above to see its hours.</Typography>
          )}
          {heatKeys.map((key) => (
            <HeatStrip key={key} name={aliveSensors[key].displayName} rows={rows} sensorKey={key} range={resolveComfort(aliveSensors[key], comfortDefaults)} />
          ))}
        </Panel>
      )}
    </Page>
  );
};

export default Trends;
