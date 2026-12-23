import React from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { enter } from './motion.js';
import { C, MOTION, PAGE, RADIUS, SHADOW, TYPE } from '../config/theme.js';

/** The pieces Home is made of, shared by every screen: heading, card, pill switch, loading and empty states. */

/** Home's centered column. `narrow` keeps lists and forms comfortable to read. */
export const Page = ({ children, narrow, sx }) => (
  <Box sx={{ ...PAGE, ...(narrow ? { maxWidth: 880 } : {}), pt: { xs: 3, md: 5 }, pb: 2, ...sx }}>{children}</Box>
);

export const PageHeader = ({ title, children, actions }) => (
  <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, mb: 2.5, ...enter(0) }}>
    <Box sx={{ minWidth: 0, flex: '1 1 260px' }}>
      <Typography component="h1" sx={{ ...TYPE.title, fontSize: { xs: 24, md: 32 }, color: C.ink }}>{title}</Typography>
      {children && <Typography component="div" sx={{ mt: 1, fontSize: 15, lineHeight: 1.5, color: C.mute }}>{children}</Typography>}
    </Box>
    {actions}
  </Box>
);

export const CARD = { bgcolor: C.surface, borderRadius: RADIUS.panel, boxShadow: SHADOW.rest, minWidth: 0 };

/** A light card with an optional heading. `i` is its place in the entrance. */
export const Panel = ({ title, note, action, i = 1, children, sx }) => (
  <Box component="section" sx={{ ...CARD, p: { xs: 2, md: 3 }, ...enter(i), ...sx }}>
    {(title || action) && (
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: note ? 0.5 : 1.5 }}>
        <Typography component="h2" sx={{ ...TYPE.title, fontSize: 20, color: C.ink }}>{title}</Typography>
        {action}
      </Box>
    )}
    {note && <Typography sx={{ fontSize: 14, lineHeight: 1.5, color: C.mute, mb: 1.5, maxWidth: '65ch' }}>{note}</Typography>}
    {children}
  </Box>
);

/** Hover and press feedback, as on Home's cards. */
export const PRESSABLE = {
  transition: `box-shadow ${MOTION.base} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}, background-color ${MOTION.fast} ${MOTION.ease}, color ${MOTION.fast} ${MOTION.ease}`,
  '@media (hover: hover)': { '&:hover': { boxShadow: SHADOW.lift, transform: 'translateY(-2px)' } },
  '&:active': { transform: 'scale(0.97)' },
  '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 },
};

/** The pill switch (Home's Cards / Map). `options` are { key, label, Icon? }. */
export const Segmented = ({ label, options, value, onChange, sx }) => (
  <Box role="group" aria-label={label} sx={{ display: 'inline-flex', flexWrap: 'wrap', flex: 'none', maxWidth: '100%', bgcolor: C.surface, boxShadow: SHADOW.rest, borderRadius: '25px', p: '3px', ...sx }}>
    {options.map(({ key, label: text, Icon }) => (
      <ButtonBase key={key} onClick={() => onChange(key)} aria-pressed={value === key}
        sx={{ minHeight: 44, minWidth: 44, px: 1.75, gap: 0.75, borderRadius: RADIUS.pill, fontSize: 14, fontWeight: 600,
          bgcolor: value === key ? C.accent : 'transparent', color: value === key ? C.surface : C.inkSoft,
          transition: `background-color ${MOTION.fast} ${MOTION.ease}, color ${MOTION.fast} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}`,
          '@media (hover: hover)': { '&:hover': { bgcolor: value === key ? C.accentHover : C.accentSoft } },
          '&:active': { transform: 'scale(0.96)' },
          '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 } }}>
        {Icon && <Icon sx={{ fontSize: 18 }} aria-hidden="true" />}
        {text}
      </ButtonBase>
    ))}
  </Box>
);

/** A loading placeholder bar. */
export const Block = ({ sx }) => (
  <Box sx={{ borderRadius: RADIUS.control, bgcolor: 'rgba(28, 48, 40, 0.1)', animation: MOTION.pulse, ...sx }} />
);

/** A screen's shape while it loads. */
export const PageLoading = ({ title, narrow }) => (
  <Page narrow={narrow}>
    <Box role="status" aria-busy="true">
      <PageHeader title={title}>Loading…</PageHeader>
    </Box>
    {[0, 1].map((n) => (
      <Box key={n} sx={{ ...CARD, p: 3, mb: 2.5 }}>
        <Block sx={{ width: '40%', height: 20 }} />
        <Block sx={{ height: 120, mt: 2 }} />
      </Box>
    ))}
  </Page>
);

/** Nothing to show, inside a page. */
export const Empty = ({ Icon, title, children }) => (
  <Box sx={{ ...CARD, textAlign: 'center', px: 3, py: 6, ...enter(1) }}>
    <Icon aria-hidden="true" sx={{ fontSize: 40, color: C.accent }} />
    <Typography component="h2" sx={{ ...TYPE.title, fontSize: 20, color: C.ink, mt: 1 }}>{title}</Typography>
    {children && <Typography sx={{ mt: 1, fontSize: 15, lineHeight: 1.5, color: C.mute }}>{children}</Typography>}
  </Box>
);
