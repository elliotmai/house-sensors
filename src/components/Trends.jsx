import React, { useState, useMemo, useEffect } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import ToggleButton from '@mui/material/ToggleButton';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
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
import { C, inkOn } from '../config/theme.js';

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
const HEAT = { low: C.cool, ok: '#d9d2c3', high: '#d4552b', unknown: 'transparent' };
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
    <Box sx={{ mb: 1.5 }}>
      <Typography sx={{ fontSize: '12px', fontWeight: 600, color: C.ink, mb: 0.5 }}>
        {name} <Box component="span" sx={{ fontWeight: 400, color: C.mute }}>· range {range.min}–{range.max}°F</Box>
      </Typography>
      <Box role="img" aria-label={summary} sx={{ display: 'grid', gridTemplateColumns: 'repeat(24, minmax(0, 1fr))', gap: '2px' }}>
        {hours.map((h) => {
          const st = h.avg == null ? 'unknown' : comfortState(h.avg, range);
          return (
            <Box key={h.hour} title={h.avg == null ? `${hourLabelShort(h.hour)}: no reading` : `${hourLabelShort(h.hour)}: ${h.avg.toFixed(1)}°F, ${COMFORT_WORD[st]}`}
              sx={{ height: 22, borderRadius: '3px', bgcolor: HEAT[st],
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

const Trends = ({ latest, historical, comfortDefaults, onRangeChange, focus = null }) => {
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

  const handleWindowChange = (event, newKey) => {
    if (newKey !== null) {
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

  return (
    <Box sx={{ p: 2 }}>
      {/* Window / range selector */}
      <Box sx={{ mb: 2, display: 'flex', flexDirection: 'column', gap: 1.5, alignItems: 'center' }}>
        <ToggleButtonGroup
          value={windowKey}
          exclusive
          onChange={handleWindowChange}
          size="small"
          sx={{
            // Phones: two even rows of four, so no label is left alone on a line.
            display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 1, width: '100%', maxWidth: 420,
            '@media (min-width:600px)': { display: 'flex', width: 'auto', flexWrap: 'wrap', justifyContent: 'center', gap: 0 },
            '& .MuiToggleButtonGroup-grouped': { margin: 0 },
            '& .MuiToggleButton-root': {
              minHeight: 44, minWidth: 44, fontSize: '14px', px: 1.5, textTransform: 'none',
              color: C.mute, borderColor: 'rgba(0, 0, 0, 0.12)', borderRadius: '999px !important',
              '@media (min-width:600px)': { borderRadius: '0 !important' },
              '&.Mui-selected': { backgroundColor: C.accent, color: 'white', '&:hover': { backgroundColor: C.accentHover } },
            },
          }}
        >
          {Object.entries(WINDOWS).map(([key, cfg]) => (
            <ToggleButton key={key} value={key}>{cfg.label}</ToggleButton>
          ))}
        </ToggleButtonGroup>

        {/* Back/forward paging — only for the fixed sub-windows */}
        {win.hours ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <IconButton aria-label="Earlier readings" onClick={() => setOffset(o => o + 1)} disabled={!canBack} size="small" sx={{ color: C.accent, '&.Mui-disabled': { color: C.faint } }}>
              <ArrowBack fontSize="small" />
            </IconButton>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 220 }}>
              <Typography variant="caption" sx={{ fontSize: '12px', color: C.ink, fontWeight: 500, textAlign: 'center' }}>
                {windowLabel}
              </Typography>
              {offset > 0 && (
                <Typography variant="caption" onClick={() => setOffset(0)} sx={{ fontSize: '12px', color: C.accent, cursor: 'pointer', textDecoration: 'underline' }}>
                  Jump to now
                </Typography>
              )}
            </Box>
            <IconButton aria-label="Later readings" onClick={() => setOffset(o => Math.max(0, o - 1))} disabled={!canForward} size="small" sx={{ color: C.accent, '&.Mui-disabled': { color: C.faint } }}>
              <ArrowForward fontSize="small" />
            </IconButton>
          </Box>
        ) : (
          <Typography variant="caption" sx={{ fontSize: '12px', color: C.mute }}>{windowLabel}</Typography>
        )}

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="caption" sx={{ fontSize: '12px', color: shown.length ? C.mute : C.alert }}>
            {shown.length ? `${shown.length} reading${shown.length !== 1 ? 's' : ''}` : 'No data for this window'}
          </Typography>
          <ExportButton
            filename={`house-weather-trends-${windowKey}`}
            columns={exportColumns}
            rows={exportRows}
            disabled={exportRows.length === 0}
          />
        </Box>
      </Box>

      {/* Line visibility toggles */}
      <Box sx={{ mb: 2, display: 'flex', flexWrap: 'wrap', gap: 1, justifyContent: 'center' }}>
        {Object.entries(aliveSensors).map(([sensorName, config]) => (
          <Chip
            key={sensorName}
            label={config.displayName}
            onClick={() => toggleLine(sensorName)}
            icon={visibleLines[sensorName] ? <Visibility sx={{ fontSize: 16 }} /> : <VisibilityOff sx={{ fontSize: 16 }} />}
            sx={{
              backgroundColor: visibleLines[sensorName] ? config.color : '#e0e0e0',
              color: visibleLines[sensorName] ? inkOn(config.color) : C.mute,
              fontWeight: 600, fontSize: '14px', height: 44, borderRadius: '22px',
              '& .MuiChip-icon': { color: visibleLines[sensorName] ? inkOn(config.color) : C.mute },
            }}
          />
        ))}
        {hasOutdoorData && (
          <Chip
            label="Outdoor Temp"
            onClick={() => toggleLine('outdoor_temp')}
            icon={visibleLines['outdoor_temp'] ? <Visibility sx={{ fontSize: 16 }} /> : <VisibilityOff sx={{ fontSize: 16 }} />}
            sx={{
              backgroundColor: visibleLines['outdoor_temp'] ? C.mute : '#e0e0e0',
              color: visibleLines['outdoor_temp'] ? 'white' : C.mute,
              fontWeight: 600, fontSize: '14px', height: 44, borderRadius: '22px',
              '& .MuiChip-icon': { color: visibleLines['outdoor_temp'] ? 'white' : C.mute },
            }}
          />
        )}
      </Box>

      {/* Temperature chart */}
      <Card sx={{ boxShadow: '0 1px 3px rgba(28, 48, 40, 0.08)' }}>
        <CardContent>
          <Box sx={{ mt: 1, height: 360 }}>
            {shown.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={shown} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0, 0, 0, 0.05)" />
                  <XAxis dataKey="time" tick={{ fontSize: 12 }} angle={-45} textAnchor="end" height={84} />
                  <YAxis
                    domain={temperatureDomain}
                    tick={{ fontSize: 12 }}
                    label={{ value: 'Temperature (°F)', angle: -90, position: 'insideLeft', style: { fontSize: 12 } }}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'rgba(0, 0, 0, 0.8)', border: 'none', borderRadius: '8px', fontSize: '12px', color: 'white' }}
                    formatter={(value) => (value != null && typeof value === 'number') ? [`${value.toFixed(1)}°F`] : ['N/A']}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                  {Object.entries(aliveSensors).map(([sensorName, config]) =>
                    visibleLines[sensorName] && (
                      <Line key={sensorName} type="monotone" dataKey={sensorName} stroke={config.color} strokeWidth={2} name={config.displayName} dot={false} activeDot={{ r: 4 }} connectNulls />
                    )
                  )}
                  {comfortBands(Object.keys(aliveSensors).filter((k) => visibleLines[k]), aliveSensors, comfortDefaults).map((b) => (
                    <ReferenceArea key={`band-${b.key}`} y1={b.min} y2={b.max} fill={b.color} fillOpacity={0.09} stroke="none" ifOverflow="extendDomain" />
                  ))}
                  {visibleLines['outdoor_temp'] && hasOutdoorData && (
                    <Line type="monotone" dataKey="outdoor_temp" stroke="gray" strokeWidth={2} strokeDasharray="5 5" name="Outdoor Temp" dot={false} connectNulls />
                  )}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: C.mute }}>
                <Typography variant="body2">No data available for this window</Typography>
              </Box>
            )}
          </Box>
        </CardContent>
      </Card>

      {/* Hour-of-day heat strip: one row per visible sensor, coloured by its own comfort range. */}
      {(win.fetch === '7d' || win.fetch === '30d') && (
        <Card sx={{ mt: 1.5, boxShadow: '0 1px 3px rgba(28, 48, 40, 0.08)' }}>
          <CardContent>
            <Typography sx={{ fontSize: '13px', fontWeight: 600, color: C.ink, mb: 0.5 }}>By hour of day</Typography>
            <Typography sx={{ fontSize: '12px', color: C.mute, mb: 1.5 }}>
              Average for each hour across these readings. Blue-green is too cold, orange is too warm, grey is in range.
            </Typography>
            {Object.keys(aliveSensors).filter((k) => visibleLines[k]).length === 0 && (
              <Typography sx={{ fontSize: '12px', color: C.mute }}>Turn on a sensor above to see its hours.</Typography>
            )}
            {Object.keys(aliveSensors).filter((k) => visibleLines[k]).map((key) => (
              <HeatStrip key={key} name={aliveSensors[key].displayName} rows={rows} sensorKey={key} range={resolveComfort(aliveSensors[key], comfortDefaults)} />
            ))}
          </CardContent>
        </Card>
      )}

      <Typography variant="caption" sx={{ textAlign: 'center', fontSize: '12px', color: C.mute, display: 'block', py: 1.5 }}>
        Last updated: {latest?.timestamp ? new Date(latest.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never'}
      </Typography>
    </Box>
  );
};

export default Trends;
