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
  mute: '#59625D',        // secondary text, over 5.5:1 on white and on the page
  faint: '#c7c7cc',       // disabled controls and dividers only (not text)
  line: 'rgba(0, 0, 0, 0.08)',
  chrome: '#141A17',      // top bar, side rail, bottom tabs (same as NIGHT.night)
  surface: '#ffffff',
  page: '#F1F4F2',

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
  coolTint: '#E2F1EC',    // solid tint behind a cold sensor
  warmTint: '#FBE8DF',    // solid tint behind a warm sensor and warnings
};

/** The dark set: menus, Home's top section, the house map and its room sheet. */
export const NIGHT = {
  deep: '#0E1311',        // wells, such as behind the map
  night: '#141A17',
  wall: '#1E2723',
  wall2: '#26302B',
  plaster: '#EFE8DA',     // main text, 14:1 on night
  mute: '#A9B5AE',        // secondary text, 8:1 on night
  ember: '#F0703F',       // warm
  frost: '#8FD9C4',       // cold
  line: 'rgba(239, 232, 218, 0.14)',
  hover: 'rgba(239, 232, 218, 0.07)',
};

/** Type: Archivo (a little wide) for headlines and readings, Inter for the rest. */
export const FONT = {
  display: "'Archivo', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
};
export const TYPE = {
  headline: { fontFamily: FONT.display, fontStretch: '112%', fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.08, textWrap: 'balance' },
  title: { fontFamily: FONT.display, fontStretch: '108%', fontWeight: 650, letterSpacing: '-0.015em', lineHeight: 1.2 },
  number: { fontFamily: FONT.display, fontStretch: '108%', fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1, fontVariantNumeric: 'tabular-nums' },
};

/** Space between and inside things, in pixels. */
export const SPACE = { xs: '4px', sm: '8px', md: '16px', lg: '24px', xl: '40px', xxl: '64px' };

/** Corners: small controls, cards, large panels, pills. */
export const RADIUS = { control: '10px', card: '16px', panel: '20px', pill: '999px' };

/** Depth: a resting card, and one that is lifted (hover, drag). */
export const SHADOW = {
  rest: '0 1px 2px rgba(20, 40, 32, 0.06), 0 6px 18px -10px rgba(20, 40, 32, 0.18)',
  lift: '0 2px 4px rgba(20, 40, 32, 0.08), 0 16px 32px -14px rgba(20, 40, 32, 0.32)',
};

/**
 * Motion timing. fast: hover and press. base: things that change in place.
 * slow: things that arrive. `pulse` is the loading shimmer (hs-pulse in index.css).
 * index.css switches all of it off for people who ask for less motion.
 */
export const MOTION = {
  fast: '140ms',
  base: '240ms',
  slow: '480ms',
  ease: 'cubic-bezier(0.2, 0, 0, 1)',
  pulse: 'hs-pulse 1.6s ease-in-out infinite',
};

/** Default colours for new sensors: green, red, rust, teal, olive, brown, ember, sage. No blue, purple or gold. */
export const SENSOR_COLORS = [
  '#1E6B52', '#B3261E', '#9A3412', '#2F6F66',
  '#6B7F3A', '#8C5A3C', '#C2572E', '#4E6B5C',
];

/**
 * Text colour that reads best on a sensor's own colour: white or the ink colour,
 * whichever has the higher contrast. Falls back to ink for anything that is not
 * a #rrggbb value.
 */
export const inkOn = (hex) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return C.ink;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const withWhite = 1.05 / (lum + 0.05);
  const withInk = (lum + 0.05) / (0.0116 + 0.05); // ink #1c1c1e has luminance ~0.0116
  return withWhite >= withInk ? '#ffffff' : C.ink;
};

/**
 * MUI component defaults: every control is at least 44px tall or wide, so the
 * small sizes the screens ask for still meet the touch-target rule.
 */
export const muiComponents = {
  MuiIconButton: { styleOverrides: { sizeSmall: { width: 44, height: 44, padding: 10 } } },
  MuiOutlinedInput: { styleOverrides: { root: { minHeight: 44 }, input: { paddingTop: 12, paddingBottom: 12 } } },
  MuiInputBase: { styleOverrides: { input: { minHeight: 20 } } },
  MuiButton: { styleOverrides: { root: { minHeight: 44 }, sizeSmall: { minHeight: 44 } } },
  MuiSwitch: { styleOverrides: { root: { height: 44 }, switchBase: { top: 3 }, input: { height: 44, top: -3 } } },
  MuiToggleButton: { styleOverrides: { sizeSmall: { minHeight: 44 } } },
};
