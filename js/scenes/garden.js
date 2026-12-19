/* ==========================================================================
   Scene 1: the garden, early morning.

   What's here:
   - a field of grass blades bending in travelling gusts of wind
     (they part around the cursor like you're walking through them)
   - a big bouquet of star lilies and white blossoms, the centrepiece
   - flowers across the field; click/tap the ground to plant one, and watch
     its stem rise, the bud swell and the petals spring open
   - two dogs that come over to the cursor and love being petted
     (move over one, or tap it)
   - rabbits that hop away when the cursor comes close
   - birds that peck about and fly off when startled, then come back
   - butterflies that circle the cursor, pollen that trails it
   - the secret: a little snail. Click it for the love note.

   Everything is painted as soft shapes in units (see core/ascii.js) and
   turned into ASCII by the renderer. Things further away (higher up the
   field) are drawn smaller and dimmer, which gives the field its depth.
   ========================================================================== */

import {
  rand, pick, clamp, lerp, dist, approach, seeded, fbm, noise2,
  easeOutCubic, easeOutBack, smoothstep, reducedMotion, rgba, rise, linear,
} from '../core/util.js';
import { glow, dot, leaf, lily, blossom, Sparks } from '../core/draw.js';

/* ---------- Palette -------------------------------------------------------- */
const GRASS_NEAR = ['#6FD66B', '#8EE27A', '#58C463', '#A6EB86'];
const GRASS_FAR = '#2F7A40';
const STEM = '#55C063';
const STEM_DARK = '#2E8B45';
const LILY_PINKS = ['#FF8FBF', '#FF73AE', '#FFA6CC', '#F78BD0'];
const LILY_THROAT = '#FFE1EE';
const WHITE = '#F3EEFF';
const BLOSSOM_CENTRE = '#FFC1DA';
const BUD = '#9FE08A';
const SUN = '#FFC76A';
const SUN_CORE = '#FFE7B0';
const POLLEN = ['#FFE3A1', '#FFF4D1', '#FFD1E6'];
const HEARTS = ['#FF8FBF', '#FFB3D1', '#FF6FA8'];
const DOG_COLORS = ['#E3A574', '#B9A8E0']; // caramel pup, lavender-grey pup
const EYE = '#2A2033'; // dark = few characters, so it reads as a gap

/* ========================================================================== */

