/**
 * Paints the house cutaway. Fills, gradients and straight lines only: no
 * shadowBlur and no ctx.filter, both of which freeze iPhone Safari. The page
 * calls this when the data or the size changes, never on a timer, so it costs
 * nothing while idle. The text (room names, temperatures) is HTML on top, not
 * canvas text, so it stays selectable and readable by assistive tech.
 */

import { C, HATCH_LINE, NIGHT, tileFor } from '../config/theme.js';

// The dark set, for the closer view and its history line.
export const PALETTE = NIGHT;

const TONE_STATE = { cold: 'low', warm: 'high', ok: 'ok', none: 'unknown' };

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

/** Diagonal hatching for a room with no signal. */
const hatch = (ctx, x, y, w, h) => {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = HATCH_LINE;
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
  // The same fill as the sensor card for this temperature.
  ctx.fillStyle = tileFor(TONE_STATE[box.tone], box.strength).fill;
  ctx.fillRect(x, y, w, h);
  if (box.tone === 'none') hatch(ctx, x, y, w, h);
  ctx.restore();
};

const drawSky = (ctx, sky, W, H, cloudy) => {
  const x = sky.left * W;
  const y = sky.top * H;
  const w = sky.width * W;
  const h = sky.height * H;
  ctx.fillStyle = C.page;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  // Clouds are fixed shapes; only their count follows the forecast.
  const clouds = cloudy ? [[0.2, 0.55, 0.22], [0.55, 0.4, 0.3], [0.82, 0.6, 0.18]] : [[0.3, 0.6, 0.16]];
  ctx.fillStyle = 'rgba(28, 48, 40, 0.08)';
  clouds.forEach(([cx, cy, cw]) => {
    ctx.beginPath();
    ctx.ellipse(x + cx * w, y + cy * h, cw * w, h * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  });
};

const drawPool = (ctx, box, W, H) => {
  ctx.fillStyle = tileFor(TONE_STATE[box.tone], box.strength).fill;
  rr(ctx, box.left * W, box.top * H, box.width * W, box.height * H, 14);
  ctx.fill();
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
  if (scene.pool) drawPool(ctx, scene.pool, W, H);
};
