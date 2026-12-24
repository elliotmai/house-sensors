import React, { useRef } from 'react';
import { Dialog, useMediaQuery } from '@mui/material';
import { PALETTE } from './houseCanvas';
import { MOTION } from '../config/theme.js';

/**
 * The closer view's frame: it grows out of whatever was tapped and shrinks back
 * into it. Closes by its button, a tap outside, or Escape, and hands focus back.
 * `originRef` holds the tapped element's rectangle, or null to simply fade.
 */
const DetailDialog = ({ open, onClose, originRef, children }) => {
  const still = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true });
  // What was showing stays on screen while the view closes.
  const last = useRef(children);
  if (open) last.current = children;

  const travel = (node, closing) => {
    const paper = node.querySelector('.MuiDialog-paper');
    const from = originRef.current;
    if (still || !from || !paper?.animate) return;
    // Measure it at rest: a move already under way would be measured instead.
    paper.getAnimations().forEach((a) => a.cancel());
    const to = paper.getBoundingClientRect();
    const small = {
      transformOrigin: '0 0', opacity: 0.2,
      transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
    };
    const full = { transformOrigin: '0 0', opacity: 1, transform: 'translate(0px, 0px) scale(1, 1)' };
    paper.animate(closing ? [full, small] : [small, full],
      { duration: closing ? 260 : 420, easing: MOTION.ease, fill: closing ? 'forwards' : 'none' });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      aria-labelledby="room-sheet-title"
      transitionDuration={still ? 0 : { enter: 220, exit: 260 }}
      TransitionProps={{ onEnter: (node) => travel(node, false), onExit: (node) => travel(node, true) }}
      sx={{ '& .MuiDialog-container': { alignItems: { xs: 'flex-end', sm: 'center' } } }}
      slotProps={{ backdrop: { sx: { bgcolor: 'rgba(8, 12, 10, 0.68)', backdropFilter: 'blur(3px)' } } }}
      PaperProps={{ sx: {
        m: { xs: 0, sm: 4 }, width: { xs: '100%', sm: 560 }, maxWidth: { xs: '100%', sm: 'calc(100% - 64px)' },
        maxHeight: { xs: '90dvh', sm: 'calc(100% - 64px)' }, overflowX: 'hidden',
        bgcolor: PALETTE.wall, backgroundImage: 'none', color: PALETTE.plaster,
        borderRadius: { xs: '20px 20px 0 0', sm: '20px' },
      } }}
    >
      {last.current}
    </Dialog>
  );
};

export default DetailDialog;
