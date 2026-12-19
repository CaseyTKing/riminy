/* ==========================================================================
   The letter: the backdrop behind the final letter.

   Glowing hearts drift slowly upwards through soft motes of light, in
   the pinks and lilacs of the journey's last scenes. The letter itself
   is a page element (see index.html, #letter); this only paints behind
   it. Tapping the dark sends up a little cluster of hearts.
   ========================================================================== */

import { rand, pick, clamp, seeded, reducedMotion, rise } from '../core/util.js';
import { glow, dot, heart, Sparks } from '../core/draw.js';

const PINKS = ['#FF6FA8', '#FF9CC4', '#E08CFF', '#FFB3D1', '#C9A8FF'];

export default function createLetter(api) {
  let W = 120, H = 80, time = 0, age = 99, S = 1;
  let hearts = [], motes = [];
  const sparks = new Sparks(120);
  const calm = () => (reducedMotion() ? 0.25 : 1);

  function spawnHeart(anywhere) {
    return {
      x: rand(0, W),
      y: anywhere ? rand(0, H) : H + rand(2, 10),
      s: rand(7, 13) * S,
      vy: -rand(2, 5) * S,
      sway: rand(0.5, 2),
      p: rand(0, 6),
      c: pick(PINKS),
      a: rand(0.45, 0.9),
    };
  }

  function layout() {
    S = clamp(Math.min(W / 200, H / 130), 0.75, 1.3);
    hearts = Array.from({ length: Math.round(W * 0.05) }, () => spawnHeart(true));
    const rng = seeded(5);
    motes = Array.from({ length: Math.round(W * H * 0.006) }, () => ({ x: rng() * W, y: rng() * H, r: 0.4 + rng() * 0.3, p: rng() * 6, c: PINKS[Math.floor(rng() * PINKS.length)] }));
  }

  return {
    id: 'letter',
    label: 'The final letter, with glowing hearts drifting behind it.',
    track: 'letter',
    accent: '#FF8FBF',

    resize(w, h) {
      W = w;
      H = h;
      layout();
    },

    enter() {
      age = 0;
    },

    update(dt) {
      time += dt;
      age += dt;
      for (const h of hearts) {
        h.y += h.vy * dt * calm();
        h.x += Math.sin(time * 0.6 + h.p) * h.sway * dt * calm();
        if (h.y < -6) Object.assign(h, spawnHeart(false));
      }
      sparks.update(dt);
    },

    draw(ctx) {
      // A soft rosy glow in the middle (faint, so it doesn't turn into rings).
      glow(ctx, W / 2, H * 0.5, Math.max(W, H) * 0.45, '#FF6FA8', 0.1 * rise(age, 0, 2));
      for (const m of motes) {
        const on = rise(age, (m.p % 1) * 1.5, 1);
        dot(ctx, m.x, m.y, m.r, m.c, (0.25 + 0.25 * Math.sin(time * 1.2 + m.p)) * on);
      }
      for (const h of hearts) {
        const on = rise(age, 0.3 + (h.p % 1) * 1.2, 1.2);
        if (on <= 0) continue;
        const beat = 1 + 0.06 * Math.sin(time * 3 + h.p);
        heart(ctx, h.x, h.y, h.s * beat, h.c, h.a * on);
      }
      sparks.draw(ctx);
    },

    tap(x, y) {
      for (let i = 0; i < 8; i++) sparks.add({ kind: 'heart', x, y, vx: rand(-8, 8), vy: rand(-12, -2), drag: 1.5, life: 1.6, size: rand(1.2, 2), color: pick(PINKS) });
    },

    cursor: () => 'default',
    secretSpot: () => null,
  };
}
