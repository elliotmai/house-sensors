/**
 * Design tokens for the whole app. Use these instead of colour literals.
 *
 * Rules behind the values (Eli): no gold, no blue, no purple. Text must reach
 * 4.5:1 on its background, so the muted grey is darker than a typical "secondary"
 * grey. Urgency is always said in words as well as colour.
 */

export const C = {
  // Ink and surfaces
  ink: '#1c1c1e',
  inkSoft: '#3a3a3c',
  mute: '#6e6e73',        // secondary text, 4.9:1 on white
  faint: '#c7c7cc',       // disabled controls and dividers only (not text)
  line: 'rgba(0, 0, 0, 0.08)',
  chrome: '#f2f2f7',      // top bar, side rail
  surface: '#ffffff',
  page: '#f8f9fa',

  // The one accent: a deep green, used for the active tab, primary buttons and links
  accent: '#1E6B52',      // 6.4:1 with white text
  accentHover: '#164F3C',
  accentSoft: 'rgba(30, 107, 82, 0.08)',

  // Status
  ok: '#1E6B52',          // in range
  cool: '#2F6F66',        // below range ("cold")
  warn: '#9A3412',        // above range ("warm") and cautions, 7:1 on white
  alert: '#B3261E',       // errors and destructive actions, 6.5:1 on white
  warnSoft: 'rgba(154, 52, 18, 0.07)',
  alertSoft: 'rgba(179, 38, 30, 0.07)',
};

/** Default colours for new sensors: green, red, rust, teal, olive, brown, ember, sage. No blue, purple or gold. */
export const SENSOR_COLORS = [
  '#1E6B52', '#B3261E', '#9A3412', '#2F6F66',
  '#6B7F3A', '#8C5A3C', '#C2572E', '#4E6B5C',
];
