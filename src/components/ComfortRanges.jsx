import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, ButtonBase, Collapse, IconButton, Snackbar, TextField, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import Remove from '@mui/icons-material/Remove';
import Check from '@mui/icons-material/Check';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { RangeBand } from './RangeBand';
import { panel, pill } from './pageParts.jsx';
import {
  fetchComfortDefaults, saveComfortDefaults, updateSensorConfig,
} from '../services/api';
import {
  DEFAULT_COMFORT, parseComfortDefaults, resolveComfort, describeComfort,
  countInheriting, countOwnRange, isValidRange,
} from '../config/comfort';
import { C, MOTION, RADIUS, TYPE } from '../config/theme.js';

const GROUP_LABEL = { house: 'House rooms', pool: 'Pool' };

/**
 * Comfort ranges: a house default and a pool default, plus a per-sensor
 * choice to use a group default or its own range. Every value is °F.
 */
const ComfortRanges = ({ sensorConfig, canEdit, onRefresh }) => {
  const [defaults, setDefaults] = useState(DEFAULT_COMFORT);
  const [draft, setDraft] = useState({ house: { min: '', max: '' }, pool: { min: '', max: '' } });
  const [sensorDraft, setSensorDraft] = useState({});
  const [undo, setUndo] = useState(null); // { previous, message } after a default change
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(false); // is the message about something not saved?
  const [done, setDone] = useState(null); // which Save button just worked
  const [showOff, setShowOff] = useState(false);
  const report = (text, bad = false) => { setMessage(text); setRefused(bad); };
  const flash = (key) => { setDone(key); setTimeout(() => setDone(null), 2500); };

  useEffect(() => {
    let live = true;
    fetchComfortDefaults().then((stored) => {
      if (!live) return;
      const parsed = parseComfortDefaults(stored);
      setDefaults(parsed);
      setDraft({ house: { min: String(parsed.house.min), max: String(parsed.house.max) }, pool: { min: String(parsed.pool.min), max: String(parsed.pool.max) } });
    });
    return () => { live = false; };
  }, []);

  const sensors = Object.entries(sensorConfig || {});
  const draftValid = (g) => isValidRange(Number(draft[g].min), Number(draft[g].max))
    && draft[g].min !== '' && draft[g].max !== '';

  // `undoable` is false for the Undo itself, so Undo does not offer Undo again.
  const applyDefaults = async (next, previous, { undoable = true, prefix = 'Updated' } = {}) => {
    setBusy(true);
    try {
      await saveComfortDefaults(next);
      setDefaults(next);
      setMessage('');
      setDraft({ house: { min: String(next.house.min), max: String(next.house.max) }, pool: { min: String(next.pool.min), max: String(next.pool.max) } });
      const moved = ['house', 'pool'].reduce((n, g) => n + (previous[g].min !== next[g].min || previous[g].max !== next[g].max
        ? countInheriting(sensorConfig, g, next) : 0), 0);
      const own = countOwnRange(sensorConfig);
      const message = `${prefix} ${moved} ${moved === 1 ? 'room' : 'rooms'}, ${own} keep${own === 1 ? 's' : ''} their own.`;
      setUndo(undoable ? { previous, message } : null);
      if (!undoable) report(message);
      if (onRefresh) onRefresh();
    } catch (error) {
      console.error('Saving comfort defaults failed:', error);
      report('Could not save the comfort range. Try again.', true);
    } finally {
      setBusy(false);
    }
  };

  const saveGroup = (group) => {
    const next = { ...defaults, [group]: { min: Number(draft[group].min), max: Number(draft[group].max) } };
    applyDefaults(next, defaults);
  };

  const undoLast = () => {
    if (!undo) return;
    const restore = undo.previous;
    setUndo(null);
    applyDefaults(restore, defaults, { undoable: false, prefix: 'Restored' });
  };

  const saveSensorRange = async (id, cfg, mode) => {
    const d = sensorDraft[id] || {};
    let patch;
    if (mode === 'house' || mode === 'pool') {
      patch = { comfortGroup: mode, comfortMin: null, comfortMax: null };
    } else {
      const min = Number(d.min);
      const max = Number(d.max);
      if (!isValidRange(min, max)) {
        report(`${cfg.displayName || id}: enter a min below max, between 32 and 120 °F.`, true);
        return;
      }
      patch = { comfortMin: min, comfortMax: max };
    }
    setBusy(true);
    const ok = await updateSensorConfig(id, patch);
    setBusy(false);
    if (ok) {
      setSensorDraft((s) => ({ ...s, [id]: undefined }));
      report(`${cfg.displayName || id} comfort range saved.`);
      flash(id);
      if (onRefresh) onRefresh();
    } else {
      report(`Could not save ${cfg.displayName || id}. Try again.`, true);
    }
  };

  const on = sensors.filter(([, cfg]) => cfg.enabled !== false);
  const off = sensors.filter(([, cfg]) => cfg.enabled === false);
  const step = (group, side, by) => setDraft((d) => ({ ...d, [group]: { ...d[group], [side]: String((Number(d[group][side]) || 0) + by) } }));
  const saveSx = { minHeight: 44, borderRadius: RADIUS.control, textTransform: 'none', fontWeight: 700, '&:active': { transform: 'scale(0.97)' } };
  const field = { '& .MuiOutlinedInput-root': { borderRadius: RADIUS.control, fontSize: 16 } };

  const stepper = (group, side, label) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
      <IconButton aria-label={`Lower ${GROUP_LABEL[group]} ${side}`} disabled={!canEdit || busy} onClick={() => step(group, side, -1)} sx={{ width: 44, height: 44 }}><Remove fontSize="small" /></IconButton>
      <TextField
        size="small" type="number" label={label}
        value={draft[group][side]} disabled={!canEdit || busy}
        onChange={(e) => setDraft((d) => ({ ...d, [group]: { ...d[group], [side]: e.target.value } }))}
        slotProps={{ htmlInput: { inputMode: 'numeric', min: 32, max: 120, 'aria-label': `${GROUP_LABEL[group]} ${label}` } }}
        sx={{ ...field, width: 86 }}
      />
      <IconButton aria-label={`Raise ${GROUP_LABEL[group]} ${side}`} disabled={!canEdit || busy} onClick={() => step(group, side, 1)} sx={{ width: 44, height: 44 }}><Add fontSize="small" /></IconButton>
    </Box>
  );

  const row = ([id, cfg]) => {
    const resolved = resolveComfort(cfg, defaults);
    const d = sensorDraft[id] || { min: String(resolved.min), max: String(resolved.max) };
    const mode = resolved.source === 'custom' ? 'custom' : resolved.source;
    const custom = mode === 'custom' || !!sensorDraft[id];
    const name = cfg.displayName || id;
    return (
      <Box key={id} sx={{ ...panel, borderRadius: RADIUS.card, p: 1.5, minWidth: 0 }}>
        <Typography component="h3" sx={{ ...TYPE.title, fontSize: 16, overflowWrap: 'anywhere' }}>{name}</Typography>
        <Typography sx={{ fontSize: 13, color: C.mute, mb: 1 }}>{describeComfort(resolved)}</Typography>
        <RangeBand min={d.min} max={d.max} color={resolved.source === 'pool' ? C.cool : C.ok} />
        <TextField
          select fullWidth size="small" label="Range" value={sensorDraft[id] ? 'custom' : mode} disabled={!canEdit || busy}
          slotProps={{ select: { native: true }, htmlInput: { 'aria-label': `Range for ${name}` } }}
          onChange={(e) => {
            const v = e.target.value;
            if (v === 'custom') setSensorDraft((s) => ({ ...s, [id]: { min: String(resolved.min), max: String(resolved.max) } }));
            else { setSensorDraft((s) => ({ ...s, [id]: undefined })); saveSensorRange(id, cfg, v); }
          }}
          sx={{ ...field, mt: 1.75 }}
        >
          <option value="house">Use house range</option>
          <option value="pool">Use pool range</option>
          <option value="custom">Custom range</option>
        </TextField>
        <Collapse in={custom} unmountOnExit>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, pt: 1.5 }}>
            {['min', 'max'].map((side) => (
              <TextField key={side} size="small" type="number" label={side === 'min' ? 'Min °F' : 'Max °F'} value={d[side]} disabled={!canEdit || busy}
                onChange={(e) => setSensorDraft((s) => ({ ...s, [id]: { ...d, [side]: e.target.value } }))}
                slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `${name} ${side}` } }}
                sx={{ ...field, flex: '1 1 70px' }} />
            ))}
            <Button variant="outlined" disabled={!canEdit || busy} startIcon={done === id ? <Check /> : null} sx={{ ...saveSx, flex: '1 1 110px' }}
              onClick={() => saveSensorRange(id, cfg, 'custom')}>
              {done === id ? 'Saved' : 'Save range'}
            </Button>
          </Box>
        </Collapse>
      </Box>
    );
  };
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 1.5, alignItems: 'start' };

  return (
    <Box>
      <Typography component="h2" sx={{ ...TYPE.title, fontSize: 22, color: C.ink, mb: 0.75 }}>Comfort ranges</Typography>
      <Typography sx={{ fontSize: 14, lineHeight: 1.5, color: C.mute, mb: 1.5, maxWidth: '65ch' }}>
        A room is too cold below its range and too warm above it. Each sensor uses its group default unless you give it its own range.
        {!canEdit && ' Only a signed-in household owner can change these.'}
      </Typography>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 1.5, mb: 1.5 }}>
        {['house', 'pool'].map((group) => {
          const changed = draft[group].min !== String(defaults[group].min) || draft[group].max !== String(defaults[group].max);
          const loading = draft[group].min === '' && draft[group].max === '';
          return (
            <Box key={group} sx={{ ...panel, p: 2 }}>
              <Typography component="h3" sx={{ ...TYPE.title, fontSize: 17, mb: 0.25 }}>{GROUP_LABEL[group]} default</Typography>
              <Typography sx={{ ...TYPE.number, fontSize: 34, color: group === 'pool' ? C.cool : C.ok, mb: 1.25 }}>
                {draft[group].min || '--'}–{draft[group].max || '--'}°
              </Typography>
              <RangeBand min={draft[group].min} max={draft[group].max} color={group === 'pool' ? C.cool : C.ok} />
              <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 1.5, mt: 2 }}>
                {stepper(group, 'min', 'Min °F')}
                {stepper(group, 'max', 'Max °F')}
              </Box>
              <Button
                fullWidth variant={changed ? 'contained' : 'outlined'} disableElevation disabled={!canEdit || busy || !draftValid(group)}
                aria-describedby={!draftValid(group) && !loading ? `comfort-help-${group}` : undefined}
                sx={{ ...saveSx, mt: 1.5 }} onClick={() => saveGroup(group)}
              >
                Save default
              </Button>
              {!draftValid(group) && !loading && (
                <Typography id={`comfort-help-${group}`} sx={{ fontSize: 13, color: C.warn, mt: 0.75 }}>
                  Enter a min below max, between 32 and 120 °F.
                </Typography>
              )}
            </Box>
          );
        })}
      </Box>

      {undo && (
        <Snackbar
          open
          onClose={() => setUndo(null)}
          message={undo.message}
          sx={{ bottom: { xs: 80 } }}
          action={<Button color="inherit" onClick={undoLast} sx={{ minHeight: 44 }}>Undo</Button>}
        />
      )}

      {message && (
        <Alert role={refused ? 'alert' : 'status'} severity={refused ? 'error' : 'success'} sx={{ mb: 1.5, borderRadius: RADIUS.control }}>{message}</Alert>
      )}

      {sensors.length === 0 && <Typography sx={{ fontSize: 14, color: C.mute }}>No sensors yet.</Typography>}
      <Box sx={grid}>{on.map(row)}</Box>
      {off.length > 0 && (
        <>
          <ButtonBase onClick={() => setShowOff((v) => !v)} aria-expanded={showOff} sx={{ ...pill(false), mt: 2, mb: 1.5, gap: 0.5 }}>
            Ranges for turned-off sensors ({off.length})
            <ExpandMore aria-hidden="true" sx={{ transform: showOff ? 'rotate(180deg)' : 'none', transition: `transform ${MOTION.base} ${MOTION.ease}` }} />
          </ButtonBase>
          <Collapse in={showOff} unmountOnExit><Box sx={{ ...grid, p: '2px' }}>{off.map(row)}</Box></Collapse>
        </>
      )}
    </Box>
  );
};

export default ComfortRanges;
