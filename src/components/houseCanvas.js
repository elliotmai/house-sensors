/**
 * Paints the house cutaway. Fills, gradients and straight lines only: no
 * shadowBlur and no ctx.filter, both of which freeze iPhone Safari. The page
 * calls this when the data or the size changes, never on a timer, so it costs
 * nothing while idle. The text (room names, temperatures) is HTML on top, not
 * canvas text, so it stays selectable and readable by assistive tech.
 */

import { NIGHT } from '../config/theme.js';

// Palette from the approved house-sensors-v4 mockup, now shared by the whole app.
export const PALETTE = NIGHT;

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** Rounded-rectangle path (ctx.roundRect is missing on older iOS Safari). */
const rr = (ctx, x, y, w, h, r) => {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
};

/** The room's temperature, strongest on the right: the words sit on the left, where it stays dark. */
const glow = (ctx, x, y, w, h, color, alpha) => {
  const g = ctx.createLinearGradient(x, y, x + w, y + h * 0.4);
  g.addColorStop(0, rgba(color, alpha * 0.25));
  g.addColorStop(0.5, rgba(color, alpha * 0.45));
  g.addColorStop(1, rgba(color, alpha));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
};

/** A small snowflake at the right edge of a cold room. */
const frostCorners = (ctx, x, y, w, h) => {
  const arm = Math.min(w, h) * 0.07;
  // Mid-right only: the left side carries the room name and text.
  const corners = [[x + w - 14, y + h / 2]];
  ctx.strokeStyle = rgba(PALETTE.frost, 0.7);
  ctx.lineWidth = 1;
  corners.forEach(([cx, cy]) => {
    ctx.beginPath();
    ctx.moveTo(cx - arm, cy); ctx.lineTo(cx + arm, cy);
    ctx.moveTo(cx, cy - arm); ctx.lineTo(cx, cy + arm);
    ctx.moveTo(cx - arm * 0.7, cy - arm * 0.7); ctx.lineTo(cx + arm * 0.7, cy + arm * 0.7);
    ctx.moveTo(cx - arm * 0.7, cy + arm * 0.7); ctx.lineTo(cx + arm * 0.7, cy - arm * 0.7);
    ctx.stroke();
  });
};

/** Diagonal hatching for a room with no signal. */
const hatch = (ctx, x, y, w, h) => {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = rgba(PALETTE.plaster, 0.16);
  ctx.lineWidth = 1;
  const step = 10;
  ctx.beginPath();
  for (let i = -h; i < w + h; i += step) {
    ctx.moveTo(x + i, y + h);
    ctx.lineTo(x + i + h, y);
  }
  ctx.stroke();
  ctx.restore();
};

const drawRoom = (ctx, box, W, H) => {
  const x = box.left * W + 2.5;
  const y = box.top * H + 2.5;
  const w = box.width * W - 5;
  const h = box.height * H - 5;
  ctx.save();
  rr(ctx, x, y, w, h, 10);
  ctx.clip();
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(x, y, w, h);
  if (box.tone === 'none') {
    hatch(ctx, x, y, w, h);
  } else if (box.tone === 'cold') {
    glow(ctx, x, y, w, h, PALETTE.frost, 0.16 + 0.3 * box.strength);
    frostCorners(ctx, x, y, w, h);
  } else if (box.tone === 'warm') {
    glow(ctx, x, y, w, h, PALETTE.ember, 0.18 + 0.4 * box.strength);
  } else {
    glow(ctx, x, y, w, h, PALETTE.frost, 0.07);
  }
  ctx.restore();
  ctx.strokeStyle = rgba(PALETTE.plaster, 0.4);
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 10);
  ctx.stroke();
};

const drawSky = (ctx, sky, W, H, cloudy) => {
  const x = sky.left * W;
  const y = sky.top * H;
  const w = sky.width * W;
  const h = sky.height * H;
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, rgba(PALETTE.frost, 0.04));
  g.addColorStop(1, rgba(PALETTE.ember, cloudy ? 0.24 : 0.16));
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.plaster, 0.45);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Clouds are fixed shapes; only their count follows the forecast.
  const clouds = cloudy ? [[0.2, 0.55, 0.22], [0.55, 0.4, 0.3], [0.82, 0.6, 0.18]] : [[0.3, 0.6, 0.16]];
  ctx.fillStyle = rgba(PALETTE.plaster, 0.14);
  clouds.forEach(([cx, cy, cw]) => {
    ctx.beginPath();
    ctx.ellipse(x + cx * w, y + cy * h, cw * w, h * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  });
};

const drawPool = (ctx, box, W, H, tone) => {
  const x = box.left * W;
  const y = box.top * H;
  const w = box.width * W;
  const h = box.height * H;
  ctx.fillStyle = PALETTE.wall;
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.plaster, 0.5);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // The water: frost when cool, ember-tinted when warm.
  const inset = 8;
  const wx = x + inset;
  const wy = y + inset + h * 0.2;
  const ww = w - inset * 2;
  const wh = h * 0.6;
  const color = tone.tone === 'warm' ? PALETTE.ember : PALETTE.frost;
  const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
  g.addColorStop(0, rgba(color, 0.42));
  g.addColorStop(1, rgba(color, 0.14));
  ctx.fillStyle = g;
  rr(ctx, wx, wy, ww, wh, 10);
  ctx.fill();
  // Three static ripple lines.
  ctx.strokeStyle = rgba(PALETTE.plaster, 0.22);
  ctx.lineWidth = 1;
  [0.3, 0.55, 0.8].forEach((f) => {
    const ry = wy + wh * f;
    ctx.beginPath();
    for (let i = 0; i <= 8; i += 1) {
      const px = wx + (ww * i) / 8;
      const py = ry + (i % 2 ? -3 : 3);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  });
};

/**
 * Paint the scene. `scene`:
 *   { sky: { ...box, cloudy } | null, rooms: [{ left, top, width, height, tone, strength }],
 *     pool: ({ ...box, tone, strength }) | null }
 * Boxes are fractions of W and H. `dpr` scales the backing store.
 */
export const drawHouse = (ctx, W, H, dpr, scene) => {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (scene.sky) drawSky(ctx, scene.sky, W, H, scene.sky.cloudy);
  scene.rooms.forEach((room) => drawRoom(ctx, room, W, H));
  if (scene.pool) drawPool(ctx, scene.pool, W, H, scene.pool);
};
