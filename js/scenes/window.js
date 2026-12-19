/* ==========================================================================
   Scene 6: the rainy window.

   Indoors at night, looking out through a rainy window at blurred city
   lights. A candle and a steaming mug sit on the sill. On arrival the
   candle is lit, the city lights come on, the rain starts and the glass
   slowly fogs up from the bottom.

   - Move over the glass to draw in the condensation; tap the glass and a
     heart traces itself there. The fog slowly comes back.
   - Raindrops gather on the glass and now and then one runs down,
     clearing a line through the fog.
   - The steam from the mug curls away from the cursor; a moth circles
     the candle. Tap the candle and it flares.
   - Secret: the little envelope leaning against the mug.
   ========================================================================== */

import { rand, pick, lerp, clamp, dist, seeded, noise2, approach, easeOutBack, reducedMotion, rise } from '../core/util.js';
import { glow, dot, Sparks } from '../core/draw.js';

const FRAME = '#8A6450';
const FOG = '#B8B0D8';
const DROP = '#DDE6FF';
const BOKEH = ['#FFB36B', '#FF8A7A', '#8FA8FF', '#9FE8F0', '#FFD27A', '#C9B3FF'];
const FLAME = '#FFC24A';
const WAX = '#F4E6D0';
const MUG = '#8FA8FF';
const STEAM = '#E8E8F4';
const CELL = 2; // fog resolution, units

