import React, { useEffect, useState } from 'react';
import { Box, Button, ButtonBase, IconButton, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import Close from '@mui/icons-material/Close';
import Remove from '@mui/icons-material/Remove';
import ShowChart from '@mui/icons-material/ShowChart';
import Undo from '@mui/icons-material/Undo';
import { updateSensorConfig } from '../services/api';
import { isValidRange, resolveComfort, describeComfort, comfortState } from '../config/comfort';
import { splitPlace, trendOf } from '../config/house';
import HistoryChart from './HistoryChart';
import { Glide } from './motion.jsx';
import { enter } from './motion.js';
import { PALETTE } from './houseCanvas';
import { MOTION, TYPE } from '../config/theme.js';

/**
 * The closer view of one sensor or room (or the pool): its reading, where it is,
 * its recorded history, the comfort range it is held to (set here), and
 * Previous / Next to step through the rest. Shown inside DetailDialog.
 */

const fmtTime = (unix) => (unix
  ? new Date(unix * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  : '');

const PRESS = {
  transition: `transform ${MOTION.fast} ${MOTION.ease}, background-color ${MOTION.fast} ${MOTION.ease}`,
  '&:hover': { bgcolor: PALETTE.hover },
  '&:active': { transform: 'scale(0.95)' },
  '&.Mui-focusVisible': { outline: `2px solid ${PALETTE.plaster}`, outlineOffset: 2 },
};

const Stepper = ({ label, value, onChange, disabled }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, border: '1px solid rgba(239, 232, 218, 0.2)', borderRadius: '12px', px: 1, py: 0.5, minWidth: 0 }}>
    <Typography sx={{ fontSize: 14, color: PALETTE.mute, minWidth: 34 }}>{label}</Typography>
    <IconButton data-counter aria-label={`Lower the ${label.toLowerCase()} limit`} disabled={disabled} onClick={() => onChange(value - 1)}
      sx={{ width: 44, height: 44, color: PALETTE.plaster, border: '1px solid rgba(239, 232, 218, 0.2)', borderRadius: '10px' }}>
      <Remove />
    </IconButton>
    <Typography component="span" sx={{ ...TYPE.number, fontSize: 22, color: PALETTE.plaster, fontVariantNumeric: 'tabular-nums' }}>
      {value}°
    </Typography>
    <IconButton data-counter aria-label={`Raise the ${label.toLowerCase()} limit`} disabled={disabled} onClick={() => onChange(value + 1)}
      sx={{ width: 44, height: 44, color: PALETTE.plaster, border: '1px solid rgba(239, 232, 218, 0.2)', borderRadius: '10px' }}>
      <Add />
    </IconButton>
  </Box>
);

const RoomSheet = ({ item, position, historical, historyReady = true, nowSec, defaults, onOpenChart, onRefresh, onPrev, onNext, onClose, noun = 'room', replayAt = null }) => {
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

  const valid = isValidRange(draft.min, draft.max);
  const dirty = draft.min !== resolved.min || draft.max !== resolved.max;
  const state = item.tone === 'none' ? 'unknown' : comfortState(avg, resolved);
  const lastSeen = Math.max(0, ...members.map((m) => m.cfg.lastSeen || 0)) || null;
  // Where it is, or which sensors make up the room, when that says more than the title does.
  const places = [...new Set(members.map((m) => (noun === 'sensor' ? m.cfg.location : m.cfg.displayName) || '').filter((t) => t && t.toLowerCase() !== name.toLowerCase()))];
  const spot = noun === 'sensor' && places[0] ? splitPlace(places[0]).spot : null;
  const about = places.length ? `${noun === 'sensor' ? 'Location' : places.length > 1 ? 'Sensors' : 'Sensor'}: ${spot ? places[0].replace(/\s+[-–—]\s+/, ', ') : places.join(', ')}` : null;
  const trend = avg == null || replayAt || members.length !== 1 ? null : trendOf(historical, members[0].key, nowSec);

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
    <Box component="section" aria-labelledby="room-sheet-title" sx={{ p: 2.5, pt: 0, display: 'flex', flexDirection: 'column', gap: 2, boxSizing: 'border-box', maxWidth: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, position: 'sticky', top: 0, zIndex: 2, bgcolor: PALETTE.wall, pt: 2.5, pb: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography id="room-sheet-title" component="h2" sx={{ ...TYPE.headline, fontSize: 24, color: PALETTE.plaster, overflowWrap: 'anywhere' }}>
            {name}
          </Typography>
          <Typography sx={{ fontSize: 12, color: PALETTE.mute }}>{position.index} of {position.total}</Typography>
        </Box>
        <IconButton aria-label="Close details" onClick={onClose} sx={{ width: 44, height: 44, color: PALETTE.plaster, border: '1px solid rgba(239, 232, 218, 0.2)', borderRadius: '12px', ...PRESS }}>
          <Close />
        </IconButton>
      </Box>

      {/* Keyed by name, so stepping to another one plays its arrival and keeps the buttons in place. */}
      <Box key={`now-${name}`} sx={enter(2)}>
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5, flexWrap: 'wrap' }}>
          <Typography component="span" sx={{ ...TYPE.number, fontSize: 64, color: PALETTE.plaster }}>
            <Glide value={avg} />
            {avg != null && <Box component="span" sx={{ fontSize: 22, ml: 0.5 }}>°F</Box>}
          </Typography>
          <Typography component="span" sx={{ fontSize: 15, fontWeight: 600, color: state === 'high' ? PALETTE.ember : state === 'low' ? PALETTE.frost : PALETTE.plaster }}>
            {words[state]}
          </Typography>
        </Box>
        <Typography sx={{ fontSize: 14, color: PALETTE.mute, mt: 0.5 }}>
          {replayAt ? `Replaying ${replayAt}.` : `${avg == null ? 'No signal.' : 'Reporting.'}${lastSeen ? ` Last read ${fmtTime(lastSeen)}.` : ''}`}
          {trend ? ` ${trend[0].toUpperCase()}${trend.slice(1)} over the last hour.` : ''}
        </Typography>
        {about && <Typography sx={{ fontSize: 14, color: PALETTE.mute, overflowWrap: 'anywhere' }}>{about}</Typography>}
      </Box>

      <Box key={`history-${name}`} sx={enter(4)}>
        <HistoryChart historical={historical} members={members} min={resolved.min} max={resolved.max} nowSec={nowSec} name={name} ready={historyReady} />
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
        <ButtonBase onClick={onPrev} aria-label={`Previous ${noun}`}
          sx={{ minHeight: 44, borderRadius: '12px', border: '1px solid rgba(239, 232, 218, 0.2)', color: PALETTE.plaster, gap: 0.5, fontSize: 14, ...PRESS }}>
          <ChevronLeft aria-hidden="true" /> Previous
        </ButtonBase>
        <ButtonBase onClick={onNext} aria-label={`Next ${noun}`}
          sx={{ minHeight: 44, borderRadius: '12px', border: '1px solid rgba(239, 232, 218, 0.2)', color: PALETTE.plaster, gap: 0.5, fontSize: 14, ...PRESS }}>
          Next <ChevronRight aria-hidden="true" />
        </ButtonBase>
      </Box>
    </Box>
  );
};

export default RoomSheet;
