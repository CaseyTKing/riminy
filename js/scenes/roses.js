/* ==========================================================================
   Scene 2: the rose garden.

   A wooden arch in the middle of a rose garden, late morning. On arrival
   the arch draws itself, two vines climb up its sides, the bushes swell
   and every rose opens in turn.

   - Petals: a little flock of rose petals follows the cursor, swirling
     round it; without a cursor they drift about the garden.
   - Tap the ground: a new rose grows there. Tap a rose: it puffs petals.
   - Bees visit the roses, and come to look at the cursor when it's near.
   - A ladybird walks up and down the left vine.
   - Secret: a small golden key hangs from the top of the arch.
   ========================================================================== */

import { rand, pick, lerp, clamp, dist, seeded, noise2, approach, easeOutBack, reducedMotion, rise, shade } from '../core/util.js';
import { glow, dot, leaf, rose, partial, along, Sparks } from '../core/draw.js';

/* ---------- Palette ---------- */
const ROSES = ['#FF4D6D', '#FF6F91', '#FF8FAB', '#FFB38A', '#FF5C8A', '#FFC2D1'];
const LEAVES = ['#3E9E52', '#58B865', '#2F7E44', '#6CC46F'];
const WOOD = '#C08E66';
const PETALS = ['#FF8FAB', '#FF6F91', '#FFC2D1', '#FF4D6D'];
const KEY = '#FFD27A';
const BEE = '#FFD25E';
const HEARTS = ['#FF8FBF', '#FFB3D1', '#FF6FA8'];

