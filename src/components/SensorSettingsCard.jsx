import React, { useState } from 'react';
import { Box, ButtonBase, Collapse, Switch, TextField, Typography } from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import Check from '@mui/icons-material/Check';
import { ease, focusRing, panel } from './pageParts.jsx';
import { C, MOTION, RADIUS, SENSOR_COLORS, TYPE, inkOn } from '../config/theme.js';

const COLOR_NAMES = ['Green', 'Red', 'Rust', 'Teal', 'Olive', 'Brown', 'Ember', 'Sage'];
const field = { '& .MuiOutlinedInput-root': { borderRadius: RADIUS.control, fontSize: 16 } };

/** One sensor: its switch up front, its name, color and place one tap away. */
const SensorSettingsCard = ({ id, sensor, savedOn, reading, changed, justSaved, disabled, onChange }) => {
  const [open, setOpen] = useState(false);
  const on = sensor.enabled !== false;
  const name = sensor.displayName || id;
  const color = sensor.color || C.accent;

  let note = !savedOn ? 'Turned off' : Number.isFinite(reading) ? `Reading ${reading.toFixed(1)}°F` : 'No reading right now';
  if (changed) note = on === savedOn ? 'Changed, not saved yet' : on ? 'Turning on, not saved yet' : 'Turning off, not saved yet';
  else if (justSaved) note = 'Saved';

  return (
    <Box component="section" aria-label={name} sx={{ ...panel, borderRadius: RADIUS.card, overflow: 'hidden', minWidth: 0, boxShadow: changed ? `0 0 0 2px ${C.warn}` : justSaved ? `0 0 0 2px ${C.ok}` : panel.boxShadow, transition: ease }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5 }}>
        <Box aria-hidden="true" sx={{ flex: 'none', width: 44, height: 44, borderRadius: RADIUS.control, bgcolor: on ? color : '#E3E7E5', color: on ? inkOn(color) : C.mute, display: 'flex', alignItems: 'center', justifyContent: 'center', ...TYPE.title, fontSize: 18, transition: ease }}>
          {justSaved && !changed ? <Check /> : name.charAt(0).toUpperCase()}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h3" sx={{ ...TYPE.title, fontSize: 16, color: C.ink, overflowWrap: 'anywhere' }}>{name}</Typography>
          <Typography sx={{ fontSize: 13, color: changed ? C.warn : C.mute, fontWeight: changed || justSaved ? 700 : 400 }}>{note}</Typography>
        </Box>
        <Box component="label" sx={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer' }}>
          <Switch checked={on} disabled={disabled} onChange={(e) => onChange('enabled', e.target.checked)} slotProps={{ input: { 'aria-label': `${name} enabled` } }} />
          <Box component="span" aria-hidden="true" sx={{ mt: -0.75, fontSize: 12, color: C.mute }}>{on ? 'Enabled' : 'Disabled'}</Box>
        </Box>
      </Box>

      <ButtonBase onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Details for ${name}`}
        sx={{ width: '100%', minHeight: 44, px: 1.5, justifyContent: 'space-between', gap: 1, borderTop: `1px solid ${C.line}`, fontFamily: 'inherit', fontSize: 13, color: C.mute, textAlign: 'left', transition: ease, '@media (hover: hover)': { '&:hover': { bgcolor: C.accentSoft } }, ...focusRing, '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: -3 } }}>
        <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sensor.location || id}</Box>
        <Box component="span" sx={{ display: 'flex', alignItems: 'center', flex: 'none', color: C.accent, fontWeight: 600 }}>
          {open ? 'Close' : 'Details'}
          <ExpandMore aria-hidden="true" sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: `transform ${MOTION.base} ${MOTION.ease}` }} />
        </Box>
      </ButtonBase>

      <Collapse in={open} unmountOnExit>
        <Box sx={{ p: 1.5, pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField label="Display Name" size="small" fullWidth sx={field} disabled={!on || disabled}
            value={sensor.displayName ?? id} placeholder={id}
            onChange={(e) => onChange('displayName', e.target.value)} />
          <Box>
            <Typography sx={{ fontSize: 13, color: C.mute, mb: 0.75 }}>Color</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, opacity: on ? 1 : 0.45 }}>
              <Box component="input" type="color" aria-label={`Any color for ${name}`} title="Any color" value={color} disabled={!on || disabled}
                onChange={(e) => onChange('color', e.target.value)}
                sx={{ width: 56, height: 44, p: '3px', border: '1px solid rgba(0,0,0,0.18)', borderRadius: RADIUS.control, bgcolor: '#fff', cursor: 'pointer' }} />
              {SENSOR_COLORS.map((c, i) => {
                const picked = color.toLowerCase() === c.toLowerCase();
                return (
                  <ButtonBase key={c} aria-label={`${COLOR_NAMES[i]} for ${name}`} aria-pressed={picked} disabled={!on || disabled} onClick={() => onChange('color', c)}
                    sx={{ width: 44, height: 44, borderRadius: '50%', ...focusRing }}>
                    <Box component="span" sx={{ width: 30, height: 30, borderRadius: '50%', bgcolor: c, color: inkOn(c), display: 'flex', alignItems: 'center', justifyContent: 'center', transform: picked ? 'scale(1.2)' : 'none', transition: ease }}>
                      {picked && <Check aria-hidden="true" sx={{ fontSize: 16 }} />}
                    </Box>
                  </ButtonBase>
                );
              })}
            </Box>
          </Box>
          {savedOn && (
            <TextField label="Location" placeholder="e.g. Living Room, Garage, Outdoor" size="small" fullWidth sx={field} disabled={!on || disabled}
              value={sensor.location || ''}
              onChange={(e) => onChange('location', e.target.value)}
              helperText="Changing this logs a 'moved' event in the sensor timeline" />
          )}
          <Typography sx={{ fontSize: 12, color: C.mute }}>Sensor ID: {id}</Typography>
        </Box>
      </Collapse>
    </Box>
  );
};

export default SensorSettingsCard;
