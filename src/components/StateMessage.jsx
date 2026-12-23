import React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { MOTION, NIGHT, RADIUS, TYPE } from '../config/theme.js';

/** A whole-screen message (nothing to show, or can't connect) with the one thing to do about it. */
const StateMessage = ({ Icon, title, children, action, onAction, role }) => (
  <Box role={role} sx={{ bgcolor: NIGHT.night, color: NIGHT.plaster }}>
    <Box sx={{ maxWidth: 1280, mx: 'auto', boxSizing: 'border-box', px: { xs: 2, md: 4 }, py: { xs: 7, md: 12 } }}>
      <Icon aria-hidden="true" sx={{ fontSize: 44, color: NIGHT.ember }} />
      <Typography component="h1" sx={{ ...TYPE.headline, mt: 2, fontSize: { xs: 32, md: 44 }, maxWidth: '18ch' }}>{title}</Typography>
      <Typography sx={{ mt: 1.5, fontSize: 16, lineHeight: 1.55, color: NIGHT.mute, maxWidth: '52ch' }}>{children}</Typography>
      {action && (
        <Button onClick={onAction} disableElevation
          sx={{
            mt: 3, minHeight: 48, px: 3, borderRadius: RADIUS.control, bgcolor: NIGHT.plaster, color: NIGHT.night, fontSize: 15, fontWeight: 700, textTransform: 'none',
            transition: `background-color ${MOTION.fast} ${MOTION.ease}`, '&:hover': { bgcolor: '#fff' },
            '&.Mui-focusVisible': { outline: `2px solid ${NIGHT.frost}`, outlineOffset: 3 },
          }}>
          {action}
        </Button>
      )}
    </Box>
  </Box>
);

export default StateMessage;
