/* ==========================================================================
   cat.js: the guide.

   A ginger cat that walks along the bottom of the screen. When you move
   to another scene it trots off the edge in the direction of travel,
   reappears from the opposite edge and settles back at its resting spot.

   The cat is painted as shapes (body, head, legs, tail) and rendered as
   ASCII like everything else. Its pose is a set of numbers that blend
   smoothly between "walking" and "sitting", so it eases down into a sit
   instead of snapping between drawings. Legs swing with distance walked,
   not with time, so the feet never look like they slide.
   ========================================================================== */

import { rand, lerp, clamp, easeInOutCubic, reducedMotion } from './util.js';
import { glow, Sparks } from './draw.js';

const FUR_TOP = '#FFD2A6';
const FUR = '#F3A066';
const FUR_DARK = '#C9713F';
const EYE = '#A6F59A'; // glowing green eyes
const NOSE = '#FF9DB8';
const STRIPE = '#1A0C05'; // near black: shows as a gap between characters
const HEARTS = ['#FF8FBF', '#FFB3D1', '#FF6FA8'];

/* Two poses, in units, for a cat of scale 1 facing right, paws at y = 0.
   Every number is blended between the two while it sits down. */
const WALK = {
  bodyX: 0, bodyY: -6.2, bodyRX: 6.6, bodyRY: 2.8, bodyTilt: 0,
  headX: 7.2, headY: -8.6, headR: 3.0,
  hipY: -5, frontX: 4.6, backX: -4.4, legLen: 5.2,
  tailX: -6.4, tailY: -6.6, tailTipX: -10.5, tailTipY: -12.5,
  haunch: 0,
};
const SIT = {
  bodyX: -0.6, bodyY: -6, bodyRX: 3.9, bodyRY: 4.9, bodyTilt: -0.18,
  headX: 1.1, headY: -12.2, headR: 3.1,
  hipY: -6, frontX: 1.8, backX: -1.4, legLen: 6,
  tailX: -3.6, tailY: -1, tailTipX: 5.5, tailTipY: -0.6,
  haunch: 1,
};

export class Cat {
  constructor() {
    this.W = 120;
    this.H = 80;
    this.x = -30; // centre of the cat, in units
    this.state = 'hidden'; // hidden | walking | sitting
    this.dir = 1;
    this.stride = 0;
    this.sit = 0; // 0 = walking pose, 1 = sitting pose (blended)
    this.alpha = 1;
    this.blink = 0;
    this.blinkTimer = rand(2, 5);
    this.time = 0;
    this.route = [];
    this.hearts = new Sparks(60);
  }

  get k() {
    return clamp(this.W / 125, 0.95, 1.75); // size: a bit larger on big screens
  }
  get ground() {
    return this.H - 2.5;
  }
  restX() {
    return Math.max(10 * this.k, this.W * 0.07);
  }

  resize(W, H) {
    this.W = W;
    this.H = H;
    if (this.state === 'sitting') this.x = this.restX();
  }

  /* First appearance: walk in from the left edge to the resting spot. */
  enter() {
    this.dir = 1;
    this.x = -14 * this.k;
    this.route = [{ x: this.restX() }];
    this.state = 'walking';
    if (reducedMotion()) this._teleport();
  }

  /* Between scenes: off one edge, wrap round, back to the resting spot. */
  travel(dir) {
    this.dir = dir;
    if (reducedMotion()) return this._teleport();
    const off = 16 * this.k;
    this.route = dir > 0
      ? [{ x: this.W + off }, { x: -off, wrap: true }, { x: this.restX() }]
      : [{ x: -off }, { x: this.W + off, wrap: true }, { x: this.restX() }];
    this.state = 'walking';
  }

  _teleport() {
    this.route = [];
    this.state = 'sitting';
    this.sit = 1;
    this.x = this.restX();
    this.alpha = 0;
  }

  /* Is (x, y) in units on the cat? */
  hit(x, y) {
    if (this.state === 'hidden') return false;
    const k = this.k;
    const w = lerp(11, 6, this.sit) * k;
    return Math.abs(x - this.x) < w && y > this.ground - 16 * k && y < this.ground + 1;
  }

