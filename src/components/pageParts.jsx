import React from 'react';
import { Box, Typography } from '@mui/material';
import { enter } from './motion.js';
import { C, MOTION, PAGE, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/** What Logs and Settings share, built from Home's tokens so they read as one app. */

export const page = (maxWidth) => ({ ...PAGE, maxWidth, pt: { xs: 3, md: 4 }, pb: 2 });

export const panel = { bgcolor: C.surface, borderRadius: RADIUS.panel, boxShadow: SHADOW.rest };

export const ease = `background-color ${MOTION.fast} ${MOTION.ease}, color ${MOTION.fast} ${MOTION.ease}, border-color ${MOTION.fast} ${MOTION.ease}, box-shadow ${MOTION.base} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}`;

export const focusRing = { '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 } };

export const pill = (active) => ({
  minHeight: 44, minWidth: 44, px: 1.75, borderRadius: RADIUS.pill, fontSize: 14, fontWeight: 600, fontFamily: 'inherit',
  bgcolor: active ? C.ink : C.surface, color: active ? '#fff' : C.ink,
  border: '1px solid', borderColor: active ? C.ink : 'rgba(0, 0, 0, 0.14)', transition: ease,
  '&:active': { transform: 'scale(0.96)' }, ...focusRing,
});

export const PageHead = ({ title, children, action }) => (
  <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, mb: 3, ...enter(0) }}>
    <Box sx={{ minWidth: 0, flex: '1 1 260px' }}>
      <Typography component="h1" sx={{ ...TYPE.headline, fontSize: { xs: 30, md: 42 }, color: C.ink }}>{title}</Typography>
      {children && <Typography sx={{ mt: 1, fontSize: 15, lineHeight: 1.5, color: C.mute }}>{children}</Typography>}
    </Box>
    {action}
  </Box>
);
