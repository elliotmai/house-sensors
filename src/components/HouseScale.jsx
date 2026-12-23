import React from 'react';
import { Box, Typography } from '@mui/material';
import { MOTION, NIGHT, RADIUS } from '../config/theme.js';

/**
 * Every room as a dot on one temperature line, with the house's comfort range
 * marked and the outside temperature for comparison. Rooms with no reading are
 * left off rather than guessed at.
 */
const DOT = { cold: NIGHT.frost, warm: NIGHT.ember, ok: NIGHT.plaster };

const HouseScale = ({ rooms, range, outsideF }) => {
  const read = rooms.filter((r) => r.avg != null);
  if (read.length < 2) return null;
  const temps = read.map((r) => r.avg);
  const all = [...temps, range.min, range.max, ...(outsideF == null ? [] : [outsideF])];
  const lo = Math.min(...all) - 3;
  const hi = Math.max(...all) + 3;
  const pct = (v) => ((v - lo) / (hi - lo)) * 100;
  // Shifting a label back by its own share of the width keeps it inside both edges.
  const label = (v) => ({ position: 'absolute', left: `${pct(v)}%`, transform: `translateX(-${pct(v)}%)`, whiteSpace: 'nowrap', fontSize: 13, lineHeight: '18px' });
  const move = `left ${MOTION.base} ${MOTION.ease}, background-color ${MOTION.base} ${MOTION.ease}`;

  return (
    <Box sx={{ mt: 3 }}>
      <Box role="img" sx={{ position: 'relative', height: 62 }}
        aria-label={`Rooms run from ${Math.min(...temps).toFixed(1)} to ${Math.max(...temps).toFixed(1)} °F. The comfort range is ${range.min} to ${range.max} °F.${outsideF == null ? '' : ` Outside is ${Math.round(outsideF)} °F.`}`}>
        <Box component="span" sx={{ ...label((range.min + range.max) / 2), top: 0, fontWeight: 600 }}>{`Comfort ${range.min}–${range.max}°`}</Box>
        <Box component="span" sx={{ position: 'absolute', top: 28, left: 0, right: 0, height: 6, borderRadius: RADIUS.pill, bgcolor: NIGHT.line }} />
        <Box component="span" sx={{ position: 'absolute', top: 23, height: 16, left: `${pct(range.min)}%`, width: `${pct(range.max) - pct(range.min)}%`, boxSizing: 'border-box', borderRadius: '5px', bgcolor: 'rgba(239, 232, 218, 0.2)', border: '1px solid rgba(239, 232, 218, 0.6)' }} />
        {outsideF != null && (
          <>
            <Box component="span" sx={{ position: 'absolute', top: 22, width: 2, height: 18, ml: '-1px', left: `${pct(outsideF)}%`, bgcolor: NIGHT.mute, transition: move }} />
            <Box component="span" sx={{ ...label(outsideF), top: 44, color: NIGHT.mute }}>{`Outside ${Math.round(outsideF)}°`}</Box>
          </>
        )}
        {read.map((r) => (
          <Box key={r.name} component="span" sx={{ position: 'absolute', top: 24, left: `${pct(r.avg)}%`, width: 14, height: 14, ml: '-7px', boxSizing: 'border-box', borderRadius: '50%', bgcolor: DOT[r.tone], border: `2px solid ${NIGHT.night}`, transition: move }} />
        ))}
      </Box>
      <Typography sx={{ mt: 0.5, fontSize: 13, color: NIGHT.mute }}>Each dot is a room.</Typography>
    </Box>
  );
};

export default HouseScale;
