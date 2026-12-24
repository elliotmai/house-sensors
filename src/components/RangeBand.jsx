import React from 'react';
import { Box } from '@mui/material';
import { C, MOTION } from '../config/theme.js';

const LOW = 40;
const HIGH = 100;
const at = (f) => ((Math.min(HIGH, Math.max(LOW, f)) - LOW) / (HIGH - LOW)) * 100;

/** A comfort range drawn on one shared scale, so ranges can be compared at a glance. */
export const RangeBand = ({ min, max, color = C.ok }) => {
  const ok = min !== '' && max !== '' && Number(min) < Number(max);
  return (
    <Box aria-hidden="true" sx={{ position: 'relative', height: 8, borderRadius: 4, bgcolor: '#E3E7E5', overflow: 'hidden' }}>
      {ok && <Box sx={{ position: 'absolute', top: 0, bottom: 0, left: `${at(Number(min))}%`, width: `${at(Number(max)) - at(Number(min))}%`, borderRadius: 4, bgcolor: color, transition: `left ${MOTION.base} ${MOTION.ease}, width ${MOTION.base} ${MOTION.ease}` }} />}
    </Box>
  );
};