export default function createWindow(api) {
  const { pointer } = api;
  let W = 120, H = 80, time = 0, age = 99;
  let gx = 10, gy = 5, gw = 100, gh = 50, sill = 60, S = 1;
  let fog = null, fw = 0, fh = 0;
  let lights = [], streaks = [], drops = [], tracers = [], steam = [];
  let candle = { x: 0, flare: 0 }, mug = { x: 0 }, moth = { a: 0 };
  let lastWipe = null;
  let hinted = false;
  const sparks = new Sparks(200);

  const calm = () => (reducedMotion() ? 0.25 : 1);
  const onGlass = (x, y) => x > gx && x < gx + gw && y > gy && y < gy + gh;

  /* ---------- layout ---------- */
  function layout() {
    const portrait = H > W * 1.2;
    gx = W * (portrait ? 0.07 : 0.14);
    gw = W - gx * 2;
    gy = H * (portrait ? 0.08 : 0.07);
    gh = H * (portrait ? 0.56 : 0.66);
    sill = gy + gh + 3;
    S = clamp(Math.min(W / 200, H / 130), 0.6, 1.3);
    candle.x = gx + gw * 0.2;
    mug.x = gx + gw * 0.72;

    fw = Math.ceil(gw / CELL);
    fh = Math.ceil(gh / CELL);
    fog = new Float32Array(fw * fh).fill(1);

    const rng = seeded(4);
    lights = Array.from({ length: Math.round(gw * gh * 0.006) }, () => ({
      x: gx + rng() * gw, y: gy + gh * (0.25 + rng() * 0.75), r: (1.5 + rng() * 5) * S,
      c: BOKEH[Math.floor(rng() * BOKEH.length)], p: rng() * 6, delay: rng() * 1.6,
    }));
    streaks = Array.from({ length: Math.round(gw * 0.5) }, () => ({ x: gx + rng() * gw, y: gy + rng() * gh, v: 50 + rng() * 40, l: 2 + rng() * 3 }));
    drops = [];
  }

  /* ---------- fog ---------- */
  function wipe(x, y, r) {
    const c0 = Math.floor((x - r - gx) / CELL), c1 = Math.ceil((x + r - gx) / CELL);
    const r0 = Math.floor((y - r - gy) / CELL), r1 = Math.ceil((y + r - gy) / CELL);
    for (let j = Math.max(0, r0); j < Math.min(fh, r1); j++) {
      for (let i = Math.max(0, c0); i < Math.min(fw, c1); i++) {
        const d = Math.hypot(gx + (i + 0.5) * CELL - x, gy + (j + 0.5) * CELL - y);
        if (d < r) fog[j * fw + i] = Math.min(fog[j * fw + i], d / r - 0.3);
      }
    }
  }
  function wipeLine(x0, y0, x1, y1, r) {
    const n = Math.max(1, Math.ceil(dist(x0, y0, x1, y1) / (r * 0.5)));
    for (let k = 0; k <= n; k++) wipe(lerp(x0, x1, k / n), lerp(y0, y1, k / n), r);
  }
  /* A point on a heart curve, t in 0..1, centred on (cx, cy), `s` units tall. */
  function heartAt(cx, cy, s, t) {
    const a = t * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(a), 3);
    const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    return { x: cx + (x / 34) * s * 1.1, y: cy - (y / 30) * s };
  }

  /* ---------- update ---------- */
  function updateDrops(dt) {
    const rain = rise(age, 1, 2);
    if (drops.length < 140 && Math.random() < dt * 30 * rain) {
      drops.push({ x: gx + rand(0, gw), y: gy + rand(0, gh), r: rand(0.25, 0.6), vy: 0, run: false, life: rand(8, 20), trail: [] });
    }
    for (const d of drops) {
      d.life -= dt;
      // Bigger drops start to run, in little stop-start slides.
      if (!d.run && d.r > 0.5 && Math.random() < dt * 0.15) d.run = true;
      if (d.run) {
        const slide = Math.max(0, Math.sin(time * 3 + d.x)) * 18 + 3;
        d.y += slide * dt * calm();
        d.x += noise2(d.x, time) * dt * 0.8;
        d.trail.push({ x: d.x, y: d.y, a: 1 });
        if (d.trail.length > 40) d.trail.shift();
        wipe(d.x, d.y, 0.9);
        if (d.y > gy + gh) d.life = 0;
      }
    }
    for (const d of drops) for (const t of d.trail) t.a -= dt * 0.25;
    drops = drops.filter((d) => d.life > 0);
  }

  function updateSteam(dt) {
    const k = rise(age, 1.5, 1.5);
    if (Math.random() < dt * 5 * k) steam.push({ x: mug.x + rand(-1, 1) * S, y: sill - 4.5 * S, vx: 0, age: 0, life: rand(2.5, 4), seed: rand(0, 99) });
    for (const s of steam) {
      s.age += dt;
      s.vx = noise2(s.seed, s.age * 0.8) * 3;
      if (pointer.inside && dist(pointer.x, pointer.y, s.x, s.y) < 10) s.vx += (s.x > pointer.x ? 1 : -1) * 12;
      s.x += s.vx * dt * calm();
      s.y -= 4 * dt * calm();
    }
    steam = steam.filter((s) => s.age < s.life);
  }

  /* ---------- drawing ---------- */
  function drawOutside(ctx) {
    // City lights, out of focus.
    for (const l of lights) {
      const on = rise(age, 0.8 + l.delay, 0.8);
      if (on <= 0) continue;
      const fl = 0.75 + 0.25 * Math.sin(time * 0.7 + l.p);
      glow(ctx, l.x, l.y, l.r * 1.6, l.c, 0.55 * fl * on);
      ctx.globalAlpha = 0.35 * on;
      ctx.fillStyle = l.c;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Rain falling outside: fast, faint slanted streaks.
    const rain = rise(age, 1, 2);
    ctx.strokeStyle = '#8FA8FF';
    ctx.lineWidth = 0.3;
    ctx.globalAlpha = 0.35 * rain;
    ctx.beginPath();
    for (const s of streaks) {
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.l * 0.25, s.y + s.l);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* Fog both dims the lights behind it (a dark veil) and adds a faint
     pale haze, so a line wiped through it shows the clear, bright city. */
  function drawFog(ctx) {
    for (let j = 0; j < fh; j++) {
      // Fog creeps up from the bottom of the glass on arrival.
      const creep = rise(age, 1.2 + (1 - j / fh) * 2, 1.2);
      if (creep <= 0) continue;
      const base = 0.09 + 0.05 * (j / fh); // a little thicker low down
      for (let i = 0; i < fw; i++) {
        const v = fog[j * fw + i] * creep;
        const x = gx + i * CELL, y = gy + j * CELL;
        if (creep > 0.9 && v < 0.6) {
          // Freshly wiped glass catches the candlelight: drawn lines glow.
          ctx.globalAlpha = Math.min(0.75, (0.6 - v) * 0.9);
          ctx.fillStyle = '#FFC9DE';
          ctx.fillRect(x, y, CELL, CELL);
        }
        if (v <= 0.02) continue;
        ctx.globalAlpha = v * 0.6;
        ctx.fillStyle = '#000';
        ctx.fillRect(x, y, CELL, CELL);
        ctx.globalAlpha = v * base * (0.7 + 0.3 * noise2(i * 0.3, j * 0.3));
        ctx.fillStyle = FOG;
        ctx.fillRect(x, y, CELL, CELL);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawDrops(ctx) {
    for (const d of drops) {
      const a = Math.min(1, d.life);
      for (const t of d.trail) if (t.a > 0) dot(ctx, t.x, t.y, 0.2, DROP, t.a * 0.4 * a);
      dot(ctx, d.x, d.y, d.r * (d.run ? 1.3 : 1), DROP, 0.75 * a);
    }
  }

  function drawFrame(ctx) {
    const lit = 0.55 + 0.15 * flicker();
    ctx.strokeStyle = FRAME;
    ctx.globalAlpha = lit;
    ctx.lineWidth = 2;
    ctx.strokeRect(gx - 1, gy - 1, gw + 2, gh + 2);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(gx + gw / 2, gy);
    ctx.lineTo(gx + gw / 2, gy + gh);
    ctx.moveTo(gx, gy + gh * 0.42);
    ctx.lineTo(gx + gw, gy + gh * 0.42);
    ctx.stroke();
    // The sill: a ledge catching the candlelight.
    ctx.fillStyle = FRAME;
    ctx.globalAlpha = lit + 0.1;
    ctx.fillRect(gx - 5, sill - 1.2, gw + 10, 2);
    ctx.globalAlpha = 1;
  }

  const flicker = () => 0.5 + 0.5 * noise2(time * 3, 1.7);

  function drawCandle(ctx) {
    const s = S * 1.4;
    const lit = rise(age, 0.3, 0.9, easeOutBack);
    const x = candle.x, base = sill - 1.2;
    const h = 7 * s;
    glow(ctx, x, base - h, 16 * s * (0.4 + 0.6 * lit), '#FF9A5C', (0.12 + 0.05 * flicker() + candle.flare * 0.15) * lit);
    ctx.fillStyle = WAX;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x - 1.6 * s, base - h, 3.2 * s, h);
    ctx.globalAlpha = 1;
    // A drip of wax.
    dot(ctx, x + 1.2 * s, base - h + 1.5 * s, 0.5 * s, WAX);
    ctx.strokeStyle = '#2A1A10';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(x, base - h);
    ctx.lineTo(x, base - h - 0.8 * s);
    ctx.stroke();
    if (lit <= 0) return;
    // The flame: a teardrop that leans and flickers.
    const fh2 = (2.6 + flicker() * 0.8 + candle.flare * 2.5) * s * lit;
    const lean = noise2(time * 2, 3.3) * 0.8 * s + (pointer.inside && dist(pointer.x, pointer.y, x, base - h) < 14 ? (x - pointer.x) * 0.06 : 0);
    const fy = base - h - 0.8 * s;
    const g = ctx.createLinearGradient(0, fy - fh2, 0, fy);
    g.addColorStop(0, '#FFF1C9');
    g.addColorStop(0.6, FLAME);
    g.addColorStop(1, '#FF7A3A');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x + lean, fy - fh2);
    ctx.quadraticCurveTo(x + 1.1 * s, fy - fh2 * 0.3, x, fy);
    ctx.quadraticCurveTo(x - 1.1 * s, fy - fh2 * 0.3, x + lean, fy - fh2);
    ctx.fill();
    glow(ctx, x, fy - fh2 * 0.4, 5 * s, FLAME, 0.4 * lit);
  }

  function drawMoth(ctx) {
    const k = rise(age, 2.5, 1);
    if (k <= 0) return;
    const r = 7 * S;
    const x = candle.x + Math.cos(moth.a) * r * 1.3;
    const y = sill - 14 * S + Math.sin(moth.a * 1.7) * r * 0.6;
    const flap = Math.abs(Math.sin(time * 18));
    ctx.fillStyle = '#E8D8C0';
    ctx.globalAlpha = 0.85 * k;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + side * 0.9, y, 1 * (0.4 + flap * 0.6), 0.8, side * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawMug(ctx) {
    const s = S * 1.5;
    const k = rise(age, 0.5, 0.8, easeOutBack);
    if (k <= 0) return;
    const x = mug.x, base = sill - 1.2;
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s * k, s * k);
    ctx.fillStyle = MUG;
    ctx.beginPath();
    ctx.roundRect(-2.6, -5.5, 5.2, 5.5, [0, 0, 1.2, 1.2]);
    ctx.fill();
    ctx.strokeStyle = MUG;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(3, -3, 1.4, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    // A heart on the mug.
    ctx.fillStyle = '#FF8FBF';
    ctx.beginPath();
    ctx.moveTo(0, -1.6);
    ctx.bezierCurveTo(-1.6, -2.6, -1, -4.2, 0, -3.3);
    ctx.bezierCurveTo(1, -4.2, 1.6, -2.6, 0, -1.6);
    ctx.fill();
    ctx.restore();
    // Steam.
    ctx.strokeStyle = STEAM;
    ctx.lineCap = 'round';
    for (const p of steam) {
      const t = p.age / p.life;
      ctx.globalAlpha = Math.sin(t * Math.PI) * 0.4;
      ctx.lineWidth = 0.5 + t * 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.sin(p.age * 3 + p.seed) * 0.8, p.y - 1.4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function envelopePos() {
    return { x: mug.x + 6.5 * S, y: sill - 1.2 };
  }
  function drawEnvelope(ctx) {
    const k = rise(age, 3, 0.8, easeOutBack);
    if (k <= 0) return;
    const e = envelopePos();
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(-0.25);
    ctx.scale(S * 1.3 * k, S * 1.3 * k);
    glow(ctx, 0, -2, 5, '#FFB3D1', 0.12 + 0.08 * Math.sin(time * 2));
    ctx.fillStyle = '#F7EEF4';
    ctx.fillRect(-2.6, -3.6, 5.2, 3.6);
    ctx.strokeStyle = '#4A3D5A';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(-2.6, -3.6);
    ctx.lineTo(0, -1.6);
    ctx.lineTo(2.6, -3.6);
    ctx.stroke();
    dot(ctx, 0, -1.7, 0.6, '#FF6FA8'); // a seal
    ctx.restore();
  }

  /* ---------- the scene ---------- */
  return {
    id: 'window',
    label: 'A rainy window at night: city lights, raindrops, fogged glass to draw on, a candle and a warm mug.',
    track: 'window',
    accent: '#8FA8FF',

    resize(w, h) {
      W = w;
      H = h;
      layout();
    },

    enter() {
      age = 0;
      fog.fill(1);
      tracers = [];
    },

    update(dt) {
      time += dt;
      age += dt;
      if (!hinted && age > 4) {
        hinted = true;
        api.hint('Draw on the foggy glass. Tap it for a heart.');
      }
      // The cursor draws in the fog as it moves over the glass.
      if (pointer.inside && onGlass(pointer.x, pointer.y) && performance.now() - pointer.moved < 100) {
        if (lastWipe) wipeLine(lastWipe.x, lastWipe.y, pointer.x, pointer.y, 2);
        lastWipe = { x: pointer.x, y: pointer.y };
      } else lastWipe = null;
      // Hearts trace themselves.
      for (const t of tracers) {
        const prev = heartAt(t.x, t.y, t.s, Math.min(1, t.t));
        t.t += dt / 1.4;
        const p = heartAt(t.x, t.y, t.s, Math.min(1, t.t));
        wipeLine(prev.x, prev.y, p.x, p.y, 2);
      }
      tracers = tracers.filter((t) => t.t < 1);
      // The fog returns slowly.
      for (let i = 0; i < fog.length; i++) if (fog[i] < 1) fog[i] = Math.min(1, fog[i] + dt * 0.035);
      updateDrops(dt);
      updateSteam(dt);
      for (const s of streaks) {
        s.y += s.v * dt * calm();
        if (s.y > gy + gh) { s.y = gy - s.l; s.x = gx + rand(0, gw); }
      }
      moth.a += dt * 2.2 * calm();
      candle.flare = Math.max(0, candle.flare - dt);
      sparks.update(dt);
    },

    draw(ctx) {
      drawOutside(ctx);
      drawFog(ctx);
      drawDrops(ctx);
      drawFrame(ctx);
      drawCandle(ctx);
      drawMug(ctx);
      drawEnvelope(ctx);
      drawMoth(ctx);
      sparks.draw(ctx);
    },

    tap(x, y) {
      const e = envelopePos();
      if (dist(x, y, e.x, e.y - 2 * S) < 4.5 * S) {
        api.showNote('window');
        return;
      }
      if (dist(x, y, candle.x, sill - 10 * S) < 6 * S) {
        candle.flare = 1;
        for (let i = 0; i < 8; i++) sparks.add({ x: candle.x, y: sill - 13 * S, vx: rand(-4, 4), vy: rand(-12, -5), drag: 1.5, life: 0.9, size: 0.35, color: FLAME });
        return;
      }
      if (onGlass(x, y)) {
        tracers.push({ x, y, s: 15 * S, t: 0 });
        api.dismissHint();
      }
    },

    secretSpot() {
      const e = envelopePos();
      return { x: e.x, y: e.y - 2 * S };
    },

    cursor(x, y) {
      const e = envelopePos();
      if (dist(x, y, e.x, e.y - 2 * S) < 4.5 * S || dist(x, y, candle.x, sill - 10 * S) < 6 * S) return 'pointer';
      return onGlass(x, y) ? 'crosshair' : 'default';
    },
  };
}
