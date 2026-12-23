import React from 'react';
import { Box, ButtonBase, Typography, useMediaQuery } from '@mui/material';
import { enter } from './motion.js';
import { C, MOTION, PAGE, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/** The pieces every screen is built from, in Home's style. */

export const useStill = () => useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true });

export const Page = ({ children, sx }) => (
  <Box sx={{ ...PAGE, pt: { xs: 3, md: 5 }, pb: 2, ...sx }}>{children}</Box>
);

/** The screen's heading, set like Home's, with its actions on the right. */
export const PageTitle = ({ title, children, actions }) => (
  <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, mb: 2.5, ...enter(0) }}>
    <Box sx={{ minWidth: 0, flex: '1 1 240px' }}>
      <Typography component="h1" sx={{ ...TYPE.title, fontSize: { xs: 24, md: 32 }, color: C.ink }}>{title}</Typography>
      {children && <Typography component="div" sx={{ mt: 1, fontSize: 14, lineHeight: 1.5, color: C.mute }}>{children}</Typography>}
    </Box>
    {actions}
  </Box>
);

/** A white card. `i` is its place in the entrance. */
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

/** Home's pill switch: one of several. */
export const Segmented = ({ label, options, value, onChange, sx }) => (
  <Box role="group" aria-label={label} sx={{ display: 'inline-flex', flexWrap: 'wrap', gap: '2px', bgcolor: C.page, borderRadius: '25px', p: '3px', maxWidth: '100%', boxSizing: 'border-box', ...sx }}>
    {options.map(({ key, label: text, Icon }) => (
      <ButtonBase key={key} onClick={() => onChange(key)} aria-pressed={value === key}
        sx={{
          minHeight: 44, minWidth: 44, px: 1.75, gap: 0.75, borderRadius: RADIUS.pill, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap',
          bgcolor: value === key ? C.accent : 'transparent', color: value === key ? C.surface : C.inkSoft,
          transition: `background-color ${MOTION.base} ${MOTION.ease}, color ${MOTION.base} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}`,
          '@media (hover: hover)': { '&:hover': { bgcolor: value === key ? C.accentHover : C.accentSoft } },
          '&:active': { transform: 'scale(0.96)' },
          '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 },
        }}>
        {Icon && <Icon sx={{ fontSize: 18 }} aria-hidden="true" />}
        {text}
      </ButtonBase>
    ))}
  </Box>
);

/** A small block with one figure in it. */
export const Figure = ({ icon, label, value, sub, color = C.mute }) => (
  <Box sx={{ minWidth: 0, bgcolor: C.page, borderRadius: RADIUS.card, p: 2 }}>
    {icon && <Box sx={{ color, mb: 1, lineHeight: 0 }}>{icon}</Box>}
    <Typography sx={{ ...TYPE.number, fontSize: 30, color: C.ink, mb: 1 }}>{value}</Typography>
    <Typography sx={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{label}</Typography>
    {sub && <Typography sx={{ fontSize: 13, color: C.mute, overflowWrap: 'anywhere' }}>{sub}</Typography>}
  </Box>
);

/** A filled bar that draws itself in, then glides when its share changes. */
export const Bar = ({ share, color, label }) => (
  <Box role={label ? 'img' : undefined} aria-label={label} sx={{ height: 8, borderRadius: RADIUS.pill, bgcolor: 'rgba(28, 48, 40, 0.1)', overflow: 'hidden' }}>
    <Box sx={{ width: `${Math.max(0, Math.min(100, Math.round(share * 100)))}%`, height: '100%', borderRadius: RADIUS.pill, bgcolor: color, animation: `hs-draw 700ms ${MOTION.ease} backwards`, transition: `width ${MOTION.slow} ${MOTION.ease}` }} />
  </Box>
);

/** Placeholder blocks while something loads. */
export const Loading = ({ label, heights = [120, 240] }) => (
  <Box role="status" aria-busy="true">
    <Typography sx={{ fontSize: 15, color: C.mute, mb: 2 }}>{label}</Typography>
    <Box sx={{ display: 'grid', gap: 2 }}>
      {heights.map((h, i) => (
        <Box key={i} sx={{ height: h, borderRadius: RADIUS.panel, bgcolor: 'rgba(28, 48, 40, 0.08)', animation: MOTION.pulse }} />
      ))}
    </Box>
  </Box>
);

/** Nothing to show yet. */
export const Empty = ({ Icon, title, children }) => (
  <Box sx={{ textAlign: 'center', py: 4, color: C.mute }}>
    {Icon && <Icon aria-hidden="true" sx={{ fontSize: 40, color: C.accent }} />}
    <Typography sx={{ ...TYPE.title, fontSize: 18, color: C.ink, mt: 1 }}>{title}</Typography>
    {children && <Typography sx={{ fontSize: 14, mt: 0.5, lineHeight: 1.5 }}>{children}</Typography>}
  </Box>
);

/** The same look for every chart: readable labels, quiet grid, a light tooltip. */
export const CHART = {
  tick: { fontSize: 12, fill: C.mute },
  grid: { stroke: 'rgba(28, 48, 40, 0.1)', vertical: false },
  tooltip: {
    contentStyle: { background: C.surface, border: 'none', borderRadius: 10, boxShadow: SHADOW.lift, fontSize: 13, color: C.ink },
    labelStyle: { fontWeight: 700, color: C.ink },
  },
  legend: { wrapperStyle: { fontSize: 12, paddingTop: 8 }, formatter: (name) => <span style={{ color: C.inkSoft }}>{name}</span> },
};
