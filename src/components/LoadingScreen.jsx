import React, { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import HouseOutline from './HouseOutline';
import { C, CARD_GRID, HOME_SPLIT, MOTION, NIGHT, PAGE, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/**
 * Home's own shape while the first readings load, so nothing jumps when they
 * arrive. It never shows a temperature: there isn't one yet.
 */
const Block = ({ dark = false, sx }) => (
  <Box sx={{ borderRadius: RADIUS.control, bgcolor: dark ? NIGHT.wall2 : 'rgba(28, 48, 40, 0.1)', animation: MOTION.pulse, ...sx }} />
);

const LoadingScreen = () => {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Box aria-busy="true">
      <Box sx={{ bgcolor: NIGHT.night, color: NIGHT.plaster }}>
        <Box sx={{ ...PAGE, py: { xs: 3, md: 5 }, display: 'grid', gap: { xs: 3, md: 5 }, '@media (min-width:1024px)': { gridTemplateColumns: HOME_SPLIT } }}>
          <Box role="status">
            <Typography component="h1" sx={{ ...TYPE.headline, fontSize: { xs: 36, md: 44 } }}>
              Connecting to your sensors…
            </Typography>
            <Typography sx={{ mt: 1.5, fontSize: 16, lineHeight: 1.5, color: NIGHT.mute, minHeight: 48 }}>
              {slow ? 'This is taking longer than usual. Still trying.' : 'Getting the latest readings.'}
            </Typography>
            <Block dark sx={{ mt: 2, width: 200, height: { xs: 72, md: 88 } }} />
            <Block dark sx={{ mt: 4, height: 14, borderRadius: RADIUS.pill }} />
          </Box>
          <Box sx={{ borderRadius: RADIUS.panel, bgcolor: NIGHT.deep, border: `1px solid ${NIGHT.line}`, aspectRatio: { xs: '1 / 1', sm: '4 / 3', md: '3 / 2' }, display: 'grid', placeItems: 'center' }}>
            <Box sx={{ width: '78%', animation: MOTION.pulse }}><HouseOutline /></Box>
          </Box>
        </Box>
      </Box>
      <Box sx={{ ...PAGE, ...CARD_GRID, py: { xs: 3, md: 5 } }}>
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