  /* Pet the cat: hearts float up. */
  poke() {
    const k = this.k;
    const p = this.pose();
    const hx = this.x + p.headX * k * this.dir;
    for (let i = 0; i < 6; i++) {
      this.hearts.add({
        kind: 'heart', x: hx + rand(-3, 3), y: this.ground + p.headY * k - 3,
        vx: rand(-4, 4), vy: rand(-14, -8), drag: 1.2, life: rand(1.3, 2),
        size: rand(1.8, 3), color: HEARTS[i % 3],
      });
    }
  }

  pose() {
    const t = easeInOutCubic(this.sit);
    const p = {};
    for (const key in WALK) p[key] = lerp(WALK[key], SIT[key], t);
    return p;
  }

  update(dt) {
    this.time += dt;
    if (this.alpha < 1) this.alpha = Math.min(1, this.alpha + dt * 2.5);

    if (this.state === 'walking') {
      const target = this.route[0];
      if (!target) {
        this.state = 'sitting';
      } else if (target.wrap) {
        this.x = target.x;
        this.route.shift();
      } else {
        const remaining = target.x - this.x;
        const finalLeg = this.route.length === 1;
        const cruise = Math.max(70, this.W * 0.85); // units per second
        let speed = cruise;
        // Ease into the stop instead of braking hard.
        if (finalLeg) speed = Math.max(9, Math.min(cruise, Math.abs(remaining) * 3));
        const step = Math.sign(remaining) * Math.min(Math.abs(remaining), speed * dt);
        this.x += step;
        this.stride += Math.abs(step);
        this.dir = Math.sign(remaining) || this.dir;
        if (Math.abs(remaining) < 0.05) {
          this.x = target.x;
          this.route.shift();
          if (!this.route.length) this.state = 'sitting';
        }
      }
    }
    // Blend the pose: sit down over ~0.45s, stand up faster.
    const wantSit = this.state === 'sitting' ? 1 : 0;
    this.sit = clamp(this.sit + (wantSit ? dt / 0.45 : -dt / 0.2), 0, 1);

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blink = 0.16;
      this.blinkTimer = rand(2.5, 6);
    }
    this.blink = Math.max(0, this.blink - dt);
    this.hearts.update(dt);
  }

  /** @param {CanvasRenderingContext2D} ctx  source canvas, in units */
  draw(ctx) {
    if (this.state === 'hidden') {
      this.hearts.draw(ctx);
      return;
    }
    const k = this.k;
    const p = this.pose();
    const walking = 1 - this.sit;
    const phase = (this.stride / (7 * k)) * Math.PI;
    const bob = walking * Math.abs(Math.sin(phase)) * 0.45;

    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(this.x, this.ground - bob * k);
    ctx.scale(this.dir * k, k);

    // A dark pool behind the cat hides the grass there, so its outline
    // reads cleanly; then a faint warm glow on the ground.
    ctx.save();
    ctx.scale(1, 0.75);
    glow(ctx, 1, -9, 15, '#000000', 0.9);
    ctx.restore();
    glow(ctx, 0, 0, 12, FUR_DARK, 0.15);

    // Tail: sways while walking, curls round the paws while sitting.
    const sway = Math.sin(this.time * (walking ? 6 : 1.7)) * (walking ? 1.2 : 0.6);
    ctx.strokeStyle = FUR;
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(p.tailX, p.tailY);
    ctx.quadraticCurveTo(
      lerp(p.tailX - 4, p.tailX - 1, this.sit), lerp(p.tailY - 1, p.tailY + 1.5, this.sit),
      p.tailTipX + sway * (1 - this.sit * 0.5), p.tailTipY + sway * 0.4 * this.sit);
    ctx.stroke();

    // Legs: thick strokes. The far pair is darker so the legs read as 3D.
    const leg = (hx, offset, color) => {
      const swing = walking * Math.sin(phase + offset) * 0.55;
      const len = p.legLen;
      const kx = hx + Math.sin(swing) * len * 0.5;
      const ky = p.hipY + len * 0.55;
      const fx = hx + Math.sin(swing) * len;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(hx, p.hipY);
      ctx.quadraticCurveTo(kx, ky, fx, 0);
      ctx.stroke();
    };
    leg(p.backX + 0.8, Math.PI, FUR_DARK);
    leg(p.frontX - 0.8, 0, FUR_DARK);

    // Body, lit from above.
    const bodyGrad = ctx.createLinearGradient(0, p.bodyY - p.bodyRY, 0, p.bodyY + p.bodyRY);
    bodyGrad.addColorStop(0, FUR_TOP);
    bodyGrad.addColorStop(1, FUR);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(p.bodyX, p.bodyY, p.bodyRX, p.bodyRY, p.bodyTilt, 0, Math.PI * 2);
    ctx.fill();
    // Tabby stripes: dark gaps across the back, so the body has texture
    // instead of being one solid block of characters.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(p.bodyX, p.bodyY, p.bodyRX, p.bodyRY, p.bodyTilt, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = STRIPE;
    ctx.lineWidth = 0.75;
    for (let i = -2; i <= 2; i++) {
      const sx = p.bodyX + i * p.bodyRX * 0.36;
      ctx.beginPath();
      ctx.moveTo(sx + 0.8, p.bodyY - p.bodyRY - 0.5);
      ctx.quadraticCurveTo(sx - 0.4, p.bodyY - p.bodyRY * 0.2, sx + 0.3, p.bodyY + p.bodyRY * 0.25);
      ctx.stroke();
    }
    ctx.restore();

    // Haunch, only when sitting.
    if (p.haunch > 0.05) {
      ctx.globalAlpha = this.alpha * p.haunch;
      ctx.fillStyle = FUR;
      ctx.beginPath();
      ctx.ellipse(-1.8, -2.4, 3.6, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = this.alpha;
    }

    leg(p.backX, 0, FUR);
    leg(p.frontX, Math.PI, FUR);

    // Head and ears.
    const hx = p.headX, hy = p.headY, r = p.headR;
    // A dark rim round the head (and ears) separates it from the body.
    const earPath = (side, grow) => {
      ctx.beginPath();
      ctx.moveTo(hx + side * (r * 0.95 + grow), hy - r * 0.35);
      ctx.lineTo(hx + side * r * 0.75, hy - r * 1.75 - grow * 1.5);
      ctx.lineTo(hx + side * (r * 0.1 - grow), hy - r * 0.85);
      ctx.closePath();
    };
    ctx.fillStyle = STRIPE;
    ctx.beginPath();
    ctx.ellipse(hx, hy, r * 1.08 + 0.7, r + 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [-1, 1]) { earPath(side, 0.6); ctx.fill(); }
    ctx.fillStyle = FUR;
    for (const side of [-1, 1]) { earPath(side, 0); ctx.fill(); }
    ctx.fillStyle = NOSE; // inner ear
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(hx + side * r * 0.72, hy - r * 0.6);
      ctx.lineTo(hx + side * r * 0.72, hy - r * 1.35);
      ctx.lineTo(hx + side * r * 0.35, hy - r * 0.8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = FUR_TOP;
    ctx.beginPath();
    ctx.ellipse(hx, hy, r * 1.08, r, 0, 0, Math.PI * 2);
    ctx.fill();

    // Face. Eyes glow, and close for a blink.
    const open = this.blink > 0 ? 0.15 : 1;
    ctx.fillStyle = STRIPE;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(hx + side * r * 0.42 + 0.3, hy - 0.2, 1.05, 1.25, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = EYE;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(hx + side * r * 0.42 + 0.3, hy - 0.2, 0.62, 0.85 * open, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = NOSE;
    ctx.fillRect(hx + 0.05, hy + 0.9, 0.7, 0.6);
    ctx.restore();

    this.hearts.draw(ctx);
  }
}
