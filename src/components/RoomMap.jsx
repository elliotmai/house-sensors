import React from 'react';
import { Box, Typography } from '@mui/material';
import { AcUnit, Whatshot, CheckCircleOutline, HelpOutline } from '@mui/icons-material';
import { comfortState, COMFORT_WORD, describeComfort, resolveComfort } from '../config/comfort';
// Frost risk: the cold tile also gets the snowflake, so the word and icon say it.

/**
 * Rooms as tiles, one per distinct location, built from the real sensors.
 * Each tile carries the room's temperature, its comfort word and icon, and
 * the range it is held to. Colour only sets the edge; the words say it.
 *
 * Layout: rooms keep the order they arrive in, in a responsive grid. No room
 * is invented: a sensor with no location gets its own tile named by the
 * sensor, and rooms come only from the configured location text.
 */

const STATE_STYLE = {
  low: { icon: AcUnit, edge: '#2f6f8f', label: 'Too cold' },
  ok: { icon: CheckCircleOutline, edge: '#3f7d58', label: 'Comfortable' },
  high: { icon: Whatshot, edge: '#b5482c', label: 'Too warm' },
  unknown: { icon: HelpOutline, edge: '#8e8e93', label: 'No reading' },
};

/** Group enabled sensors by location text. */
export const groupRooms = (sensors) => {
  const rooms = new Map();
  sensors.forEach(({ key, cfg }) => {
    const name = (cfg.location || '').trim() || cfg.displayName || key;
    if (!rooms.has(name)) rooms.set(name, []);
    rooms.get(name).push({ key, cfg });
  });
  return [...rooms.entries()].map(([name, members]) => ({ name, members }));
};

const RoomTile = ({ name, members, latest, defaults }) => {
  // A room with several sensors shows the average of those that report.
  const values = members
    .map(({ key }) => latest?.[key])
    .filter((v) => typeof v === 'number' && Number.isFinite(v));
  const value = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const range = resolveComfort(members[0].cfg, defaults);
  const state = comfortState(value, range);
  const { icon: Icon, edge, label } = STATE_STYLE[state];
  return (
    <Box
      role="listitem"
      aria-label={`${name}: ${value == null ? 'no reading' : `${value.toFixed(1)} °F`}, ${COMFORT_WORD[state]}`}
      sx={{
        bgcolor: '#ffffff',
        border: '1px solid rgba(0, 0, 0, 0.08)',
        borderLeft: `4px solid ${edge}`,
        borderRadius: '12px',
        p: 1.5,
        minWidth: 0,
        minHeight: 44,
      }}
    >
      <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#48484a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {name}
      </Typography>
      <Typography sx={{ fontSize: 28, fontWeight: 700, color: '#1c1c1e', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
        {value == null ? '--' : value.toFixed(1)}
        <Box component="span" sx={{ fontSize: 16, fontWeight: 500, color: '#6e6e73', ml: 0.5 }}>°F</Box>
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: '#1c1c1e', mt: 0.5 }}>
        <Icon aria-hidden="true" sx={{ fontSize: 16, color: edge }} />
        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{label}</Typography>
      </Box>
      <Typography sx={{ fontSize: 12, color: '#6e6e73', mt: 0.25 }}>{describeComfort(range)}</Typography>
    </Box>
  );
};

const RoomMap = ({ sensors, latest, defaults }) => {
  const rooms = groupRooms(sensors);
  if (!rooms.length) return null;
  return (
    <Box sx={{ mb: 2 }}>
      <Typography variant="h6" sx={{ fontSize: '17px', fontWeight: 600, color: '#1c1c1e', mb: 1 }}>
        Rooms
      </Typography>
      <Box
        role="list"
        sx={{
          display: 'grid',
          gap: 1.5,
          gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(auto-fill, minmax(180px, 1fr))' },
        }}
      >
        {rooms.map((room) => (
          <RoomTile key={room.name} name={room.name} members={room.members} latest={latest} defaults={defaults} />
        ))}
      </Box>
    </Box>
  );
};

export default RoomMap;
