import React, { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import MenuItem from '@mui/material/MenuItem';
import Snackbar from '@mui/material/Snackbar';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import {
  fetchComfortDefaults, saveComfortDefaults, updateSensorConfig,
} from '../services/api';
import {
  DEFAULT_COMFORT, parseComfortDefaults, resolveComfort, describeComfort,
  countInheriting, countOwnRange, isValidRange,
} from '../config/comfort';
import { C } from '../config/theme.js';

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
      const moved = ['house', 'pool'].reduce((n, g) => n + (previous[g].min !== next[g].min || previous[g].max !== next[g].max
        ? countInheriting(sensorConfig, g, next) : 0), 0);
      const own = countOwnRange(sensorConfig);
      const message = `${prefix} ${moved} ${moved === 1 ? 'room' : 'rooms'}, ${own} keep${own === 1 ? 's' : ''} their own.`;
      setUndo(undoable ? { previous, message } : null);
      if (!undoable) setMessage(message);
      if (onRefresh) onRefresh();
    } catch (error) {
      console.error('Saving comfort defaults failed:', error);
      setMessage('Could not save the comfort range. Try again.');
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
        setMessage(`${cfg.displayName || id}: enter a min below max, between 32 and 120 °F.`);
        return;
      }
      patch = { comfortMin: min, comfortMax: max };
    }
    setBusy(true);
    const ok = await updateSensorConfig(id, patch);
    setBusy(false);
    if (ok) {
      setSensorDraft((s) => ({ ...s, [id]: undefined }));
      setMessage(`${cfg.displayName || id} comfort range saved.`);
      if (onRefresh) onRefresh();
    } else {
      setMessage(`Could not save ${cfg.displayName || id}. Try again.`);
    }
  };

  return (
    <Card sx={{ boxShadow: '0 1px 3px rgba(28, 48, 40, 0.08)', mb: 2 }}>
      <CardContent>
        <Typography variant="h6" sx={{ fontSize: '17px', fontWeight: 600, color: C.ink, mb: 0.5 }}>
          Comfort ranges
        </Typography>
        <Typography variant="body2" sx={{ color: C.mute, mb: 2, maxWidth: '65ch' }}>
          A room is too cold below its range and too warm above it. Each sensor uses its group default unless you give it its own range.
        </Typography>

        {['house', 'pool'].map((group) => (
          <Box key={group} sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', mb: 2 }}>
            <Typography sx={{ fontWeight: 600, minWidth: 120 }}>{GROUP_LABEL[group]} default</Typography>
            <TextField
              size="small" type="number" label="Min °F"
              value={draft[group].min} disabled={!canEdit || busy}
              onChange={(e) => setDraft((d) => ({ ...d, [group]: { ...d[group], min: e.target.value } }))}
              inputProps={{ inputMode: 'numeric', min: 32, max: 120 }}
              sx={{ width: 110 }}
            />
            <TextField
              size="small" type="number" label="Max °F"
              value={draft[group].max} disabled={!canEdit || busy}
              onChange={(e) => setDraft((d) => ({ ...d, [group]: { ...d[group], max: e.target.value } }))}
              inputProps={{ inputMode: 'numeric', min: 32, max: 120 }}
              sx={{ width: 110 }}
            />
            <Button
              variant="outlined" disabled={!canEdit || busy || !draftValid(group)}
              aria-describedby={!draftValid(group) ? `comfort-help-${group}` : undefined}
              sx={{ minHeight: 44, minWidth: 44 }}
              onClick={() => saveGroup(group)}
            >
              Save default
            </Button>
            {!draftValid(group) && (
              <Typography id={`comfort-help-${group}`} variant="caption" sx={{ color: C.mute }}>
                Enter a min below max, between 32 and 120 °F.
              </Typography>
            )}
          </Box>
        ))}

        {undo && (
          <Snackbar
            open
            onClose={() => setUndo(null)}
            message={undo.message}
            action={<Button color="inherit" onClick={undoLast} sx={{ minHeight: 44 }}>Undo</Button>}
          />
        )}

        <Box sx={{ borderTop: '1px solid rgba(0, 0, 0, 0.08)', pt: 2 }}>
          {sensors.length === 0 && (
            <Typography variant="body2" sx={{ color: C.mute }}>No sensors yet.</Typography>
          )}
          {sensors.map(([id, cfg]) => {
            const resolved = resolveComfort(cfg, defaults);
            const d = sensorDraft[id] || { min: String(resolved.min), max: String(resolved.max) };
            const mode = resolved.source === 'custom' ? 'custom' : resolved.source;
            return (
              <Box key={id} sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', py: 1.25, borderBottom: '1px solid rgba(0, 0, 0, 0.06)' }}>
                <Box sx={{ flex: '1 1 160px', minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600 }}>{cfg.displayName || id}</Typography>
                  <Typography variant="body2" sx={{ color: C.mute }}>{describeComfort(resolved)}</Typography>
                </Box>
                <TextField
                  select size="small" label="Range" value={mode} disabled={!canEdit || busy}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === 'custom') setSensorDraft((s) => ({ ...s, [id]: { min: String(resolved.min), max: String(resolved.max) } }));
                    else saveSensorRange(id, cfg, v);
                  }}
                  sx={{ width: { xs: '100%', sm: 190 } }}
                >
                  <MenuItem value="house">Use house range</MenuItem>
                  <MenuItem value="pool">Use pool range</MenuItem>
                  <MenuItem value="custom">Custom range</MenuItem>
                </TextField>
                {(mode === 'custom' || sensorDraft[id]) && (
                  <>
                    <TextField size="small" type="number" label="Min °F" value={d.min} disabled={!canEdit || busy}
                      onChange={(e) => setSensorDraft((s) => ({ ...s, [id]: { ...d, min: e.target.value } }))}
                      sx={{ width: 100 }} />
                    <TextField size="small" type="number" label="Max °F" value={d.max} disabled={!canEdit || busy}
                      onChange={(e) => setSensorDraft((s) => ({ ...s, [id]: { ...d, max: e.target.value } }))}
                      sx={{ width: 100 }} />
                    <Button variant="outlined" disabled={!canEdit || busy} sx={{ minHeight: 44 }}
                      onClick={() => saveSensorRange(id, cfg, 'custom')}>
                      Save range
                    </Button>
                  </>
                )}
              </Box>
            );
          })}
        </Box>

        {message && (
          <Typography role="status" variant="body2" sx={{ mt: 1.5, color: C.ink }}>{message}</Typography>
        )}
      </CardContent>
    </Card>
  );
};

export default ComfortRanges;
