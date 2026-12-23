import React, { useEffect, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import Add from '@mui/icons-material/Add';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import Close from '@mui/icons-material/Close';
import Remove from '@mui/icons-material/Remove';
import ShowChart from '@mui/icons-material/ShowChart';
import Undo from '@mui/icons-material/Undo';
import { updateSensorConfig } from '../services/api';
import { isValidRange, resolveComfort, describeComfort, timeInComfort, comfortState } from '../config/comfort';
import { roomSeries } from '../config/house';
import { PALETTE } from './houseCanvas';
import { TYPE } from '../config/theme.js';

/**
 * Detail for one room (or the pool): the last 24 hours with its comfort band,
 * the range it is held to (set here, per room), and Previous / Next to step
 * through the rest. Shown in a bottom sheet on phones, a side panel on laptops.
 */

const fmtTime = (unix) => (unix
  ? new Date(unix * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  : '');

const DAY = 86400;

/** The last 24 hours as a line, with the comfort band shaded behind it. */
const Sparkline = ({ series, min, max, since, until, name, ready }) => {
  const W = 300;
  const H = 96;
  const pad = 6;
  if (!series.length) {
    return (
      <Typography sx={{ fontSize: 14, color: PALETTE.mute, py: 2 }}>{ready ? 'No readings in the last 24 hours.' : 'Loading the last 24 hours…'}</Typography>
    );
  }
  const vs = series.map((p) => p.v);
  const lo = Math.min(...vs, min) - 2;
  const hi = Math.max(...vs, max) + 2;
  const x = (t) => ((t - since) / (until - since)) * W;
  const y = (v) => H - pad - ((v - lo) / (hi - lo)) * (H - pad * 2);
  const d = series.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const inRange = Math.round(timeInComfort(vs, { min, max }) * 100);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name}, last 24 hours: ${Math.min(...vs).toFixed(0)} to ${Math.max(...vs).toFixed(0)} °F. ${inRange}% of readings in range.`}
      preserveAspectRatio="none" style={{ width: '100%', height: H, display: 'block' }}>
      <rect x="0" y={y(max)} width={W} height={Math.max(0, y(min) - y(max))} fill={PALETTE.frost} opacity="0.18" />
      <line x1="0" x2={W} y1={y(max)} y2={y(max)} stroke={PALETTE.frost} strokeOpacity="0.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      <line x1="0" x2={W} y1={y(min)} y2={y(min)} stroke={PALETTE.frost} strokeOpacity="0.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke={PALETTE.plaster} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

const Stepper = ({ label, value, onChange, disabled }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, border: '1px solid rgba(239, 232, 218, 0.2)', borderRadius: '12px', px: 1, py: 0.5, minWidth: 0 }}>
    <Typography sx={{ fontSize: 14, color: PALETTE.mute, minWidth: 34 }}>{label}</Typography>
    <IconButton aria-label={`Lower the ${label.toLowerCase()} limit`} disabled={disabled} onClick={() => onChange(value - 1)}
      sx={{ width: 44, height: 44, color: PALETTE.plaster, border: '1px solid rgba(239, 232, 218, 0.2)', borderRadius: '10px' }}>
      <Remove />
    </IconButton>
    <Typography component="span" sx={{ ...TYPE.number, fontSize: 22, color: PALETTE.plaster, fontVariantNumeric: 'tabular-nums' }}>
      {value}°
    </Typography>
    <IconButton aria-label={`Raise the ${label.toLowerCase()} limit`} disabled={disabled} onClick={() => onChange(value + 1)}
      sx={{ width: 44, height: 44, color: PALETTE.plaster, border: '1px solid rgba(239, 232, 218, 0.2)', borderRadius: '10px' }}>
      <Add />
    </IconButton>
  </Box>
);

const RoomSheet = ({ item, position, historical, historyReady = true, nowSec, defaults, onOpenChart, onRefresh, onPrev, onNext, onClose }) => {
  const { name, members, isPool } = item;
  const cfgFirst = members[0].cfg;
  const resolved = resolveComfort(cfgFirst, defaults);
  const groupName = isPool ? 'pool' : 'house';
  // The map already picked the right value (live, or the replayed moment).
  const avg = item.avg;
  const [draft, setDraft] = useState({ min: resolved.min, max: resolved.max });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Reset the draft when the room changes or its saved range changes.
  useEffect(() => {
    setDraft({ min: resolved.min, max: resolved.max });
    setMessage('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, resolved.min, resolved.max]);

  const series = useMemo(
    () => roomSeries(historical, members, nowSec - DAY, nowSec),
    [historical, members, nowSec],
  );
  const valid = isValidRange(draft.min, draft.max);
  const dirty = draft.min !== resolved.min || draft.max !== resolved.max;
  const state = item.tone === 'none' ? 'unknown' : comfortState(avg, resolved);
  const lastSeen = cfgFirst.lastSeen;

  const save = async () => {
    if (!valid) return;
    setBusy(true);
    const results = await Promise.all(members.map((m) => updateSensorConfig(m.key, { comfortMin: draft.min, comfortMax: draft.max })));
    setBusy(false);
    if (results.every(Boolean)) {
      setMessage(`Saved. ${name} is held to ${draft.min}–${draft.max} °F.`);
      if (onRefresh) onRefresh();
    } else {
      setMessage('Could not save. Only household members can change comfort ranges.');
    }
  };

  const useDefault = async () => {
    setBusy(true);
    const results = await Promise.all(members.map((m) => updateSensorConfig(m.key, { comfortMin: null, comfortMax: null })));
    setBusy(false);
    if (results.every(Boolean)) {
      setMessage(`${name} now uses the ${groupName} range.`);
      if (onRefresh) onRefresh();
    } else {
      setMessage('Could not change it. Only household members can change comfort ranges.');
    }
  };

  const words = { low: 'Too cold', high: 'Too warm', ok: 'Inside range', unknown: 'No reading' };

  return (
    <Box component="section" aria-labelledby="room-sheet-title" sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 2, boxSizing: 'border-box', maxWidth: '100%', overflowX: 'hidden' }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography id="room-sheet-title" component="h2" sx={{ ...TYPE.headline, fontSize: 24, color: PALETTE.plaster, overflowWrap: 'anywhere' }}>
            {name}
          </Typography>
          <Typography sx={{ fontSize: 12, color: PALETTE.mute }}>{position.index} of {position.total}</Typography>
        </Box>
        <IconButton aria-label="Close room details" onClick={onClose} sx={{ width: 44, height: 44, color: PALETTE.plaster, border: '1px solid rgba(239, 232, 218, 0.2)', borderRadius: '12px' }}>
          <Close />
        </IconButton>
      </Box>

      <Box>
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5, flexWrap: 'wrap' }}>
          <Typography component="span" sx={{ ...TYPE.number, fontSize: 52, color: PALETTE.plaster, fontVariantNumeric: 'tabular-nums' }}>
            {avg == null ? '--' : avg.toFixed(1)}
            {avg != null && <Box component="span" sx={{ fontSize: 22, ml: 0.5 }}>°F</Box>}
          </Typography>
          <Typography component="span" sx={{ fontSize: 15, fontWeight: 600, color: state === 'high' ? PALETTE.ember : state === 'low' ? PALETTE.frost : PALETTE.plaster }}>
            {words[state]}
          </Typography>
        </Box>
        <Typography sx={{ fontSize: 14, color: PALETTE.mute, mt: 0.5 }}>
          {avg == null ? `No signal.${lastSeen ? ` Last read ${fmtTime(lastSeen)}.` : ''}` : `Reporting.${lastSeen ? ` Last read ${fmtTime(lastSeen)}.` : ''}`}
        </Typography>
      </Box>

      <Box>
        <Sparkline series={series} min={resolved.min} max={resolved.max} since={nowSec - DAY} until={nowSec} name={name} ready={historyReady} />
        <Typography sx={{ fontSize: 12.5, color: PALETTE.mute, mt: 1, maxWidth: '65ch', lineHeight: 1.5 }}>
          Last 24 hours. The shaded band is this room’s comfort range.
        </Typography>
      </Box>

      <Box sx={{ borderTop: '1px solid rgba(239, 232, 218, 0.14)', pt: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: PALETTE.plaster }}>Comfort range</Typography>
          <Typography sx={{ fontSize: 13, fontWeight: 600, color: PALETTE.frost }}>{describeComfort(resolved)}</Typography>
        </Box>
        {/* One column: the sheet is narrow on phones and in the 360px laptop panel alike. */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 1 }}>
          <Stepper label="Low" value={draft.min} disabled={busy} onChange={(v) => setDraft((d) => ({ ...d, min: v }))} />
          <Stepper label="High" value={draft.max} disabled={busy} onChange={(v) => setDraft((d) => ({ ...d, max: v }))} />
        </Box>
        {!valid && (
          <Typography sx={{ fontSize: 13, color: PALETTE.ember }}>Low must be below high, between 32 and 120 °F.</Typography>
        )}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          <Button variant="contained" disabled={!valid || !dirty || busy} onClick={save}
            sx={{ minHeight: 44, bgcolor: PALETTE.ember, color: PALETTE.night, fontWeight: 700, textTransform: 'none', '&:hover': { bgcolor: '#e0613a' }, '&.Mui-disabled': { bgcolor: 'rgba(239, 232, 218, 0.12)', color: 'rgba(239, 232, 218, 0.55)' } }}>
            Save range
          </Button>
          <Button variant="outlined" disabled={busy} onClick={useDefault} startIcon={<Undo />}
            sx={{ minHeight: 44, color: PALETTE.plaster, borderColor: 'rgba(239, 232, 218, 0.3)', textTransform: 'none' }}>
            Use {groupName} range
          </Button>
        </Box>
        {message && <Typography role="status" sx={{ fontSize: 13, color: PALETTE.plaster }}>{message}</Typography>}
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        <Button variant="outlined" startIcon={<ShowChart />} onClick={() => onOpenChart(members[0].key)}
          sx={{ minHeight: 44, flex: '1 1 160px', color: PALETTE.plaster, borderColor: 'rgba(239, 232, 218, 0.3)', textTransform: 'none' }}>
          Open in Trends
        </Button>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1 }}>
        <ButtonBase onClick={onPrev} aria-label="Previous room"
          sx={{ minHeight: 44, borderRadius: '12px', border: '1px solid rgba(239, 232, 218, 0.2)', color: PALETTE.plaster, gap: 0.5, fontSize: 14 }}>
          <ChevronLeft aria-hidden="true" /> Previous
        </ButtonBase>
        <ButtonBase onClick={onNext} aria-label="Next room"
          sx={{ minHeight: 44, borderRadius: '12px', border: '1px solid rgba(239, 232, 218, 0.2)', color: PALETTE.plaster, gap: 0.5, fontSize: 14 }}>
          Next <ChevronRight aria-hidden="true" />
        </ButtonBase>
      </Box>
    </Box>
  );
};

export default RoomSheet;
