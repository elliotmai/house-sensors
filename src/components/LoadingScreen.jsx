import React, { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { C, MOTION, NIGHT, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/**
 * Home's own shape while the first readings load, so nothing jumps when they
 * arrive. It never shows a temperature: there isn't one yet.
 */
const Block = ({ dark = false, sx }) => (
  <Box sx={{ borderRadius: RADIUS.control, bgcolor: dark ? NIGHT.wall2 : 'rgba(28, 48, 40, 0.09)', animation: MOTION.pulse, ...sx }} />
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
        <Box sx={{
          maxWidth: 1280, mx: 'auto', boxSizing: 'border-box', px: { xs: 2, md: 4 }, py: { xs: 3, md: 5 }, display: 'grid', gap: { xs: 3, md: 5 },
          '@media (min-width:1024px)': { gridTemplateColumns: '320px minmax(0, 1fr)' },
        }}>
          <Box role="status">
            <Typography component="h1" sx={{ ...TYPE.headline, fontSize: { xs: 30, md: 38 } }}>
              Connecting to your sensors…
            </Typography>
            <Typography sx={{ mt: 1.5, fontSize: 15, lineHeight: 1.5, color: NIGHT.mute, minHeight: 45 }}>
              {slow ? 'This is taking longer than usual. Still trying.' : 'Getting the latest readings.'}
            </Typography>
            <Block dark sx={{ mt: 2, width: 180, height: 76 }} />
          </Box>
          <Block dark sx={{ borderRadius: RADIUS.panel, aspectRatio: { xs: '1 / 1', sm: '4 / 3', md: '3 / 2' } }} />
        </Box>
      </Box>
      <Box sx={{ maxWidth: 1280, mx: 'auto', boxSizing: 'border-box', px: { xs: 2, md: 4 }, py: { xs: 3, md: 5 }, display: 'grid', gap: { xs: 1.5, sm: 2 }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(auto-fill, minmax(240px, 1fr))' } }}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Box key={i} sx={{ p: 2, borderRadius: RADIUS.card, bgcolor: C.surface, boxShadow: SHADOW.rest }}>
            <Block sx={{ width: '65%', height: 16 }} />
            <Block sx={{ width: '80%', height: 42, mt: 2.5 }} />
            <Block sx={{ height: 8, mt: 4 }} />
            <Block sx={{ height: 44, mt: 2 }} />
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export default LoadingScreen;
