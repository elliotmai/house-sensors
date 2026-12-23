import React from 'react';
import { Box, Button, Typography } from '@mui/material';
import HouseOutline from './HouseOutline';
import { MOTION, NIGHT, PAGE, RADIUS, TYPE } from '../config/theme.js';

/** A whole-screen message (nothing to show, or can't connect) with the one thing to do about it. */
const StateMessage = ({ Icon, title, children, action, onAction, role }) => (
  <Box role={role} sx={{ bgcolor: NIGHT.night, color: NIGHT.plaster }}>
    <Box sx={{ ...PAGE, py: { xs: 5, md: 10 }, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: { xs: 5, md: 8 }, alignItems: 'center' }}>
      <Box>
        <Icon aria-hidden="true" sx={{ display: 'block', fontSize: 40, color: NIGHT.ember }} />
        <Typography component="h1" sx={{ ...TYPE.headline, mt: 2, fontSize: { xs: 36, md: 52 }, maxWidth: '16ch' }}>{title}</Typography>
        <Typography sx={{ mt: 2, fontSize: 17, lineHeight: 1.55, color: NIGHT.mute, maxWidth: '46ch' }}>{children}</Typography>
        {action && (
          <Button onClick={onAction} disableElevation
            sx={{
              mt: 3.5, minHeight: 48, px: 3, borderRadius: RADIUS.control, bgcolor: NIGHT.plaster, color: NIGHT.night, fontSize: 16, fontWeight: 700, textTransform: 'none',
              transition: `background-color ${MOTION.fast} ${MOTION.ease}`, '&:hover': { bgcolor: '#fff' },
              '&.Mui-focusVisible': { outline: `2px solid ${NIGHT.frost}`, outlineOffset: 3 },
            }}>
            {action}
          </Button>
        )}
      </Box>
      <Box sx={{ maxWidth: { xs: 320, md: 520 }, width: '100%' }}><HouseOutline /></Box>
    </Box>
  </Box>
);

export default StateMessage;
