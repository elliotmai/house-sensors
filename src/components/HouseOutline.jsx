import React, { useId } from 'react';
import { NIGHT } from '../config/theme.js';

/** An empty, hatched house: what Home looks like before there is anything to show. */
const ROOMS = [[40, 92, 88, 66], [136, 92, 88, 66], [232, 92, 88, 66], [40, 166, 136, 58], [184, 166, 136, 58]];

const HouseOutline = () => {
  const hatch = `hatch${useId().replace(/\W/g, '')}`;
  return (
    <svg viewBox="0 0 360 240" aria-hidden="true" style={{ display: 'block', width: '100%' }}>
      <defs>
        <pattern id={hatch} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V9" stroke={NIGHT.plaster} strokeOpacity="0.2" strokeWidth="1.5" />
        </pattern>
      </defs>
      <path d="M22 86 180 18 338 86" fill="none" stroke={NIGHT.plaster} strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {ROOMS.map(([x, y, width, height]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width={width} height={height} rx="8" fill={NIGHT.wall} />
          <rect x={x} y={y} width={width} height={height} rx="8" fill={`url(#${hatch})`} stroke={NIGHT.plaster} strokeOpacity="0.35" strokeWidth="1.5" />
        </g>
      ))}
    </svg>
  );
};

export default HouseOutline;
