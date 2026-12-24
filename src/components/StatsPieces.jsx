import React from 'react';
import { Box, ButtonBase, Typography, useMediaQuery } from '@mui/material';
import { enter } from './motion.js';
import { C, MOTION, PAGE, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/** The page frame and cards of Stats, in Home's style. */

export const useStill = () => useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true });

export const Page = ({ children }) => (
  <Box sx={{ ...PAGE, pt: { xs: 3, md: 5 }, pb: 2 }}>{children}</Box>
);

export const PageTitle = ({ title, children, actions }) => (
  <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, mb: 2.5, ...enter(0) }}>
    <Box sx={{ minWidth: 0, flex: '1 1 240px' }}>
      <Typography component="h1" sx={{ ...TYPE.title, fontSize: { xs: 24, md: 32 }, color: C.ink }}>{title}</Typography>
      <Typography sx={{ mt: 1, fontSize: 14, lineHeight: 1.5, color: C.mute }}>{children}</Typography>
    </Box>
    {actions}
  </Box>
);

export const Panel = ({ title, note, action, i = 1, children, sx }) => (
  <Box sx={{ minWidth: 0, boxSizing: 'border-box', bgcolor: C.surface, borderRadius: RADIUS.panel, boxShadow: SHADOW.rest, p: { xs: 2, md: 3 }, ...enter(i), ...sx }}>
    {(title || action) && (
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: note ? 0.5 : 2 }}>
        <Typography component="h2" sx={{ ...TYPE.title, fontSize: 18, color: C.ink }}>{title}</Typography>
        {action}
      </Box>
    )}
    {note && <Typography sx={{ fontSize: 14, lineHeight: 1.5, color: C.mute, mb: 2, maxWidth: '65ch' }}>{note}</Typography>}
    {children}
  </Box>
);

export const Segmented = ({ label, options, value, onChange }) => (
  <Box role="group" aria-label={label} sx={{ display: 'inline-flex', flexWrap: 'wrap', gap: '2px', bgcolor: C.page, borderRadius: '25px', p: '3px', maxWidth: '100%', boxSizing: 'border-box' }}>
    {options.map((o) => (
      <ButtonBase key={o.key} onClick={() => onChange(o.key)} aria-pressed={value === o.key}
        sx={{
          minHeight: 44, minWidth: 44, px: 1.75, borderRadius: RADIUS.pill, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap',
          bgcolor: value === o.key ? C.accent : 'transparent', color: value === o.key ? C.surface : C.inkSoft,
          transition: `background-color ${MOTION.base} ${MOTION.ease}, color ${MOTION.base} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}`,
          '@media (hover: hover)': { '&:hover': { bgcolor: value === o.key ? C.accentHover : C.accentSoft } },
          '&:active': { transform: 'scale(0.96)' },
          '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 },
        }}>
        {o.label}
      </ButtonBase>
    ))}
  </Box>
);

export const Figure = ({ icon, label, value, sub, color = C.mute }) => (
  <Box sx={{ minWidth: 0, bgcolor: C.page, borderRadius: RADIUS.card, p: 2 }}>
    {icon && <Box sx={{ color, mb: 1, lineHeight: 0 }}>{icon}</Box>}
    <Typography sx={{ ...TYPE.number, fontSize: 30, color: C.ink, mb: 1 }}>{value}</Typography>
    <Typography sx={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{label}</Typography>
    {sub && <Typography sx={{ fontSize: 13, color: C.mute, overflowWrap: 'anywhere' }}>{sub}</Typography>}
  </Box>
);

export const Loading = ({ label, heights }) => (
  <Box role="status" aria-busy="true">
    <Typography sx={{ fontSize: 15, color: C.mute, mb: 2 }}>{label}</Typography>
    <Box sx={{ display: 'grid', gap: 2 }}>
      {heights.map((h, i) => (
        <Box key={i} sx={{ height: h, borderRadius: RADIUS.panel, bgcolor: 'rgba(28, 48, 40, 0.08)', animation: MOTION.pulse }} />
      ))}
    </Box>
  </Box>
);

export const Empty = ({ Icon, title, children }) => (
  <Box sx={{ textAlign: 'center', py: 4, color: C.mute }}>
    {Icon && <Icon aria-hidden="true" sx={{ fontSize: 40, color: C.accent }} />}
    <Typography sx={{ ...TYPE.title, fontSize: 18, color: C.ink, mt: 1 }}>{title}</Typography>
    {children && <Typography sx={{ fontSize: 14, mt: 0.5, lineHeight: 1.5 }}>{children}</Typography>}
  </Box>
);
