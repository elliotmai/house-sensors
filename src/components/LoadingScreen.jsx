import React, { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { C, CARD_GRID, MOTION, PAGE, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/**
 * Home's own shape while the first readings load, so nothing jumps when they
 * arrive. It never shows a temperature: there isn't one yet.
 */
const Block = ({ sx }) => (
  <Box sx={{ borderRadius: RADIUS.control, bgcolor: 'rgba(28, 48, 40, 0.1)', animation: MOTION.pulse, ...sx }} />
);

const LoadingScreen = () => {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Box aria-busy="true">
      <Box role="status" sx={{ ...PAGE, pt: { xs: 3, md: 5 } }}>
        <Typography component="h1" sx={{ ...TYPE.title, fontSize: { xs: 24, md: 32 }, color: C.ink }}>
          Connecting to your sensors…
        </Typography>
        <Typography sx={{ mt: 1, fontSize: 15, lineHeight: 1.5, color: C.mute }}>
          {slow ? 'This is taking longer than usual. Still trying.' : 'Getting the latest readings.'}
        </Typography>
        <Block sx={{ mt: 1.5, width: 240, height: 16 }} />
      </Box>
      <Box sx={{ ...PAGE, ...CARD_GRID, py: 2.5 }}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Box key={i} sx={{ borderRadius: RADIUS.panel, overflow: 'hidden', bgcolor: C.surface, boxShadow: SHADOW.rest }}>
            <Box sx={{ p: { xs: '14px', sm: '20px' }, bgcolor: '#E3E7E5' }}>
              <Block sx={{ width: '65%', height: 18 }} />
              <Block sx={{ width: '80%', height: { xs: 42, sm: 60 }, mt: 5 }} />
              <Block sx={{ width: '55%', height: 18, mt: 1.5 }} />
            </Box>
            <Box sx={{ p: { xs: '14px', sm: '20px' } }}>
              <Block sx={{ height: 8 }} />
              <Block sx={{ height: 48, mt: 4 }} />
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export default LoadingScreen;