export default function createGarden(api) {
  const { pointer } = api;

  let W = 120, H = 80, horizon = 40;
  let time = 0;
  let age = 99; // seconds since the scene was entered (drives the grow-in)
  let initialised = false;

  let blades = null; // grass, in typed arrays (see layoutGrass)
  let bladeCount = 0;
  let ridge = [];
  let bouquet = null;
  let flowers = [];
  let dogs = [];
  let rabbits = [];
  let birds = [];
  let skyBirds = [];
  let butterflies = [];
  let clouds = [];
  let motes = [];
  let snail = null;
  let lastCall = null;
  let lastTrail = 0;
  const sparks = new Sparks(600);

  /* ---------- helpers ---------- */
  const calm = () => (reducedMotion() ? 0.25 : 1);
  const groundTop = () => horizon + 3;
  const groundBottom = () => H - 6;
  const onGround = (y) => y > horizon + 1 && y < H;
  /* 0 at the horizon, 1 at the bottom of the screen. */
  const depth = (y) => clamp((y - horizon) / (H - horizon), 0, 1);
  /* Things nearer the viewer are bigger. */
  const scaleAt = (y) => lerp(0.5, 1.15, depth(y)) * clamp(W / 150, 0.75, 1.15);
  const present = () => pointer.inside || performance.now() - pointer.moved < 2500;

  /* The wind: slow gusts that travel across the field from left to right. */
  const wind = (x, y = 0) =>
    (fbm(x * 0.018 - time * 0.32, y * 0.01 + time * 0.05, 3) * 1.6 + Math.sin(time * 0.7 + x * 0.01) * 0.25) * calm();

  /* How much the cursor pushes something at (x, y) sideways. */
  function push(x, y, radius = 9) {
    if (!pointer.inside || !onGround(pointer.y)) return 0;
    const d = dist(x, y, pointer.x, pointer.y);
    if (d > radius) return 0;
    return (x >= pointer.x ? 1 : -1) * (1 - d / radius) * 3.2;
  }

  /* ---------- layout ---------- */
  function layout() {
    const portrait = H > W * 1.2;
    horizon = Math.round(H * (portrait ? 0.34 : 0.44));

    // Distant hills along the horizon.
    ridge = [];
    for (let x = 0; x <= W; x += 1) {
      ridge.push(horizon - 3 - 3.5 * (0.5 + 0.5 * Math.sin(x * 0.035 + 1.3)) - 2 * Math.sin(x * 0.09 + 0.4));
    }

    // Grass: more and longer blades toward the viewer.
    const rng = seeded(7);
    const xs = [], ys = [], hs = [], cs = [], ph = [];
    const area = W * (H - horizon);
    const n = Math.round(area * 0.03);
    for (let i = 0; i < n; i++) {
      // Squared random → more blades near the bottom.
      const d = Math.sqrt(rng());
      const y = horizon + 1 + d * (H - horizon);
      xs.push(rng() * (W + 4) - 2);
      ys.push(y);
      hs.push(lerp(2, 12, d) * (0.6 + rng() * 0.8));
      cs.push(Math.floor(rng() * GRASS_NEAR.length));
      ph.push(rng() * 10);
    }
    // Sort far → near so nearer blades draw on top.
    const order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]);
    blades = {
      x: Float32Array.from(order.map((i) => xs[i])),
      y: Float32Array.from(order.map((i) => ys[i])),
      h: Float32Array.from(order.map((i) => hs[i])),
      c: Uint8Array.from(order.map((i) => cs[i])),
      p: Float32Array.from(order.map((i) => ph[i])),
    };
    bladeCount = n;
  }

  /* ---------- creation ---------- */
  function makeFlower(x, y, planted, rng = Math.random) {
    const s = scaleAt(y);
    const kind = rng() < 0.62 ? 'lily' : 'blossom';
    return {
      x, y, kind, planted,
      h: (10 + rng() * 12) * s, // stem height
      bend: (rng() - 0.5) * 0.8,
      r: (kind === 'lily' ? 5.5 : 4) * s * (0.85 + rng() * 0.35),
      color: kind === 'lily' ? LILY_PINKS[Math.floor(rng() * LILY_PINKS.length)] : WHITE,
      rot: rng() * Math.PI,
      phase: rng() * 10,
      leaves: [
        { at: 0.25 + rng() * 0.15, side: -1, len: (4 + rng() * 3) * s },
        { at: 0.45 + rng() * 0.2, side: 1, len: (3.5 + rng() * 3) * s },
      ],
      grow: planted ? 0 : 1,
      bloomed: !planted,
      s,
    };
  }

  /* The centrepiece: a bunch of star lilies, small white blossoms and
     buds on long stems, fanning out of a spray of foliage on one stalk
     (an echo of the reference picture). Each head has its own place on a
     dome (in units of s), so black gaps keep every flower readable. */
  const HEADS = [
    // [dx, dy, kind]
    [0, -34, 'lily'], [-14, -30, 'lily'], [14, -31, 'lily'],
    [-25, -21, 'lily'], [25, -22, 'lily'], [-8, -18, 'lily'], [9, -19, 'lily'],
    [-34, -11, 'lily'], [34, -10, 'lily'],
    [-22, -40, 'blossom'], [23, -41, 'blossom'], [-39, -25, 'blossom'], [39, -28, 'blossom'],
    [-1, -48, 'bud'], [8, -45, 'bud'], [-31, -35, 'bud'], [32, -37, 'bud'], [-44, -15, 'bud'],
  ];

  function makeBouquet() {
    const rng = seeded(21);
    const portrait = H > W * 1.2;
    // Size the dome to the screen: about 60% of the width on a laptop,
    // nearly all of it on a phone, and never taller than the space above.
    const byW = (W * (portrait ? 0.92 : 0.6)) / 90;
    const by = horizon + (H - horizon) * (portrait ? 0.62 : 0.6);
    const byH = (by - 6) / 60;
    // On a tall phone the flowers may grow past the width limit (the dome
    // is then squeezed sideways with sx), using the tall dark sky instead.
    const s = Math.min(byH, byW * (portrait ? 1.7 : 1));
    const sx = Math.min(s, byW);
    const bx = W * (portrait ? 0.5 : 0.42);
    const stems = HEADS.map(([dx, dy, kind]) => ({
      dx: (dx + (rng() - 0.5) * 2) * (sx / s),
      dy: dy + (rng() - 0.5) * 2,
      kind,
      color: LILY_PINKS[Math.floor(rng() * LILY_PINKS.length)],
      r: (kind === 'lily' ? 6.4 + rng() * 1.0 : 3.4 + rng() * 0.6) * s,
      rot: rng() * 6,
      phase: rng() * 10,
      open: 1,
    }));
    // Foliage: long thin leaves out of the clump, like a spray of grass.
    const foliage = [];
    for (let i = 0; i < 70; i++) {
      foliage.push({
        ang: (rng() - 0.5) * 2.6,
        len: (6 + rng() * 15) * s,
        w: (0.25 + rng() * 0.5) * s,
        color: pick([STEM, STEM_DARK, '#7AD872', '#3FA552']),
        a: 0.55 + rng() * 0.4,
        phase: rng() * 10,
      });
    }
    return { x: bx, y: by, s, stems, foliage, stemLen: 12 * s };
  }

  function makeDog(i) {
    return {
      x: rand(W * 0.15, W * 0.7),
      y: rand(groundTop() + 6, groundBottom()),
      dir: i % 2 ? -1 : 1,
      tx: 0, ty: 0,
      wait: rand(1, 3),
      moving: false,
      walking: false,
      stride: 0,
      wag: 0,
      happy: 0,
      heartTimer: 0,
      side: i % 2 ? 1 : -1, // which side of the cursor it comes to
      faceWhenStopped: 0,
      color: DOG_COLORS[i % 2],
    };
  }
  function makeRabbit() {
    return {
      x: rand(W * 0.1, W * 0.9),
      y: rand(groundTop() + 4, groundBottom()),
      dir: Math.random() < 0.5 ? -1 : 1,
      hop: null,
      rest: rand(2, 6),
      twitch: 0,
      color: pick(['#B3A6CC', '#D3AE8E', '#C8BEDB']),
    };
  }
  function makeBird() {
    return {
      x: rand(W * 0.15, W * 0.95),
      y: rand(groundTop() + 2, groundBottom()),
      dir: Math.random() < 0.5 ? -1 : 1,
      state: 'ground', // ground | fly | away | land
      vx: 0, vy: 0, peck: rand(0, 3), away: 0, tx: 0, ty: 0,
      color: pick(['#FF9FB0', '#9DC0FF', '#FFC978']),
    };
  }

  function populate() {
    const rng = seeded(42);
    flowers = [];
    const count = Math.round(W / 11);
    for (let i = 0; i < count; i++) {
      const y = groundTop() + 3 + rng() * (H - groundTop() - 8);
      flowers.push(makeFlower(2 + rng() * (W - 4), y, false, rng));
    }
    bouquet = makeBouquet();
    // Keep field flowers out of the bouquet's clump.
    flowers = flowers.filter((f) => Math.abs(f.x - bouquet.x) > 46 * bouquet.s || f.y > bouquet.y + 4);

    dogs = [makeDog(0), makeDog(1)];
    rabbits = Array.from({ length: W > 130 ? 3 : 2 }, makeRabbit);
    birds = Array.from({ length: W > 130 ? 4 : 3 }, makeBird);
    butterflies = ['#C7B3F0', '#FFBFA0', '#A8D4F5', '#FFE08A'].map((c) => ({
      x: rand(0, W), y: rand(horizon - 10, H - 20), a: rand(0, 6), color: c, seed: rand(0, 99),
    }));
    clouds = Array.from({ length: 4 }, (_, i) => ({
      x: rand(0, W), y: rand(H * 0.05, horizon * 0.55), w: rand(14, 26), speed: rand(0.6, 1.4), seed: i * 7,
    }));
    motes = Array.from({ length: 45 }, () => ({ x: rand(0, W), y: rand(0, H), seed: rand(0, 99) }));
    snail = { x: W * 0.8, y: Math.round(horizon + (H - horizon) * 0.62), dir: 1, t: 0 };
    skyBirds = [];
  }

  /* ---------- particles ---------- */
  function hearts(x, y, n = 3) {
    for (let i = 0; i < n; i++) {
      sparks.add({
        kind: 'heart', x: x + rand(-2, 2), y, vx: rand(-4, 4), vy: rand(-13, -8), drag: 1.3,
        life: rand(1.1, 1.7), size: rand(1.6, 2.6), color: pick(HEARTS),
      });
    }
  }
  function burst(x, y, n = 14, colors = POLLEN.concat(LILY_PINKS)) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
      const v = rand(8, 18);
      sparks.add({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 3, life: rand(0.5, 0.9),
        size: rand(0.4, 0.7), color: pick(colors),
      });
    }
  }

  /* ---------- update ---------- */
  function updateDogs(dt) {
    const here = present() && onGround(pointer.y);
    if (here) lastCall = { x: pointer.x, y: pointer.y, t: time };
    const calling = lastCall && time - lastCall.t < 3;

    for (const d of dogs) {
      const s = scaleAt(d.y);
      const onDog = pointer.inside && Math.abs(pointer.x - d.x) < 8 * s && pointer.y < d.y + 1 && pointer.y > d.y - 12 * s;
      if (onDog && pointer.speed > 6) d.happy = Math.min(1, d.happy + dt * 1.8);
      d.happy = Math.max(0, d.happy - dt * 0.35);

      let speed = 0;
      d.walking = false;
      if (d.happy > 0.15) {
        d.moving = false; // stand still and enjoy it
      } else if (calling && dist(d.x, d.y, lastCall.x, lastCall.y) < 70) {
        // Come over, each dog to its own side, and end up facing the cursor.
        d.tx = clamp(lastCall.x + d.side * 9 * s, 6, W - 6);
        d.ty = clamp(lastCall.y + 2 + d.side, groundTop() + 4, groundBottom());
        speed = 26;
        d.faceWhenStopped = -d.side;
      } else {
        d.wait -= dt;
        if (!d.moving && d.wait <= 0) {
          d.tx = clamp(d.x + rand(-40, 40), 8, W - 8);
          d.ty = clamp(d.y + rand(-8, 8), groundTop() + 4, groundBottom());
          d.moving = true;
        }
        speed = d.moving ? 8 : 0;
        d.faceWhenStopped = 0;
      }

      if (speed) {
        const dx = d.tx - d.x, dy = d.ty - d.y;
        const len = Math.hypot(dx, dy);
        if (len > 0.8) {
          const step = Math.min(len, speed * dt);
          d.x += (dx / len) * step;
          d.y += (dy / len) * step;
          d.stride += step / s;
          d.walking = true;
          if (Math.abs(dx) > 0.5) d.dir = Math.sign(dx);
        } else if (d.faceWhenStopped) {
          d.dir = d.faceWhenStopped;
        } else if (d.moving) {
          d.moving = false;
          d.wait = rand(2, 5);
        }
      }
      d.wag += dt * (3 + d.happy * 16);
      if (d.happy > 0.3) {
        d.heartTimer -= dt;
        if (d.heartTimer <= 0) {
          hearts(d.x + d.dir * 7 * s, d.y - 13 * s, 1);
          d.heartTimer = 0.28;
        }
      }
    }
  }

  function updateRabbits(dt) {
    for (const r of rabbits) {
      r.twitch = Math.max(0, r.twitch - dt);
      if (Math.random() < dt * 0.4) r.twitch = 0.3;
      if (r.hop) {
        r.hop.t += dt / r.hop.dur;
        if (r.hop.t >= 1) {
          r.x = r.hop.x1; r.y = r.hop.y1; r.hop = null;
          r.rest = rand(3, 7);
        }
        continue;
      }
      const near = present() && dist(r.x, r.y - 3, pointer.x, pointer.y) < 18;
      r.rest -= dt;
      if (near || r.rest <= 0) {
        const ang = near ? Math.atan2(r.y - pointer.y, r.x - pointer.x) + rand(-0.5, 0.5) : rand(0, Math.PI * 2);
        const len = near ? rand(9, 13) : rand(4, 6);
        let x1 = r.x + Math.cos(ang) * len;
        if (x1 < 4 || x1 > W - 4) x1 = r.x - Math.cos(ang) * len;
        x1 = clamp(x1, 4, W - 4);
        const y1 = clamp(r.y + Math.sin(ang) * len * 0.6, groundTop() + 3, groundBottom());
        r.dir = x1 > r.x ? 1 : -1;
        r.hop = { x0: r.x, y0: r.y, x1, y1, t: 0, dur: near ? 0.38 : 0.5 };
      }
    }
  }

  function takeOff(b) {
    b.state = 'fly';
    const away = b.x >= pointer.x ? 1 : -1;
    b.dir = away;
    b.vx = away * rand(26, 38);
    b.vy = rand(-22, -14);
  }
  function updateBirds(dt) {
    for (const b of birds) {
      const d = dist(b.x, b.y, pointer.x, pointer.y);
      if (b.state === 'ground') {
        b.peck += dt;
        if (present() && (d < 11 || (d < 24 && pointer.speed > 90))) takeOff(b);
        else if (Math.random() < dt * 0.3) {
          b.x = clamp(b.x + rand(-3, 3), 2, W - 2);
          if (Math.random() < 0.3) b.dir *= -1;
        }
      } else if (b.state === 'fly') {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vy -= 10 * dt;
        if (b.y < -6 || b.x < -8 || b.x > W + 8) { b.state = 'away'; b.away = rand(5, 10); }
      } else if (b.state === 'away') {
        b.away -= dt;
        if (b.away <= 0) {
          b.tx = rand(W * 0.1, W * 0.9);
          if (present() && Math.abs(b.tx - pointer.x) < 25) b.tx = (b.tx + W / 2) % W;
          b.ty = rand(groundTop() + 2, groundBottom());
          b.x = b.tx + (Math.random() < 0.5 ? -40 : 40);
          b.y = -4;
          b.dir = b.tx > b.x ? 1 : -1;
          b.state = 'land';
        }
      } else if (b.state === 'land') {
        b.x = approach(b.x, b.tx, 1.5, dt);
        b.y = approach(b.y, b.ty, 1.5, dt);
        if (Math.abs(b.x - b.tx) < 0.3 && Math.abs(b.y - b.ty) < 0.3) b.state = 'ground';
        if (present() && d < 9) takeOff(b);
      }
    }
  }

  function updateSky(dt) {
    for (const c of clouds) {
      c.x += c.speed * dt * calm();
      if (c.x - c.w > W) c.x = -c.w;
    }
    if (skyBirds.length === 0 && Math.random() < dt * 0.07) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const y = rand(H * 0.06, horizon * 0.5);
      for (let i = 0; i < 3; i++) {
        skyBirds.push({ x: dir > 0 ? -6 - i * 5 : W + 6 + i * 5, y: y + i * 2 * (i % 2 ? 1 : -1), vx: dir * rand(13, 16), phase: rand(0, 6) });
      }
    }
    for (const s of skyBirds) s.x += s.vx * dt;
    skyBirds = skyBirds.filter((s) => s.x > -20 && s.x < W + 20);
    for (const m of motes) {
      m.x += noise2(m.seed, time * 0.1) * dt * 4;
      m.y += (noise2(m.seed + 50, time * 0.1) * 2 - 0.6) * dt;
      if (m.y < 0) m.y = H;
      if (m.x < 0) m.x = W;
      if (m.x > W) m.x = 0;
    }
  }

  function updateButterflies(dt) {
    for (const b of butterflies) {
      b.a += noise2(b.seed, time * 0.5) * dt * 4;
      let tx = b.x + Math.cos(b.a) * 6;
      let ty = b.y + Math.sin(b.a) * 4;
      if (present() && dist(b.x, b.y, pointer.x, pointer.y) < 45) {
        const orbit = time * 0.9 + b.seed;
        tx = pointer.x + Math.cos(orbit) * 9;
        ty = pointer.y + Math.sin(orbit * 1.3) * 5 - 3;
      }
      b.x = approach(b.x, tx, 1.3, dt);
      b.y = approach(b.y, ty, 1.3, dt);
      if (b.x < 2 || b.x > W - 2) b.a = Math.PI - b.a;
      if (b.y < 4 || b.y > H - 10) b.a = -b.a;
      b.x = clamp(b.x, 2, W - 2);
      b.y = clamp(b.y, 4, H - 10);
    }
  }

  function updateFlowers(dt) {
    for (const f of flowers) {
      if (f.grow < 1) {
        f.grow = Math.min(1, f.grow + dt / 2.6);
        if (!f.bloomed && f.grow > 0.78) {
          f.bloomed = true;
          const tip = flowerTip(f);
          burst(tip.x, tip.y, 12);
        }
      }
    }
  }

  function updateSnail(dt) {
    snail.t += dt;
    snail.x += snail.dir * 0.5 * dt;
    if (snail.x > W * 0.93) snail.dir = -1;
    if (snail.x < W * 0.6) snail.dir = 1;
  }

  function updateTrail() {
    if (pointer.inside && pointer.type === 'mouse' && pointer.speed > 8 && time - lastTrail > 0.025) {
      lastTrail = time;
      sparks.add({
        kind: 'glow', x: pointer.x + rand(-0.6, 0.6), y: pointer.y + rand(-0.6, 0.6),
        vx: rand(-2, 2), vy: rand(-4, -1), drag: 1, life: rand(0.6, 1.1), size: rand(1.2, 2), color: pick(POLLEN),
      });
    }
  }

  /* ---------- drawing ---------- */
  function drawSky(ctx) {
    // Morning sun: a wide warm haze, a bright core and slowly turning rays.
    // On arrival the sun climbs up from behind the hills.
    const up = rise(age, 0, 2.6);
    const sx = W * 0.8, sy = lerp(horizon + 6, Math.max(10, horizon * 0.28), up);
    const R = Math.min(W, H) * 0.035 + 2.5;
    glow(ctx, sx, sy, R * 3, SUN, 0.5 * (0.4 + 0.6 * up));
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(time * 0.05 * calm());
    ctx.strokeStyle = SUN;
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.2 + i * 1.7);
      ctx.globalAlpha = 0.25 + 0.35 * pulse;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 1.5, Math.sin(a) * R * 1.5);
      ctx.lineTo(Math.cos(a) * R * (2.6 + pulse), Math.sin(a) * R * (2.6 + pulse));
      ctx.stroke();
    }
    ctx.restore();
    const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, R);
    core.addColorStop(0, '#FFF6DE');
    core.addColorStop(0.7, SUN_CORE);
    core.addColorStop(1, SUN);
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(sx, sy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Clouds: soft clusters of light, made of a few overlapping glows.
    for (const c of clouds) {
      for (let i = 0; i < 5; i++) {
        const ox = (i - 2) * c.w * 0.18;
        const oy = -Math.abs(i - 2) * -0.9 + noise2(c.seed + i, time * 0.15) * 1.2;
        glow(ctx, c.x + ox, c.y + oy, c.w * (0.32 - Math.abs(i - 2) * 0.04), '#F4F0FF', 0.3 * rise(age, 0.6, 1.6));
      }
    }
    // A small flock crossing the sky.
    ctx.strokeStyle = '#CFC6E8';
    ctx.lineWidth = 0.5;
    for (const s of skyBirds) {
      const f = Math.sin(time * 9 + s.phase);
      const y = s.y + Math.sin(time * 2 + s.phase) * 0.6;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(s.x - 1.8, y - 0.9 * f);
      ctx.lineTo(s.x, y + 0.3);
      ctx.lineTo(s.x + 1.8, y - 0.9 * f);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Specks of light floating in the morning air.
    for (const m of motes) {
      glow(ctx, m.x, m.y, 1.2, '#FFE9B8', 0.18 + 0.2 * Math.sin(time * 1.5 + m.seed));
    }
  }

  function drawGround(ctx) {
    // Hills: just a glowing rim on the horizon; the ground itself stays black.
    ctx.strokeStyle = '#4FA960';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ridge.forEach((y, x) => (x ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawGrass(ctx) {
    // Blades are batched by colour band (one stroke() per band) for speed.
    const bands = 6;
    const amp = calm();
    // Grow-in: a wave of growth rolls outward from the bouquet.
    const growing = age < 3.5 && !reducedMotion();
    const bx = bouquet ? bouquet.x : W / 2;
    for (let band = 0; band < bands; band++) {
      const from = Math.floor((bladeCount * band) / bands);
      const to = Math.floor((bladeCount * (band + 1)) / bands);
      const d = (band + 0.5) / bands;
      for (let ci = 0; ci < GRASS_NEAR.length; ci++) {
        ctx.beginPath();
        for (let i = from; i < to; i++) {
          if (blades.c[i] !== ci) continue;
          const x = blades.x[i], y = blades.y[i];
          const h = growing ? blades.h[i] * rise(age, 0.15 + (Math.abs(x - bx) / W) * 1.3, 1.1) : blades.h[i];
          if (h < 0.2) continue;
          const bend = (wind(x, y) + Math.sin(time * 2.2 + blades.p[i]) * 0.12 * amp + push(x, y - h / 2)) * h * 0.32;
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + bend * 0.3, y - h * 0.55, x + bend, y - h + Math.abs(bend) * 0.25);
        }
        ctx.strokeStyle = d < 0.35 ? GRASS_FAR : GRASS_NEAR[ci];
        ctx.globalAlpha = lerp(0.45, 0.9, d);
        ctx.lineWidth = lerp(0.35, 0.6, d);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /* A flower's growth, including the scene's grow-in on arrival. */
  const growOf = (f) => (f.planted ? f.grow : Math.min(f.grow, rise(age, 1.1 + (f.phase % 1.8), 2.6, linear)));

  function flowerTip(f) {
    const g = easeOutCubic(clamp(growOf(f) / 0.6, 0, 1));
    const sway = wind(f.x, f.y) * 0.18 * f.h + Math.sin(time * 1.3 + f.phase) * 0.3 * calm() + push(f.x, f.y - f.h / 2, 10) * 0.8;
    return { x: f.x + (f.bend * f.h * 0.25 + sway) * g, y: f.y - f.h * g, g, sway };
  }

  function drawFlower(ctx, f) {
    const tip = flowerTip(f);
    const grow = growOf(f);
    if (grow < 0.04) {
      dot(ctx, f.x, f.y, 0.5, BUD, grow * 20); // a seed
      return;
    }
    const s = f.s;
    // Stem.
    const cx = f.x + f.bend * f.h * 0.1 + tip.sway * 0.4;
    const cy = f.y - f.h * tip.g * 0.55;
    ctx.strokeStyle = STEM;
    ctx.lineWidth = 0.55 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(f.x, f.y);
    ctx.quadraticCurveTo(cx, cy, tip.x, tip.y);
    ctx.stroke();
    // Leaves unfurl as it grows.
    for (const l of f.leaves) {
      const open = smoothstep(0.25, 0.6, grow);
      if (open <= 0) continue;
      const t = l.at;
      const lx = lerp(lerp(f.x, cx, t), lerp(cx, tip.x, t), t);
      const ly = lerp(lerp(f.y, cy, t), lerp(cy, tip.y, t), t);
      const ang = l.side > 0 ? -0.6 + tip.sway * 0.05 : Math.PI + 0.6 + tip.sway * 0.05;
      leaf(ctx, lx, ly, ang, l.len * open, 0.5 * s, STEM_DARK, 1, l.side > 0 ? 0.2 : -0.2);
    }
    // Bud, then the flower opening with a little overshoot.
    const open = grow < 0.6 ? 0 : easeOutBack(clamp((grow - 0.6) / 0.4, 0, 1));
    const rot = f.rot + tip.sway * 0.05;
    if (open < 0.3) {
      const bud = smoothstep(0.3, 0.6, grow);
      ctx.fillStyle = f.kind === 'lily' ? '#B9E39A' : '#D8F0C0';
      ctx.beginPath();
      ctx.ellipse(tip.x, tip.y - 0.6 * s, 0.7 * s * (0.4 + bud), 1.3 * s * (0.4 + bud), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (f.kind === 'lily') lily(ctx, tip.x, tip.y, f.r, rot, open, f.color, LILY_THROAT);
    else blossom(ctx, tip.x, tip.y, f.r, rot, open, WHITE, BLOSSOM_CENTRE);
  }

  function drawBouquet(ctx) {
    const b = bouquet;
    const w = wind(b.x, b.y) * 0.08;
    const p = push(b.x, b.y - 12 * b.s, 16) * 0.04;
    // Grow-in: the stalk rises, the foliage fans out, then each stem
    // reaches out to its place and its flower opens, centre first.
    const stalk = rise(age, 0.3, 1.0);
    if (stalk <= 0) return;
    const baseY = b.y;
    const topY = b.y - b.stemLen * stalk;

    // A faint glow behind the flowers.
    glow(ctx, b.x, b.y - 36 * b.s, 40 * b.s, '#FF8FBF', 0.08 * rise(age, 2, 2));

    // Stalk.
    ctx.strokeStyle = STEM;
    ctx.lineWidth = 1.1 * b.s;
    ctx.beginPath();
    ctx.moveTo(b.x, baseY);
    ctx.lineTo(b.x + w * 4, topY);
    ctx.stroke();

    // Foliage spray.
    for (const f of b.foliage) {
      const g = rise(age, 0.8 + f.phase * 0.06, 1.1, easeOutBack);
      if (g <= 0) continue;
      const ang = -Math.PI / 2 + f.ang + w + p + Math.sin(time * 1.4 + f.phase) * 0.05 * calm();
      leaf(ctx, b.x + w * 4, topY + 1, ang, f.len * g, f.w, f.color, f.a, 0.12);
    }
    // Flower stems and heads. The whole dome leans with the wind and
    // the cursor; each head also sways on its own.
    const ox = b.x + w * 4, oy = topY;
    const lean = w * 1.4 + p;
    for (const st of b.stems) {
      // Stems nearest the centre go first.
      const delay = 1.2 + Math.hypot(st.dx, st.dy * 0.6) / 60;
      const reach = rise(age, delay, 1.1);
      if (reach <= 0) continue;
      const open = rise(age, delay + 0.9, 0.9, easeOutBack);
      if (open > 0.6 && !st.popped) {
        st.popped = true;
        if (age < 8 && !reducedMotion()) st.burst = true;
      }
      const sway = Math.sin(time * 1.1 + st.phase) * 0.05 * calm();
      const k = lean + sway;
      const cs = Math.cos(k), sn = Math.sin(k);
      const dx = st.dx * b.s * reach, dy = st.dy * b.s * reach;
      const tx = ox + dx * cs - dy * sn;
      const ty = oy + dx * sn + dy * cs;
      ctx.strokeStyle = STEM;
      ctx.lineWidth = 0.4 * b.s;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.quadraticCurveTo(ox + (tx - ox) * 0.15, oy + (ty - oy) * 0.75, tx, ty);
      ctx.stroke();
      const rot = st.rot + time * 0.05 * calm() + sway;
      if (st.burst) { st.burst = false; burst(tx, ty, 10); }
      if (st.kind !== 'bud' && open < 0.35) {
        // Still a bud: a small green teardrop that swells.
        ctx.fillStyle = BUD;
        ctx.beginPath();
        ctx.ellipse(tx, ty, 0.6 * b.s, 1.5 * b.s * (0.5 + reach * 0.5), Math.atan2(ty - oy, tx - ox) + Math.PI / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (st.kind === 'lily') lily(ctx, tx, ty, st.r, rot, open, st.color, LILY_THROAT);
      else if (st.kind === 'blossom') blossom(ctx, tx, ty, st.r, rot, open, WHITE, BLOSSOM_CENTRE);
      else {
        ctx.fillStyle = BUD;
        ctx.beginPath();
        ctx.ellipse(tx, ty, 0.5 * b.s, 1.3 * b.s, Math.atan2(ty - oy, tx - ox) + Math.PI / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawDog(ctx, d) {
    const s = scaleAt(d.y);
    const walk = d.walking ? 1 : 0;
    const ph = d.stride * 0.9;
    const bob = walk * Math.abs(Math.sin(ph)) * 0.35;
    ctx.save();
    ctx.translate(d.x, d.y - bob * s);
    ctx.scale(d.dir * s, s);

    const dark = shade(d.color, -0.25);
    const light = shade(d.color, 0.2);
    // Tail: wags side to side (up and down in profile).
    const wag = Math.sin(d.wag) * (1.2 + d.happy * 1.6);
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5.6, -7);
    ctx.quadraticCurveTo(-8, -8.5 + wag * 0.3, -8.6, -11 + wag);
    ctx.stroke();
    // Legs (far pair darker).
    const leg = (x, off, col) => {
      const sw = walk * Math.sin(ph + off) * 0.5;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, -5);
      ctx.lineTo(x + Math.sin(sw) * 4.6, 0);
      ctx.stroke();
    };
    leg(-3.6, Math.PI, dark);
    leg(4, 0, dark);
    // Body.
    const g = ctx.createLinearGradient(0, -9.5, 0, -3.5);
    g.addColorStop(0, light);
    g.addColorStop(1, d.color);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -6.6, 6.2, 2.9, 0, 0, Math.PI * 2);
    ctx.fill();
    leg(-4.4, 0, d.color);
    leg(3.2, Math.PI, d.color);
    // Head, snout, ear.
    const tilt = d.happy * Math.sin(time * 3) * 0.15;
    ctx.translate(6.2, -9.4);
    ctx.rotate(tilt);
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(2.4, 0.9, 1.9, 1.3, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(-0.9, 0.4, 1.1, 2.3, 0.35 + Math.sin(d.wag * 0.5) * 0.1 * walk, 0, Math.PI * 2);
    ctx.fill();
    // Eye (closed and smiling when happy), nose, tongue.
    if (d.happy > 0.3) {
      ctx.strokeStyle = EYE;
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      ctx.arc(0.8, -0.6, 0.6, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.fillStyle = '#FF8FB0';
      ctx.beginPath();
      ctx.ellipse(2.6, 2.4, 0.6, 0.9 + Math.sin(time * 10) * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      dot(ctx, 0.9, -0.6, 0.55, EYE);
    }
    dot(ctx, 4.2, 0.5, 0.6, EYE);
    ctx.restore();
  }

  function rabbitPos(r) {
    if (!r.hop) return { x: r.x, y: r.y, air: 0 };
    const t = r.hop.t;
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    return {
      x: lerp(r.hop.x0, r.hop.x1, e),
      y: lerp(r.hop.y0, r.hop.y1, e) - Math.sin(Math.PI * t) * 4,
      air: Math.sin(Math.PI * t),
    };
  }
  function drawRabbit(ctx, r) {
    const p = rabbitPos(r);
    const s = scaleAt(p.y) * 0.95;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(r.dir * s, s);
    const light = shade(r.color, 0.2);
    // Body stretches while hopping.
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.ellipse(0, -2.6, 3.1 + p.air * 0.8, 2.4 - p.air * 0.4, -p.air * 0.3, 0, Math.PI * 2);
    ctx.fill();
    dot(ctx, -3, -3, 1.1, '#F6F2FF'); // tail
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(2.6, -5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Ears, twitching.
    const tw = r.twitch > 0 ? Math.sin(r.twitch * 40) * 0.2 : 0;
    for (const [ox, a] of [[1.9, -0.25 + tw], [2.9, 0.05 - p.air * 0.3]]) {
      ctx.save();
      ctx.translate(ox, -6.4);
      ctx.rotate(a);
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.ellipse(0, -2, 0.6, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    dot(ctx, 3.3, -5.3, 0.45, EYE);
    ctx.restore();
  }

  function drawBird(ctx, b) {
    if (b.state === 'away') return;
    const s = b.state === 'ground' ? scaleAt(b.y) : 0.9;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.dir * s, s);
    if (b.state === 'ground') {
      const peck = Math.max(0, Math.sin(b.peck * 3)) > 0.75 ? 1 : 0;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.ellipse(0, -1.4, 1.8, 1.2, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(1.6, -2.4 + peck * 1.2, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFC46A';
      ctx.beginPath();
      ctx.moveTo(2.5, -2.6 + peck * 1.2);
      ctx.lineTo(3.5, -2.2 + peck * 1.4);
      ctx.lineTo(2.5, -2 + peck * 1.2);
      ctx.fill();
      dot(ctx, 1.9, -2.7 + peck * 1.2, 0.3, EYE);
    } else {
      const f = Math.sin(time * 18);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.6, 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-2.6, -2.2 * f);
      ctx.lineTo(0, 0);
      ctx.lineTo(2.2, -2.2 * f);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawButterfly(ctx, b) {
    const flap = 0.25 + 0.75 * Math.abs(Math.sin(time * 11 + b.seed));
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = b.color;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * flap, 1);
      ctx.beginPath();
      ctx.ellipse(1.2, -0.7, 1.3, 1, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0.9, 0.7, 0.8, 0.7, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSnail(ctx) {
    const s = scaleAt(snail.y);
    const stretch = 1 + Math.sin(snail.t * 1.6) * 0.06; // it inches along
    ctx.save();
    ctx.translate(snail.x, snail.y);
    ctx.scale(snail.dir * s, s);
    // Body.
    ctx.fillStyle = '#E8C9A0';
    ctx.beginPath();
    ctx.ellipse(0.6 * stretch, -0.8, 3.6 * stretch, 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eye stalks, with a little wiggle (a quiet "click me").
    const wig = Math.sin(snail.t * 2.3) * 0.25;
    ctx.strokeStyle = '#E8C9A0';
    ctx.lineWidth = 0.35;
    for (const [dx, a] of [[0, 0], [0.7, 0.3]]) {
      ctx.beginPath();
      ctx.moveTo(3.3 * stretch + dx * 0.2, -1.2);
      ctx.lineTo(3.9 * stretch + dx + wig, -3.4 + a);
      ctx.stroke();
      dot(ctx, 3.9 * stretch + dx + wig, -3.5 + a, 0.35, '#FFF2E0');
    }
    // Shell: a glowing pink spiral.
    glow(ctx, -0.6, -2.9, 4.5, '#FF8FBF', 0.25);
    const g = ctx.createRadialGradient(-0.6, -2.9, 0.2, -0.6, -2.9, 2.4);
    g.addColorStop(0, '#FFE1EE');
    g.addColorStop(1, '#FF7FB6');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(-0.6, -2.9, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#B8477E';
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.2) {
      const r = 2.1 * (1 - a / (Math.PI * 5.4));
      const x = -0.6 + Math.cos(a) * r, y = -2.9 + Math.sin(a) * r;
      a ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function onSnail(x, y) {
    const s = scaleAt(snail.y);
    return Math.abs(x - snail.x) < 5.5 * s && y > snail.y - 6 * s && y < snail.y + 1.5;
  }

  /* ---------- the scene object ---------- */
  return {
    id: 'garden',
    label: 'A garden in the early morning: lilies, dogs, rabbits, birds and butterflies.',
    track: 'garden',
    accent: '#FFC76A', // morning gold

    resize(w, h) {
      const first = !initialised;
      const sx = w / W;
      const oldH = H, oldHorizon = horizon;
      W = w;
      H = h;
      layout();
      if (first) {
        populate();
        initialised = true;
        return;
      }
      // Keep everything roughly where it was, scaled to the new size.
      const remapY = (y) => horizon + ((y - oldHorizon) * (H - horizon)) / (oldH - oldHorizon);
      for (const f of flowers) { f.x *= sx; f.y = remapY(f.y); }
      for (const a of [...dogs, ...rabbits, ...birds]) {
        a.x *= sx;
        a.y = clamp(remapY(a.y), groundTop() + 2, groundBottom());
        a.hop = null;
      }
      for (const c of clouds) c.x *= sx;
      for (const m of motes) { m.x *= sx; m.y *= H / oldH; }
      bouquet = makeBouquet();
      snail.x *= sx;
      snail.y = remapY(snail.y);
    },

    enter() {
      age = 0;
      if (bouquet) for (const st of bouquet.stems) st.popped = false;
      if (api.firstHint) api.hint(api.firstHint);
    },

    update(dt) {
      time += dt;
      age += dt;
      updateSky(dt);
      updateFlowers(dt);
      updateDogs(dt);
      updateRabbits(dt);
      updateBirds(dt);
      updateButterflies(dt);
      updateSnail(dt);
      updateTrail();
      sparks.update(dt);
    },

    draw(ctx) {
      drawSky(ctx);
      drawGround(ctx);
      drawGrass(ctx);

      // Ground things, back to front: lower on screen = closer = on top.
      const things = [
        ...flowers.map((f) => ({ y: f.y, draw: () => drawFlower(ctx, f) })),
        { y: bouquet.y, draw: () => drawBouquet(ctx) },
        ...dogs.map((d) => ({ y: d.y, draw: () => drawDog(ctx, d) })),
        ...rabbits.map((r) => ({ y: r.hop ? lerp(r.hop.y0, r.hop.y1, r.hop.t) : r.y, draw: () => drawRabbit(ctx, r) })),
        ...birds.map((b) => ({ y: b.state === 'ground' ? b.y : 1e9, draw: () => drawBird(ctx, b) })),
        { y: snail.y, draw: () => drawSnail(ctx) },
      ];
      things.sort((a, b) => a.y - b.y);
      for (const t of things) t.draw();

      for (const b of butterflies) drawButterfly(ctx, b);
      sparks.draw(ctx);
    },

    tap(x, y) {
      if (onSnail(x, y)) {
        burst(snail.x, snail.y - 3, 16);
        api.showNote('garden');
        return;
      }
      for (const d of dogs) {
        const s = scaleAt(d.y);
        if (Math.abs(x - d.x) < 8.5 * s && y > d.y - 13 * s && y < d.y + 1) {
          d.happy = 1;
          hearts(x, d.y - 12 * s, 4);
          return;
        }
      }
      for (const b of birds) {
        if (b.state === 'ground' && dist(x, y, b.x, b.y - 1.5) < 4) { takeOff(b); return; }
      }
      if (onGround(y) && y > horizon + 2) {
        // Plant a flower. The oldest planted ones retire if there are many.
        flowers.push(makeFlower(x, y, true));
        const planted = flowers.filter((f) => f.planted);
        if (planted.length > 60) flowers.splice(flowers.indexOf(planted[0]), 1);
        for (let i = 0; i < 6; i++) {
          sparks.add({ x, y, vx: rand(-6, 6), vy: rand(-8, -3), g: 30, drag: 1, life: 0.5, size: 0.4, color: '#C9A27A' });
        }
        api.dismissHint();
      } else {
        burst(x, y, 12); // a little sparkle in the sky
      }
    },

    secretSpot() {
      return { x: snail.x, y: snail.y - 2.5 };
    },

    cursor(x, y) {
      if (onSnail(x, y)) return 'pointer';
      return onGround(y) ? 'pointer' : 'default';
    },
  };
}

/* Lighten (amount > 0) or darken (< 0) a "#RRGGBB" colour. */
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.round(clamp(amount > 0 ? c + (255 - c) * amount : c * (1 + amount), 0, 255));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
