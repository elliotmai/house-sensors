import { C, RADIUS, SHADOW } from '../config/theme.js';

/** One look for every full-size chart: quiet grid, readable labels, a light tooltip, the comfort range shaded. */
export const CHART = {
  grid: { stroke: C.line, vertical: false },
  axis: { tick: { fontSize: 12, fill: C.mute }, tickLine: false, axisLine: false },
  tooltip: {
    contentStyle: { backgroundColor: C.surface, border: `1px solid ${C.line}`, borderRadius: RADIUS.control, boxShadow: SHADOW.lift, fontSize: 13, color: C.ink },
    labelStyle: { fontWeight: 600, marginBottom: 4 },
  },
  band: { fill: C.accent, fillOpacity: 0.1, stroke: C.accent, strokeOpacity: 0.45, strokeDasharray: '4 4' },
};
