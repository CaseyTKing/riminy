/* ==========================================================================
   draw.js: little painting helpers shared by the scenes.

   Everything here paints into a source canvas in units (see ascii.js).
   Remember the rule of the renderer: brightness becomes character
   density. Full-strength colour turns into dense '@#%', a faint wash
   turns into a scatter of '.:'. So soft gradients and low alpha are how
   you get delicate, airy texture, and bright cores read as solid shapes.
   ========================================================================== */

import { rgba } from './util.js';

const TAU = Math.PI * 2;

/* A soft round glow that fades to nothing at radius r. */
export function glow(ctx, x, y, r, color, a = 1) {
  if (r <= 0 || a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(0.35, rgba(color, a * 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/* A filled circle. */
export function dot(ctx, x, y, r, color, a = 1) {
  ctx.globalAlpha = a;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/* A heart centred at (x, y), `s` units across. */
export function heart(ctx, x, y, s, color, a = 1) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(x, y);
  ctx.scale(s / 2, s / 2);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0.85);
  ctx.bezierCurveTo(-1.25, 0, -1.05, -1.05, -0.5, -0.95);
  ctx.bezierCurveTo(-0.15, -0.9, 0, -0.6, 0, -0.45);
  ctx.bezierCurveTo(0, -0.6, 0.15, -0.9, 0.5, -0.95);
  ctx.bezierCurveTo(1.05, -1.05, 1.25, 0, 0, 0.85);
  ctx.fill();
  ctx.restore();
}

/* A curved stroke from (x0, y0) to (x1, y1) bending through (cx, cy). */
export function curve(ctx, x0, y0, cx, cy, x1, y1, width, color, a = 1) {
  ctx.globalAlpha = a;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/* A slender leaf, attached at (x, y), pointing at `angle`, bent by `bend`. */
export function leaf(ctx, x, y, angle, len, width, color, a = 1, bend = 0.25) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -width - len * bend, len, -len * bend * 1.6);
  ctx.quadraticCurveTo(len * 0.5, width - len * bend * 0.4, 0, 0);
  ctx.fill();
  ctx.restore();
}

/* A star lily: `n` pointed petals with a pale throat and a few stamens.
   open: 0 = closed bud, 1 = fully open. Petals are a gradient from the
   pale centre to the bright tip, which the renderer turns into dense
   characters at the tips and lighter ones in the throat. */
export function lily(ctx, x, y, r, rot, open, color, throat, a = 1, n = 6) {
  if (open <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = a;
  const len = r * (0.35 + 0.65 * open);
  const half = (Math.PI / n) * (0.3 + 0.65 * open); // petal half-width (angle)
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, len);
  grad.addColorStop(0, throat);
  grad.addColorStop(0.45, color);
  grad.addColorStop(1, color);
  ctx.fillStyle = grad;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU;
    const curl = Math.sin(ang * 2 + rot) * 0.06; // tips curl a little unevenly
    ctx.beginPath();
    ctx.moveTo(0, 0);
    // Full in the middle, drawn to a fine point at the tip.
    ctx.bezierCurveTo(
      Math.cos(ang - half) * len * 0.5, Math.sin(ang - half) * len * 0.5,
      Math.cos(ang + curl - half * 0.5) * len * 0.85, Math.sin(ang + curl - half * 0.5) * len * 0.85,
      Math.cos(ang + curl) * len, Math.sin(ang + curl) * len);
    ctx.bezierCurveTo(
      Math.cos(ang + curl + half * 0.5) * len * 0.85, Math.sin(ang + curl + half * 0.5) * len * 0.85,
      Math.cos(ang + half) * len * 0.5, Math.sin(ang + half) * len * 0.5,
      0, 0);
    ctx.fill();
  }
  // Stamens: fine lines with bright tips.
  if (open > 0.6) {
    const k = (open - 0.6) / 0.4;
    ctx.strokeStyle = throat;
    ctx.lineWidth = 0.35;
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * TAU + 0.4;
      const sx = Math.cos(ang) * len * 0.5 * k, sy = Math.sin(ang) * len * 0.5 * k;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.fillStyle = '#FFE3A1';
      ctx.fillRect(sx - 0.35, sy - 0.35, 0.7, 0.7);
    }
  }
  ctx.restore();
}

