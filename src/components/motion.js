import { useEffect, useState } from 'react';
import { MOTION } from '../config/theme.js';

/**
 * Home's movement: things arriving and a slow sign of life on rooms that are
 * outside their range (moving readings are in motion.jsx). All of it stands
 * still for people who ask for less motion; the keyframes are in index.css.
 */

const MOVING = '@media (prefers-reduced-motion: no-preference)';

/** sx: rise and fade in, `i` places after the first. Nothing is left on the element afterwards. */
export const enter = (i = 0) => ({
  [MOVING]: { animation: `hs-rise ${MOTION.slow} ${MOTION.ease} ${Math.min(i, 8) * MOTION.stagger}ms backwards` },
});

/**
 * True just after mounting. For lists that can be rearranged: moving an element
 * would otherwise play its entrance again.
 */
export const useEntering = (ready) => {
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    if (!ready) return undefined;
    const t = setTimeout(() => setEntering(false), 1000);
    return () => clearTimeout(t);
  }, [ready]);
  return entering;
};

/**
 * sx for a room on the map: a soft glow that breathes, low and cool when the
 * room is too cold, high and warm when it is too warm, quicker the further out
 * it is. Comfortable and silent rooms are still.
 */
export const breathe = (tone, strength = 0) => {
  if (tone !== 'cold' && tone !== 'warm') return {};
  const color = tone === 'cold' ? 'rgba(143, 217, 196, 0.26)' : 'rgba(240, 112, 63, 0.3)';
  return {
    isolation: 'isolate',
    '&::after': {
      content: '""', position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none', borderRadius: 'inherit', opacity: 0.35,
      background: `radial-gradient(90% 70% at 50% ${tone === 'cold' ? '100%' : '0%'}, ${color}, transparent 75%)`,
      [MOVING]: { animation: `hs-breathe ${(6 - 2.5 * strength).toFixed(1)}s ease-in-out infinite` },
    },
  };
};

/** sx for a card's state icon: the snowflake turns slowly, the flame flickers. */
export const stateMotion = (state) => {
  if (state === 'low') return { [MOVING]: { animation: 'hs-turn 12s linear infinite' } };
  if (state === 'high') return { transformOrigin: '50% 90%', [MOVING]: { animation: 'hs-flicker 2.4s ease-in-out infinite' } };
  return {};
};

/** sx for something that opens when tapped: it answers the pointer and gives way under a press. */
export const touchable = (tint, ring) => ({
  transition: `background-color ${MOTION.fast} ${MOTION.ease}, box-shadow ${MOTION.fast} ${MOTION.ease}, transform ${MOTION.fast} ${MOTION.ease}`,
  '@media (hover: hover)': { '&:hover': { backgroundColor: tint, ...(ring ? { boxShadow: ring } : {}) } },
  '&:active': { transform: 'scale(0.97)' },
});
