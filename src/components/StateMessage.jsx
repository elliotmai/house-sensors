import React from 'react';
import { Box, Button, Typography } from '@mui/material';
import HouseOutline from './HouseOutline';
import { enter } from './motion.js';
import { C, PAGE, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/** A whole-screen message (nothing to show, or can't connect) with the one thing to do about it. */
const StateMessage = ({ Icon, title, children, action, onAction, role }) => (
  <Box role={role} sx={{ ...PAGE, py: { xs: 3, md: 5 } }}>
    <Box sx={{ bgcolor: C.surface, borderRadius: RADIUS.panel, boxShadow: SHADOW.rest, p: { xs: 3, md: 6 }, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: { xs: 4, md: 6 }, alignItems: 'center', ...enter(0) }}>
      <Box>
        <Icon aria-hidden="true" sx={{ display: 'block', fontSize: 40, color: C.accent }} />
        <Typography component="h1" sx={{ ...TYPE.title, mt: 2, fontSize: { xs: 24, md: 32 }, color: C.ink }}>{title}</Typography>
        <Typography sx={{ mt: 1.5, fontSize: 16, lineHeight: 1.55, color: C.mute, maxWidth: '46ch' }}>{children}</Typography>
        {action && (
          <Button onClick={onAction} variant="contained" disableElevation sx={{ mt: 3, minHeight: 48, px: 3, fontSize: 16 }}>
            {action}
          </Button>
        )}
      </Box>
      <Box sx={{ maxWidth: { xs: 320, md: 420 }, width: '100%', justifySelf: 'center' }}><HouseOutline /></Box>
    </Box>
  </Box>
);

export default StateMessage;