/* A five-petal blossom (round petals), for the white flowers. */
export function blossom(ctx, x, y, r, rot, open, color, centre, a = 1) {
  if (open <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = a;
  const pr = r * 0.48 * (0.4 + 0.6 * open);
  const d = r * 0.5 * open;
  ctx.fillStyle = color;
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(ang) * d, Math.sin(ang) * d, pr, pr * 0.8, ang, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = centre;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.22, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/* Simple spark/particle list helper used by several scenes. */
export class Sparks {
  constructor(max = 500) {
    this.list = [];
    this.max = max;
  }
  add(p) {
    // p: { x, y, vx, vy, life, max, size, color, drag?, g?, kind? ('dot'|'heart'|'glow') }
    p.age = 0;
    this.list.push(p);
    if (this.list.length > this.max) this.list.shift();
  }
  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vy += (p.g || 0) * dt;
      const drag = Math.exp(-(p.drag ?? 1.5) * dt);
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }
  draw(ctx) {
    for (const p of this.list) {
      const k = p.age / p.life;
      const a = (p.alpha ?? 1) * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
      if (p.kind === 'heart') heart(ctx, p.x, p.y, p.size, p.color, a);
      else if (p.kind === 'glow') glow(ctx, p.x, p.y, p.size, p.color, a);
      else dot(ctx, p.x, p.y, p.size, p.color, a);
    }
  }
}

/* A rose seen from above: rings of rounded petals, darker towards the
   heart, with a dark spiral that reads as the folded centre.
   open: 0 = a tight bud, 1 = in full bloom. */
export function rose(ctx, x, y, r, rot, open, color, dark, a = 1) {
  if (open <= 0.01 || r <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = a;
  const rings = [
    { n: 5, d: 0.62, pr: 0.46, c: color },
    { n: 5, d: 0.4, pr: 0.4, c: color, off: 0.6 },
    { n: 4, d: 0.2, pr: 0.32, c: dark, off: 0.2 },
  ];
  rings.forEach((ring, k) => {
    // Outer rings open last; a bud is just the inner rings.
    const o = clamp01((open - (2 - k) * 0.2) / 0.6);
    const reach = r * ring.d * (0.35 + 0.65 * open);
    ctx.fillStyle = ring.c;
    for (let i = 0; i < ring.n; i++) {
      const ang = (i / ring.n) * TAU + (ring.off || 0);
      ctx.beginPath();
      ctx.ellipse(Math.cos(ang) * reach, Math.sin(ang) * reach, r * ring.pr * (0.5 + 0.5 * Math.max(o, open * 0.6)), r * ring.pr * 0.75, ang, 0, TAU);
      ctx.fill();
    }
  });
  // The folded heart: a dark spiral.
  ctx.strokeStyle = '#2A0612';
  ctx.lineWidth = Math.max(0.3, r * 0.07);
  ctx.beginPath();
  for (let t = 0; t <= 1; t += 0.05) {
    const ang = t * TAU * 1.6;
    const rr = r * 0.5 * t * (0.5 + 0.5 * open);
    const px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
    t ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/* Stroke the first `t` (0..1) of a polyline [{x, y}, ...]: for lines that
   draw themselves in (vines climbing, constellations, outlines). */
export function partial(ctx, pts, t) {
  if (t <= 0 || pts.length < 2) return;
  const n = (pts.length - 1) * Math.min(1, t);
  const whole = Math.floor(n);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= whole; i++) ctx.lineTo(pts[i].x, pts[i].y);
  if (whole < pts.length - 1) {
    const f = n - whole, p = pts[whole], q = pts[whole + 1];
    ctx.lineTo(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f);
  }
  ctx.stroke();
}

/* The point a fraction t of the way along a polyline. */
export function along(pts, t) {
  const n = (pts.length - 1) * Math.max(0, Math.min(1, t));
  const i = Math.min(pts.length - 2, Math.floor(n));
  const f = n - i, p = pts[i], q = pts[i + 1];
  return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, ang: Math.atan2(q.y - p.y, q.x - p.x) };
}
