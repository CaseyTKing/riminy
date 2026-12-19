/* ==========================================================================
   Intro: her name, gathering out of the dark.

   The one orchestrated "hello" moment. Thousands of motes of light drift
   in from all around, each flying to its own spot in the lettering. They
   arrive left to right, so the name writes itself, and once it's whole a
   slow band of light keeps sweeping across it while faint motes rise
   in the background.

   The name is drawn in an italic serif (painted into a hidden mask to
   find where the motes should land), then rendered as ASCII like
   everything else. "Click anywhere to begin" is real HTML (index.html).
   ========================================================================== */

import { rand, lerp, clamp, noise2, easeOutQuart, smoothstep, reducedMotion, rgba } from '../core/util.js';
import { glow } from '../core/draw.js';

const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const GRADIENT = ['#FF8FBF', '#F7A6D8', '#D9A6FF', '#B5BEFF']; // across the name
const FLIGHT = 2.4; // seconds each mote takes to arrive
const SPREAD = 1.1; // seconds between the first and last letter starting

export default function createIntro(api) {
  let W = 120, H = 80, time = 0;
  let motes = []; // the lettering
  let dust = []; // background motes
  let font = '', textY = 0, textX = 0, textW = 0;

  function layout() {
    const name = api.content.name;
    const m = document.createElement('canvas').getContext('2d');
    m.font = `italic 600 100px ${SERIF}`;
    const w100 = m.measureText(name).width;
    const size = Math.max(10, Math.min((W * 0.8 * 100) / w100, H * 0.3));
    font = `italic 600 ${size}px ${SERIF}`;
    textW = (w100 * size) / 100;
    textX = (W - textW) / 2;
    textY = H * 0.42;

    // Paint the name into a mask at 1 px per unit and collect its pixels.
    const mask = document.createElement('canvas');
    mask.width = Math.ceil(W);
    mask.height = Math.ceil(H);
    const mc = mask.getContext('2d', { willReadFrequently: true });
    mc.font = font;
    mc.textBaseline = 'middle';
    mc.fillStyle = '#fff';
    mc.fillText(name, textX, textY);
    const d = mc.getImageData(0, 0, mask.width, mask.height).data;
    motes = [];
    for (let y = 0; y < mask.height; y += 1) {
      for (let x = 0; x < mask.width; x += 1) {
        if (d[(y * mask.width + x) * 4 + 3] < 110) continue;
        const ang = rand(0, Math.PI * 2);
        const far = rand(0.35, 0.9) * Math.max(W, H);
        motes.push({
          tx: x + 0.5, ty: y + 0.5,
          sx: W / 2 + Math.cos(ang) * far, sy: textY + Math.sin(ang) * far * 0.7,
          delay: ((x - textX) / textW) * SPREAD + rand(0, 0.5),
          seed: rand(0, 100),
          size: rand(0.9, 1.3),
        });
      }
    }
    api.setIntroLineRow?.(clamp((textY + size * 0.62 + 4) / H, 0, 0.95));
  }

  const colorAt = (x) => {
    const t = clamp((x - textX) / textW, 0, 0.999) * (GRADIENT.length - 1);
    return GRADIENT[Math.floor(t + 0.5)];
  };

  return {
    id: 'intro',
    label: `Intro: the name ${api.content.name}, gathering out of points of light.`,
    track: 'intro',
    accent: '#FF8FBF',

    resize(w, h) {
      W = w;
      H = h;
      layout();
      if (!dust.length) {
        dust = Array.from({ length: 70 }, () => ({
          x: rand(0, W), y: rand(0, H), vy: rand(-3, -1), seed: rand(0, 100), r: rand(0.6, 1.5),
          c: GRADIENT[Math.floor(rand(0, GRADIENT.length))],
        }));
      }
    },

    update(dt) {
      time += dt;
      for (const m of dust) {
        m.y += m.vy * dt;
        m.x += noise2(m.seed, time * 0.2) * dt * 3;
        if (m.y < -2) { m.y = H + 2; m.x = rand(0, W); }
      }
    },

    draw(ctx) {
      const reduce = reducedMotion();
      const t = reduce ? 99 : time;

      // Background: rising motes, very faint.
      for (const m of dust) {
        const tw = 0.5 + 0.5 * Math.sin(time * 1.3 + m.seed);
        glow(ctx, m.x, m.y, m.r * 2.2, m.c, 0.18 + tw * 0.25);
      }

      // The motes flying in.
      const done = SPREAD + 0.5 + FLIGHT;
      const solid = reduce ? Math.min(1, time / 0.6) : smoothstep(done - 0.6, done + 0.4, t);
      if (solid < 1) {
        for (const m of motes) {
          const k = clamp((t - m.delay) / FLIGHT, 0, 1);
          const e = easeOutQuart(k);
          // A curling path: noise pushes the mote sideways, less as it lands.
          const wob = (1 - e) * 10;
          const x = lerp(m.sx, m.tx, e) + noise2(m.seed, t * 0.6) * wob;
          const y = lerp(m.sy, m.ty, e) + noise2(m.seed + 31, t * 0.6) * wob;
          const a = (0.15 + 0.85 * e) * (1 - solid);
          ctx.globalAlpha = a;
          ctx.fillStyle = colorAt(m.tx);
          ctx.fillRect(x - m.size / 2, y - m.size / 2, m.size, m.size);
        }
        ctx.globalAlpha = 1;
      }

      // The settled name: gradient lettering, breathing softly.
      if (solid > 0) {
        const breathe = reduce ? 1 : 0.86 + 0.14 * Math.sin(time * 1.2);
        ctx.font = font;
        ctx.textBaseline = 'middle';
        const g = ctx.createLinearGradient(textX, 0, textX + textW, 0);
        GRADIENT.forEach((c, i) => g.addColorStop(i / (GRADIENT.length - 1), c));
        ctx.globalAlpha = solid * breathe;
        ctx.fillStyle = g;
        ctx.fillText(api.content.name, textX, textY);

        // A band of light sweeping across, every few seconds.
        if (!reduce) {
          const cycle = ((time - done) % 4.5) / 4.5;
          const bx = textX - textW * 0.3 + cycle * textW * 1.6;
          const band = ctx.createLinearGradient(bx - 14, 0, bx + 14, 0);
          band.addColorStop(0, rgba('#FFFFFF', 0));
          band.addColorStop(0.5, rgba('#FFFFFF', 0.85));
          band.addColorStop(1, rgba('#FFFFFF', 0));
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = solid;
          ctx.fillStyle = band;
          ctx.fillText(api.content.name, textX, textY);
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.globalAlpha = 1;
      }
    },

    tap() {
      api.begin();
    },
    cursor() {
      return 'pointer';
    },
  };
}