export default function createRoses(api) {
  const { pointer } = api;
  let W = 120, H = 80, time = 0, age = 99;
  let ground = 70, cx = 60, halfW = 20, top = 10, springY = 40, rr = 3.5;
  let railL = [], railR = [], vineL = [], vineR = [], bars = [];
  let vineRoses = [], vineLeaves = [], bushes = [], planted = [];
  let petals = [], bees = [], ladybird = null, motes = [], grass = [];
  let spots = []; // where every rose is this frame, for taps
  let hinted = false;
  const sparks = new Sparks(400);

  const calm = () => (reducedMotion() ? 0.25 : 1);
  const present = () => pointer.inside || performance.now() - pointer.moved < 2500;

  /* ---------- layout ---------- */
  function layout() {
    const portrait = H > W * 1.2;
    ground = H * (portrait ? 0.8 : 0.87);
    cx = W / 2;
    halfW = portrait ? W * 0.34 : Math.min(W * 0.2, H * 0.32);
    top = H * (portrait ? 0.2 : 0.12);
    const archRise = halfW * 0.85;
    springY = top + archRise;
    rr = clamp(Math.min(W, H) * 0.026, 3.2, 4.6);

    // The arch, as a path from the left foot over the top to the right foot.
    const arch = (off) => {
      const pts = [];
      const hw = halfW + off;
      for (let y = ground; y > springY; y -= 2) pts.push({ x: cx - hw, y });
      for (let i = 0; i <= 40; i++) {
        const a = Math.PI - (i / 40) * Math.PI;
        pts.push({ x: cx + Math.cos(a) * hw, y: springY - Math.sin(a) * (archRise + off) });
      }
      for (let y = springY; y <= ground; y += 2) pts.push({ x: cx + hw, y });
      return pts;
    };
    railL = arch(-1.4);
    railR = arch(1.4);
    // Lattice bars between the two rails.
    bars = [];
    for (let t = 0.02; t < 1; t += 0.035) bars.push({ t, a: along(railL, t), b: along(railR, t) });

    // Vines: each climbs one half of the arch, wiggling across it.
    const vine = (fromLeft) => {
      const base = arch(0);
      const half = fromLeft ? base.slice(0, Math.ceil(base.length / 2) + 1) : base.slice(Math.floor(base.length / 2)).reverse();
      return half.map((p, i) => {
        const q = half[Math.min(half.length - 1, i + 1)];
        const ang = Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2;
        const w = Math.sin(i * 0.55 + (fromLeft ? 0 : 2)) * 1.8;
        return { x: p.x + Math.cos(ang) * w, y: p.y + Math.sin(ang) * w };
      });
    };
    vineL = vine(true);
    vineR = vine(false);

    const rng = seeded(5);
    vineRoses = [];
    vineLeaves = [];
    for (const [pts, side] of [[vineL, 0], [vineR, 1]]) {
      for (let t = 0.18; t < 0.98; t += 0.13 + rng() * 0.05) {
        vineRoses.push({ pts, t, side, color: pick(ROSES), rot: rng() * 6, r: rr * (1 + rng() * 0.3) });
      }
      for (let t = 0.04; t < 1; t += 0.045) {
        vineLeaves.push({ pts, t, side, flip: rng() < 0.5 ? 1 : -1, len: 2.2 + rng() * 1.8, color: pick(LEAVES) });
      }
    }

    // Bushes either side of the arch.
    bushes = [];
    const TALL = 1.5; // bushes are taller than they are wide
    const gap = 8;
    const spans = portrait
      ? [[2, W - 2]]
      : [[3, cx - halfW - gap], [cx + halfW + gap, W - 3]];
    for (const [a, b] of spans) {
      const span = b - a;
      const n = Math.max(1, Math.round(span / (portrait ? 26 : 30)));
      for (let i = 0; i < n; i++) {
        const bx = a + (span * (i + 0.5)) / n + (rng() - 0.5) * 4;
        const rb = Math.min(span / n / 2 + 5, rr * 7, (ground - springY) * 0.9) * (0.85 + rng() * 0.25);
        const bush = { x: bx, r: rb, leaves: [], roses: [], delay: 0.5 + rng() * 0.8 };
        // A dome of leaves...
        for (let k = 0; k < Math.round(rb * 8); k++) {
          const a2 = Math.PI + rng() * Math.PI;
          const d = Math.sqrt(rng()) * rb;
          bush.leaves.push({ x: Math.cos(a2) * d, y: Math.sin(a2) * d * TALL, ang: rng() * 6, len: 2.4 + rng() * 2.4, color: pick(LEAVES) });
        }
        // ...dotted with roses, spaced so they don't pile up.
        const want = Math.max(3, Math.round((rb * rb * TALL) / (rr * rr * 3.4)));
        for (let tries = 0; tries < 300 && bush.roses.length < want; tries++) {
          const a2 = Math.PI * (1.05 + rng() * 0.9);
          const d = rb * (0.25 + rng() * 0.68);
          const p = { x: Math.cos(a2) * d, y: Math.sin(a2) * d * TALL };
          if (bush.roses.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < rr * 2.3)) continue;
          bush.roses.push({ ...p, color: pick(ROSES), rot: rng() * 6, r: rr * (0.9 + rng() * 0.35), delay: rng() * 0.8 });
        }
        bushes.push(bush);
      }
    }

    grass = Array.from({ length: Math.round(W * 0.9) }, () => ({ x: rand(0, W), h: rand(1, 3.5), p: rand(0, 6) }));
  }

  function populate() {
    petals = Array.from({ length: 40 }, () => ({
      x: rand(0, W), y: rand(0, ground), vx: 0, vy: 0, rot: rand(0, 6), spin: rand(-3, 3),
      color: pick(PETALS), seed: rand(0, 99), size: rand(1.3, 2.1),
    }));
    bees = Array.from({ length: 3 }, () => ({ x: rand(0, W), y: rand(top, ground - 10), vx: 0, vy: 0, target: null, rest: 0, curious: 0, seed: rand(0, 99) }));
    ladybird = { t: 0.1, dir: 1, pause: 0 };
    motes = Array.from({ length: 40 }, () => ({ x: rand(0, W), y: rand(0, H), seed: rand(0, 99) }));
  }

  /* ---------- the roses, wherever they are this frame ---------- */
  function collectSpots() {
    spots = [];
    const sway = (seed) => Math.sin(time * 1.1 + seed) * 0.4 * calm();
    for (const v of vineRoses) {
      const climb = rise(age, 1.2, 2.4);
      const open = rise(age, 1.2 + v.t * 2.4 + 0.3, 0.9, easeOutBack);
      if (climb < v.t) continue;
      const p = along(v.pts, v.t);
      spots.push({ ref: v, x: p.x + sway(v.rot), y: p.y, r: v.r, open: open * (v.pop ?? 1), color: v.color, rot: v.rot });
    }
    for (const b of bushes) {
      const g = rise(age, b.delay, 1.1, easeOutBack);
      for (const r of b.roses) {
        const open = rise(age, b.delay + 0.9 + r.delay, 0.9, easeOutBack);
        spots.push({ ref: r, x: b.x + r.x * g + sway(r.rot), y: ground + r.y * g, r: r.r, open: open * (r.pop ?? 1), color: r.color, rot: r.rot });
      }
    }
    for (const p of planted) {
      const g = clamp(p.grow / 0.6, 0, 1);
      const open = p.grow < 0.6 ? 0 : easeOutBack(clamp((p.grow - 0.6) / 0.4, 0, 1));
      spots.push({ ref: p, x: p.x + sway(p.rot) * g, y: lerp(ground, p.y, g), r: p.r, open: open * (p.pop ?? 1), color: p.color, rot: p.rot, planted: true });
    }
  }

  function puff(x, y, n = 10, colors = PETALS) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(5, 14);
      sparks.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, g: 6, drag: 2, life: rand(0.8, 1.5), size: rand(0.5, 0.8), color: pick(colors) });
    }
  }

  /* ---------- update ---------- */
  function updatePetals(dt) {
    const here = present();
    for (const p of petals) {
      // Follow the cursor, or a slow wandering point when it's away.
      const tx = here ? pointer.x : W / 2 + noise2(p.seed, time * 0.08) * W * 0.45;
      const ty = here ? pointer.y : H * 0.45 + noise2(p.seed + 9, time * 0.08) * H * 0.3;
      const dx = tx - p.x, dy = ty - p.y;
      const d = Math.hypot(dx, dy) + 0.001;
      const pull = here ? 40 : 10;
      // Toward the target, plus a sideways swirl that makes them orbit.
      let ax = (dx / d) * pull - (dy / d) * pull * 0.8;
      let ay = (dy / d) * pull + (dx / d) * pull * 0.8;
      if (d < 6) { ax -= (dx / d) * 60; ay -= (dy / d) * 60; } // don't collapse onto it
      ax += noise2(p.seed, time * 0.7) * 30;
      ay += noise2(p.seed + 5, time * 0.7) * 30 + 4;
      p.vx = (p.vx + ax * dt) * Math.exp(-dt * 1.6);
      p.vy = (p.vy + ay * dt) * Math.exp(-dt * 1.6);
      const sp = Math.hypot(p.vx, p.vy), max = here ? 45 : 18;
      if (sp > max) { p.vx *= max / sp; p.vy *= max / sp; }
      p.x += p.vx * dt * calm();
      p.y += p.vy * dt * calm();
      p.rot += p.spin * dt;
    }
  }

  function updateBees(dt) {
    for (const b of bees) {
      const near = present() && dist(pointer.x, pointer.y, b.x, b.y) < 22;
      if (near) b.curious = 2.5;
      b.curious -= dt;
      let tx, ty;
      if (b.curious > 0 && present()) {
        // Circle the cursor, looking.
        const a = time * 3 + b.seed;
        tx = pointer.x + Math.cos(a) * 6;
        ty = pointer.y + Math.sin(a) * 4;
      } else {
        if (!b.target || !spots.includes(b.target)) {
          b.target = spots.length ? pick(spots) : null;
          b.rest = rand(1.5, 4);
        }
        if (b.target) {
          tx = b.target.x;
          ty = b.target.y - b.target.r * 0.6;
          if (dist(b.x, b.y, tx, ty) < 2) {
            b.rest -= dt;
            if (b.rest < 0) b.target = pick(spots);
          }
        } else { tx = W / 2; ty = H / 2; }
      }
      // A little buzzing wobble on top of the flight.
      tx += noise2(b.seed, time * 2) * 2.5;
      ty += noise2(b.seed + 3, time * 2) * 1.5;
      b.vx = approach(b.vx, (tx - b.x) * 2.2, 4, dt);
      b.vy = approach(b.vy, (ty - b.y) * 2.2, 4, dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
  }

  function updateLadybird(dt) {
    const l = ladybird;
    if (l.pause > 0) { l.pause -= dt; return; }
    l.t += l.dir * dt * 0.025 * calm();
    if (l.t > 0.92 || l.t < 0.05) { l.dir *= -1; l.pause = rand(1, 3); }
    if (Math.random() < dt * 0.15) l.pause = rand(0.5, 1.5);
  }

  /* ---------- drawing ---------- */
  function drawSky(ctx) {
    const k = rise(age, 0, 1.6);
    glow(ctx, W * 0.12, -H * 0.15, H * 0.6, '#FFB38A', 0.12 * k);
    for (const m of motes) {
      const x = m.x + noise2(m.seed, time * 0.1) * 6;
      const y = ((m.y - time * 1.5) % H + H) % H;
      glow(ctx, x, y, 1.4, '#FFE3C2', (0.18 + 0.2 * Math.sin(time + m.seed)) * k);
    }
  }

  function drawGround(ctx) {
    const k = rise(age, 0, 1);
    ctx.strokeStyle = '#3E9E52';
    ctx.lineWidth = 0.45;
    ctx.globalAlpha = 0.7 * k;
    ctx.beginPath();
    for (const g of grass) {
      const b = Math.sin(time * 1.5 + g.p + g.x * 0.05) * 0.6 * calm();
      ctx.moveTo(g.x, ground + 1.5);
      ctx.lineTo(g.x + b, ground + 1.5 - g.h * k);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Stepping stones through the arch, getting bigger toward the viewer.
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const y = lerp(ground - 2, H - 2, t);
      if (y > H) break;
      const s = rise(age, 0.3 + (1 - t) * 0.5, 0.6);
      ctx.globalAlpha = 0.55 * s;
      ctx.fillStyle = '#9C8A7A';
      ctx.beginPath();
      ctx.ellipse(cx + Math.sin(i * 1.7) * 2, y, lerp(halfW * 0.22, halfW * 0.45, t) * s, lerp(0.9, 2.2, t), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawArch(ctx) {
    const t = rise(age, 0.2, 1.6);
    if (t <= 0) return;
    // Both halves rise from the feet at once and meet at the top.
    const half = (pts) => [pts.slice(0, Math.ceil(pts.length / 2) + 1), pts.slice(Math.floor(pts.length / 2)).reverse()];
    ctx.strokeStyle = WOOD;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.9;
    ctx.globalAlpha = 0.85;
    for (const rail of [railL, railR]) for (const h of half(rail)) partial(ctx, h, t);
    ctx.lineWidth = 0.45;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    for (const b of bars) {
      const shown = b.t < 0.5 ? b.t * 2 : (1 - b.t) * 2; // 0 at the feet, 1 at the top
      if (shown > t) continue;
      ctx.moveTo(b.a.x, b.a.y);
      ctx.lineTo(b.b.x, b.b.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawVines(ctx) {
    const climb = rise(age, 1.2, 2.4);
    if (climb <= 0) return;
    ctx.strokeStyle = '#2F7E44';
    ctx.lineWidth = 0.6;
    partial(ctx, vineL, climb);
    partial(ctx, vineR, climb);
    for (const l of vineLeaves) {
      if (l.t > climb) continue;
      const g = clamp((climb - l.t) * 8, 0, 1);
      const p = along(l.pts, l.t);
      const sway = Math.sin(time * 1.4 + l.t * 20) * 0.15 * calm();
      leaf(ctx, p.x, p.y, p.ang + (Math.PI / 2) * l.flip + sway, l.len * g, 0.9, l.color, 0.9, 0.2 * l.flip);
    }
  }

  function drawBushes(ctx) {
    for (const b of bushes) {
      const g = rise(age, b.delay, 1.1, easeOutBack);
      if (g <= 0) continue;
      glow(ctx, b.x, ground - b.r * 0.6, b.r * 1.4, '#2F7E44', 0.25 * g);
      for (const l of b.leaves) {
        const sway = Math.sin(time * 1.2 + l.ang) * 0.12 * calm();
        leaf(ctx, b.x + l.x * g, ground + l.y * g, l.ang + sway, l.len * g, 0.9, l.color, 0.85, 0.25);
      }
    }
  }

  function drawRoses(ctx) {
    for (const s of spots) {
      if (s.planted) {
        // Planted roses have a stem from the ground.
        const g = clamp(s.ref.grow / 0.6, 0, 1);
        ctx.strokeStyle = '#3E9E52';
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.moveTo(s.ref.x, ground);
        ctx.quadraticCurveTo(s.ref.x - 1.5, lerp(ground, s.y, 0.5), s.x, s.y);
        ctx.stroke();
        if (g > 0.4) {
          leaf(ctx, s.ref.x, lerp(ground, s.y, 0.45), -0.5, 2.8 * g, 0.9, '#58B865', 0.9, 0.2);
          leaf(ctx, s.ref.x - 0.6, lerp(ground, s.y, 0.65), Math.PI + 0.5, 2.4 * g, 0.9, '#3E9E52', 0.9, -0.2);
        }
        if (s.open < 0.3) dot(ctx, s.x, s.y, 0.6 + g * 0.6, '#6CC46F');
      }
      rose(ctx, s.x, s.y, s.r, s.rot + time * 0.03 * calm(), s.open, s.color, shade(s.color, -0.45));
    }
  }

  function drawPetals(ctx) {
    const k = rise(age, 2, 1.5);
    if (k <= 0) return;
    for (const p of petals) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = 0.9 * k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      // Flutter: the petal turns, so it narrows and widens.
      ctx.ellipse(0, 0, p.size, p.size * (0.35 + 0.35 * Math.abs(Math.sin(time * 3 + p.seed))), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawBees(ctx) {
    const k = rise(age, 2.5, 1);
    if (k <= 0) return;
    for (const b of bees) {
      const dir = b.vx >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(dir, 1);
      ctx.globalAlpha = k;
      // Wings: a fast flutter of pale light.
      const flap = Math.abs(Math.sin(time * 40 + b.seed));
      ctx.fillStyle = '#EAF4FF';
      ctx.globalAlpha = k * 0.75;
      ctx.beginPath();
      ctx.ellipse(-0.3, -1.3, 0.9, 0.5 + flap * 0.8, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = k;
      ctx.fillStyle = BEE;
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.6, 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1A1205';
      ctx.lineWidth = 0.35;
      ctx.beginPath();
      ctx.moveTo(-0.4, -1); ctx.lineTo(-0.4, 1);
      ctx.moveTo(0.5, -1); ctx.lineTo(0.5, 1);
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawLadybird(ctx) {
    const climb = rise(age, 1.2, 2.4);
    if (climb < ladybird.t) return;
    const p = along(vineL, ladybird.t);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang + (ladybird.dir < 0 ? Math.PI : 0));
    dot(ctx, 0, 0, 0.95, '#FF3B3B');
    dot(ctx, 0.9, 0, 0.45, '#1A0A0A');
    dot(ctx, -0.25, -0.4, 0.22, '#1A0A0A');
    dot(ctx, -0.25, 0.4, 0.22, '#1A0A0A');
    ctx.restore();
  }

  /* The key: hangs from the top of the arch on a ribbon, swinging. */
  function keyPos() {
    const len = 7;
    const a = Math.sin(time * 1.3) * 0.18 * calm();
    const drop = rise(age, 3.4, 1.2, easeOutBack);
    return { x: cx + Math.sin(a) * len, y: top + 1 + Math.cos(a) * len * drop, a, drop };
  }
  function drawKey(ctx) {
    const k = keyPos();
    if (k.drop <= 0) return;
    ctx.strokeStyle = '#FF8FAB';
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    ctx.moveTo(cx, top + 1);
    ctx.lineTo(k.x, k.y);
    ctx.stroke();
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(-k.a);
    glow(ctx, 0, 2, 4, KEY, 0.25 + 0.15 * Math.sin(time * 2));
    ctx.strokeStyle = KEY;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.arc(0, 0.9, 0.9, 0, Math.PI * 2); // bow
    ctx.moveTo(0, 1.8);
    ctx.lineTo(0, 4.6); // shaft
    ctx.moveTo(0, 3.6);
    ctx.lineTo(0.9, 3.6); // teeth
    ctx.moveTo(0, 4.4);
    ctx.lineTo(0.8, 4.4);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- the scene ---------- */
  return {
    id: 'roses',
    label: 'A rose garden: an arch covered in climbing roses, bees, and petals that follow you.',
    track: 'roses',
    accent: '#FF8FAB',

    resize(w, h) {
      const sx = w / W, sy = h / H;
      W = w;
      H = h;
      layout();
      if (!petals.length) populate();
      else {
        for (const p of planted) { p.x *= sx; p.y *= sy; }
        for (const p of [...petals, ...bees]) { p.x *= sx; p.y *= sy; }
      }
    },

    enter() {
      age = 0;
    },

    update(dt) {
      time += dt;
      age += dt;
      // A one-time hint, once the scene has built itself.
      if (!hinted && age > 3) {
        hinted = true;
        api.hint('Tap the ground to grow a rose. The petals follow you.');
      }
      for (const p of planted) p.grow = Math.min(1, p.grow + dt / 2);
      for (const s of [...vineRoses, ...planted, ...bushes.flatMap((b) => b.roses)]) {
        if (s.pop !== undefined && s.pop < 1) s.pop = Math.min(1, s.pop + dt * 0.8);
      }
      collectSpots();
      updatePetals(dt);
      updateBees(dt);
      updateLadybird(dt);
      // Now and then a rose lets a petal go.
      if (spots.length && Math.random() < dt * 1.2) {
        const s = pick(spots);
        if (s.open > 0.9) sparks.add({ x: s.x, y: s.y, vx: rand(-3, 3), vy: rand(-1, 1), g: 4, drag: 0.8, life: rand(2, 3.5), size: 0.6, color: s.color });
      }
      sparks.update(dt);
    },

    draw(ctx) {
      drawSky(ctx);
      drawGround(ctx);
      drawArch(ctx);
      drawVines(ctx);
      drawBushes(ctx);
      drawRoses(ctx);
      drawLadybird(ctx);
      drawKey(ctx);
      drawBees(ctx);
      drawPetals(ctx);
      sparks.draw(ctx);
    },

    tap(x, y) {
      const k = keyPos();
      if (k.drop > 0.5 && dist(x, y, k.x, k.y + 2.5) < 3.5) {
        puff(k.x, k.y + 2, 14, [KEY, '#FFF1C9', '#FF8FAB']);
        api.showNote('roses');
        return;
      }
      for (const s of spots) {
        if (s.open > 0.5 && dist(x, y, s.x, s.y) < s.r + 1) {
          puff(s.x, s.y, 14, [s.color, ...PETALS]);
          s.ref.pop = 0.55; // closes a little, then opens again
          return;
        }
      }
      for (const b of bees) {
        if (dist(x, y, b.x, b.y) < 3) {
          for (let i = 0; i < 3; i++) sparks.add({ kind: 'heart', x: b.x, y: b.y - 1, vx: rand(-4, 4), vy: rand(-10, -6), drag: 1.2, life: 1.3, size: 1.8, color: pick(HEARTS) });
          return;
        }
      }
      // Grow a new rose. It stands on the ground; tapping higher grows a taller one.
      const top2 = clamp(y, ground - 34, ground - 6);
      planted.push({ x, y: top2, grow: 0, color: pick(ROSES), rot: rand(0, 6), r: rr * rand(0.9, 1.2) });
      if (planted.length > 40) planted.shift();
      puff(x, ground, 6, ['#C9A27A', '#8E6B4F']);
      api.dismissHint();
    },

    secretSpot() {
      const k = keyPos();
      return { x: k.x, y: k.y + 2.5 };
    },

    cursor(x, y) {
      const k = keyPos();
      if (dist(x, y, k.x, k.y + 2.5) < 3.5) return 'pointer';
      return 'pointer';
    },
  };
}
