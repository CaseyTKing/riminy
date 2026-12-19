/* ==========================================================================
   Scene 7: the starry night.

   A sky full of twinkling stars and the band of the Milky Way above a
   dark hill with a lone tree. On arrival the stars blink on, the moon
   rises over the hill and two constellations draw themselves: her
   initial and a heart.

   - Move the cursor: nearby stars brighten and join up to it, like a
     constellation you're drawing.
   - Tap the sky: a shooting star streaks away from there. Others fall
     by themselves now and then.
   - Secret: one small pink star near the moon that pulses differently
     from all the others.
   ========================================================================== */

import { rand, pick, lerp, clamp, dist, seeded, noise2, fbm, easeOutBack, easeInOutCubic, reducedMotion, rise } from '../core/util.js';
import { glow, dot, partial, Sparks } from '../core/draw.js';

const STAR = ['#FFFFFF', '#DDE6FF', '#FFF1D6', '#C9D6FF'];
const NEBULA = ['#8A5CC9', '#5C8AC9', '#C95CA8'];
const LINE = '#B5A8FF';
const MOON = '#F2F0FF';
const RIM = '#6E78C9';
const SECRET = '#FF8FBF';

/* Constellation shapes, in a unit box (0..1), as polylines. */
const LETTER_R = [
  [[0, 1], [0, 0], [0.55, 0], [0.75, 0.13], [0.75, 0.36], [0.55, 0.5], [0, 0.5]],
  [[0.32, 0.5], [0.8, 1]],
];
function heartLine(n = 14) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(a), 3);
    const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    pts.push([0.5 + x / 34, 0.45 - y / 34]);
  }
  return [pts];
}

export default function createStars(api) {
  const { pointer } = api;
  let W = 120, H = 80, time = 0, age = 99;
  let ground = 70, S = 1;
  let stars = [], milky = [], nebulae = [], hill = [], tree = [], constellations = [];
  let moon = { x: 0, y: 0, r: 4 }, secret = { x: 0, y: 0 };
  let shooters = [], nextShooter = 4;
  let hinted = false;
  const sparks = new Sparks(200);

  const calm = () => (reducedMotion() ? 0.25 : 1);
  const present = () => pointer.inside || performance.now() - pointer.moved < 2500;

  /* ---------- layout ---------- */
  function layout() {
    const portrait = H > W * 1.2;
    ground = H * (portrait ? 0.86 : 0.84);
    S = clamp(Math.min(W / 200, H / 130), 0.75, 1.3);
    const rng = seeded(17);

    // Stars: at least half a cell across, or they blur away. A few bright ones get spikes.
    stars = Array.from({ length: Math.round(W * ground * 0.011) }, () => {
      const roll = rng();
      const big = roll < 0.07, spike = roll < 0.018;
      return {
        x: rng() * W, y: rng() * (ground - 4), r: big ? 0.75 + rng() * 0.45 : 0.42 + rng() * 0.25,
        c: STAR[Math.floor(rng() * STAR.length)], p: rng() * 6, sp: 0.8 + rng() * 2.5, big, spike,
      };
    });

    // The Milky Way: a diagonal band of dust, densest along its middle and where the noise is high.
    milky = [];
    const span = portrait ? W * 0.42 : H * 0.36;
    for (let i = 0; i < W * 20; i++) {
      const t = rng();
      const g = (rng() + rng() + rng() - 1.5) / 1.5; // roughly normal, -1..1
      const across = g * span * 0.5;
      const x = lerp(-W * 0.1, W * 1.1, t) + across * 0.5;
      const y = lerp(ground * 0.95, -ground * 0.1, t) + across;
      if (y > ground - 2 || y < -2 || x < -2 || x > W + 2) continue;
      const n = fbm(x * 0.04 + 7, y * 0.05, 4);
      const lane = Math.abs(g + 0.15) < 0.12 ? 0.35 : 1; // a dark dust lane down the middle
      const a = (0.3 + Math.max(0, n) * 1.2) * (1 - Math.abs(g) * 0.6) * lane;
      if (a < 0.12) continue;
      milky.push({ x, y, r: 0.45 + rng() * 0.35, a: Math.min(0.85, a), c: rng() < 0.6 ? '#DDE6FF' : rng() < 0.5 ? '#E3C9FF' : '#FFE3C9', p: rng() * 6 });
    }
    // Soft coloured clouds along the band (small and faint: big strong glows turn into rings).
    nebulae = Array.from({ length: 7 }, (_, i) => {
      const t = (i + 0.3 + rng() * 0.4) / 7;
      const off = (rng() - 0.5) * span * 0.4;
      return { x: lerp(-W * 0.1, W * 1.1, t) + off * 0.5, y: lerp(ground * 0.95, -ground * 0.1, t) + off, r: span * (0.25 + rng() * 0.2), c: NEBULA[i % 3] };
    });

    const peak = 13 * S, hx = W * (portrait ? 0.32 : 0.28);
    const hillY = (x) => ground - peak * Math.exp(-Math.pow((x - hx) / (W * 0.26), 2)) + Math.sin(x * 0.08) * 0.6;
    hill = [];
    for (let x = -2; x <= W + 2; x += 1) hill.push({ x, y: hillY(x), blade: 1 + rng() * 1.8, lean: rng() - 0.5 });

    // A lone tree on the hill: recursive branches, drawn as rim-lit lines, with buds at the tips.
    tree = [];
    const tx = hx, ty = hillY(hx) + 0.5;
    const branch = (x0, y0, ang, len, depth) => {
      const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
      tree.push({ x0, y0, x1, y1, w: Math.max(0.55, (2.6 - depth * 0.42) * S), tip: depth === 6, depth });
      if (depth < 6) {
        branch(x1, y1, ang - 0.3 - rng() * 0.3, len * (0.7 + rng() * 0.08), depth + 1);
        branch(x1, y1, ang + 0.28 + rng() * 0.3, len * (0.68 + rng() * 0.08), depth + 1);
      }
    };
    branch(tx, ty, -Math.PI / 2 + 0.05, 11 * S, 0);

    moon = { x: W * (portrait ? 0.72 : 0.8), y: ground * (portrait ? 0.16 : 0.22), r: (portrait ? 8 : 9.5) * S };
    secret = { x: moon.x - moon.r * 2.1, y: moon.y + moon.r * 1.5 };

    // Constellations: her initial on one side, a heart on the other.
    const size = Math.min(H * 0.32, W * (portrait ? 0.36 : 0.18));
    const place = (shape, ox, oy, sx, sy, delay) => ({
      delay,
      lines: shape.map((line) => line.map(([u, v]) => ({ x: ox + u * sx, y: oy + v * sy }))),
    });
    constellations = [
      place(LETTER_R, W * (portrait ? 0.14 : 0.2), ground * 0.12, size * 0.75, size, 2.2),
      place(heartLine(), W * (portrait ? 0.48 : 0.58), ground * (portrait ? 0.38 : 0.44), size, size, 3.4),
    ];
  }

  function shoot(x, y, dir = 1) {
    const a = dir > 0 ? rand(0.35, 0.7) : Math.PI - rand(0.35, 0.7);
    shooters.push({ x, y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, life: 0.9, age: 0, trail: [] });
  }

  /* ---------- drawing ---------- */
  function drawSky(ctx) {
    const k = rise(age, 0.3, 2.5);
    for (const n of nebulae) glow(ctx, n.x, n.y, n.r, n.c, 0.1 * k);
    // The band sweeps in from the bottom-left corner.
    for (const m of milky) {
      const on = rise(age, 0.4 + ((m.x / W) + (1 - m.y / ground)) * 0.9, 0.8);
      if (on <= 0) continue;
      ctx.globalAlpha = m.a * on * (0.8 + 0.2 * Math.sin(time * 0.7 + m.p));
      ctx.fillStyle = m.c;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Stars blink on, top first.
    for (const s of stars) {
      const on = rise(age, (s.y / ground) * 1.6 + (s.p % 1) * 0.6, 0.5);
      if (on <= 0) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * s.sp + s.p);
      let near = 0;
      if (present()) near = Math.max(0, 1 - dist(s.x, s.y, pointer.x, pointer.y) / 14);
      const a = (0.45 + 0.55 * tw) * on;
      if (s.big || near > 0) glow(ctx, s.x, s.y, (s.r + near) * 4, s.c, (0.3 + near * 0.4) * on);
      if (s.spike) {
        // Diffraction spikes: a thin cross that breathes with the twinkle.
        const L = (3 + 2.5 * tw) * S;
        ctx.strokeStyle = s.c;
        ctx.lineWidth = 0.45;
        ctx.globalAlpha = 0.7 * on;
        ctx.beginPath();
        ctx.moveTo(s.x - L, s.y); ctx.lineTo(s.x + L, s.y);
        ctx.moveTo(s.x, s.y - L * 0.8); ctx.lineTo(s.x, s.y + L * 0.8);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      dot(ctx, s.x, s.y, s.r + near * 0.5, s.c, Math.min(1, a + near));
    }
  }

  function drawCursorLines(ctx) {
    if (!present() || pointer.y > ground) return;
    const near = stars
      .map((s) => ({ s, d: dist(s.x, s.y, pointer.x, pointer.y) }))
      .filter((o) => o.d < 18)
      .sort((a, b) => a.d - b.d)
      .slice(0, 4);
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 0.3;
    for (const { s, d } of near) {
      ctx.globalAlpha = (1 - d / 18) * 0.8;
      ctx.beginPath();
      ctx.moveTo(pointer.x, pointer.y);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawConstellations(ctx) {
    for (const c of constellations) {
      const t = rise(age, c.delay, 2.2, easeInOutCubic);
      if (t <= 0) continue;
      ctx.strokeStyle = LINE;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // A dark band behind the line keeps it readable over the Milky Way.
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.85;
      for (const line of c.lines) partial(ctx, line, t);
      for (const line of c.lines) line.forEach((p, i) => i / (line.length - 1) <= t + 0.001 && dot(ctx, p.x, p.y, 2.6, '#000', 0.85));
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 0.9;
      ctx.globalAlpha = 0.7 + 0.15 * Math.sin(time * 0.8);
      for (const line of c.lines) partial(ctx, line, t);
      ctx.globalAlpha = 1;
      for (const line of c.lines) {
        line.forEach((p, i) => {
          if (i / (line.length - 1) > t + 0.001) return;
          const tw = 0.7 + 0.3 * Math.sin(time * 2 + p.x);
          glow(ctx, p.x, p.y, 4, '#DDE6FF', 0.45 * tw);
          dot(ctx, p.x, p.y, 1.0, '#FFFFFF', tw);
        });
      }
    }
  }

  function drawMoon(ctx) {
    const up = rise(age, 0.4, 2.6, easeInOutCubic);
    if (up <= 0) return;
    const y = lerp(ground + moon.r * 2, moon.y, up);
    const r = moon.r;
    // Halo: one faint wide glow and a tighter brighter ring (big strong glows render as boxes).
    glow(ctx, moon.x, y, r * 2.6, '#C9D6FF', 0.07 * up);
    glow(ctx, moon.x, y, r * 1.45, '#E6ECFF', 0.35 * up);
    // The disc, lit from the upper right so it reads as a sphere.
    const g = ctx.createRadialGradient(moon.x + r * 0.35, y - r * 0.35, r * 0.1, moon.x, y, r);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.6, MOON);
    g.addColorStop(1, '#B9BCE0');
    ctx.globalAlpha = up;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(moon.x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // Maria and craters: darker patches, clipped to the disc.
    ctx.save();
    ctx.clip();
    for (const [dx, dy, cr, a] of [[-0.35, -0.2, 0.32, 0.55], [0.25, 0.3, 0.38, 0.5], [0.15, -0.5, 0.16, 0.6], [-0.15, 0.55, 0.14, 0.5], [0.55, -0.05, 0.12, 0.45]]) {
      ctx.globalAlpha = a * up;
      ctx.fillStyle = '#8D8FB8';
      ctx.beginPath();
      ctx.arc(moon.x + dx * r, y + dy * r, cr * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawSecret(ctx) {
    const on = rise(age, 3, 1);
    if (on <= 0) return;
    // A slow heartbeat: two quick pulses, then a rest.
    const t = time % 2.2;
    const beat = Math.max(0, Math.sin(Math.min(t, 0.6) * Math.PI / 0.3)) * (t < 0.6 ? 1 : 0);
    glow(ctx, secret.x, secret.y, 3 + beat * 2, SECRET, (0.3 + beat * 0.4) * on);
    dot(ctx, secret.x, secret.y, 0.55 + beat * 0.25, '#FFD1E6', on);
  }

  function drawGround(ctx) {
    const k = rise(age, 0, 1);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(-2, H);
    for (const p of hill) ctx.lineTo(p.x, p.y);
    ctx.lineTo(W + 2, H);
    ctx.fill();
    ctx.strokeStyle = RIM;
    ctx.lineWidth = 0.7;
    ctx.globalAlpha = 0.75 * k;
    ctx.beginPath();
    hill.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    // Grass along the ridge grows up from the left and stirs in the breeze.
    const grass = rise(age, 0.2, 1.8);
    ctx.lineWidth = 0.5;
    ctx.lineCap = 'round';
    for (const p of hill) {
      const g = clamp(grass * 1.6 - (p.x / W) * 0.6, 0, 1);
      if (g <= 0) continue;
      const len = p.blade * g * S;
      const sway = (Math.sin(time * 1.3 + p.x * 0.15) * 0.5 + p.lean) * len * 0.6 * calm();
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + sway, p.y - len);
      ctx.stroke();
    }
    // The tree grows branch by branch, then sways very slightly.
    ctx.strokeStyle = '#8892E6';
    const grow = rise(age, 0.6, 2.2);
    for (const b of tree) {
      const k2 = clamp(grow * 7 - b.depth, 0, 1);
      if (k2 <= 0) continue;
      const sway = Math.sin(time * 0.6 + b.y1 * 0.1) * b.depth * 0.08 * calm();
      const x1 = lerp(b.x0, b.x1 + sway, k2), y1 = lerp(b.y0, b.y1, k2);
      ctx.lineWidth = b.w;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(b.x0, b.y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      // Buds glow on at the tips once a branch is fully grown.
      if (b.tip && k2 >= 1) {
        const bud = rise(age, 2.6 + (b.x1 % 1), 0.6);
        const tw = 0.75 + 0.25 * Math.sin(time * 1.5 + b.x1);
        dot(ctx, x1, y1, 0.6, '#C9B8FF', bud * tw);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawShooters(ctx) {
    ctx.lineCap = 'round';
    for (const s of shooters) {
      const k = 1 - s.age / s.life;
      for (let i = 1; i < s.trail.length; i++) {
        const a = (i / s.trail.length) * k;
        ctx.strokeStyle = '#FFFFFF';
        ctx.globalAlpha = a;
        ctx.lineWidth = 0.2 + a * 0.6;
        ctx.beginPath();
        ctx.moveTo(s.trail[i - 1].x, s.trail[i - 1].y);
        ctx.lineTo(s.trail[i].x, s.trail[i].y);
        ctx.stroke();
      }
      glow(ctx, s.x, s.y, 2.5, '#DDE6FF', 0.6 * k);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- the scene ---------- */
  return {
    id: 'stars',
    label: 'A starry night: the Milky Way, a moon over a hill with a lone tree, shooting stars and constellations.',
    track: 'stars',
    accent: '#B5A8FF',

    resize(w, h) {
      W = w;
      H = h;
      layout();
    },

    enter() {
      age = 0;
      nextShooter = 4.5;
    },

    update(dt) {
      time += dt;
      age += dt;
      if (!hinted && age > 5.5) {
        hinted = true;
        api.hint('Tap the sky to make a wish.');
      }
      nextShooter -= dt;
      if (nextShooter < 0 && !reducedMotion()) {
        nextShooter = rand(4, 9);
        shoot(rand(W * 0.1, W * 0.7), rand(2, ground * 0.35), Math.random() < 0.7 ? 1 : -1);
      }
      for (const s of shooters) {
        s.age += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 14) s.trail.shift();
      }
      shooters = shooters.filter((s) => s.age < s.life);
      sparks.update(dt);
    },

    draw(ctx) {
      drawSky(ctx);
      drawConstellations(ctx);
      drawCursorLines(ctx);
      drawMoon(ctx);
      drawSecret(ctx);
      drawShooters(ctx);
      drawGround(ctx);
      sparks.draw(ctx);
    },

    tap(x, y) {
      if (dist(x, y, secret.x, secret.y) < 3.5) {
        for (let i = 0; i < 10; i++) sparks.add({ kind: 'heart', x: secret.x, y: secret.y, vx: rand(-8, 8), vy: rand(-8, 4), drag: 2, life: 1.2, size: 1.4, color: pick(['#FF8FBF', '#FFB3D1']) });
        api.showNote('stars');
        return;
      }
      if (y < ground) {
        shoot(x, y, x < W / 2 ? 1 : -1);
        for (let i = 0; i < 8; i++) sparks.add({ kind: 'glow', x, y, vx: rand(-5, 5), vy: rand(-5, 5), drag: 2, life: 0.8, size: 1.2, color: '#DDE6FF' });
        api.dismissHint();
      }
    },

    secretSpot() {
      return { x: secret.x, y: secret.y };
    },

    cursor(x, y) {
      return dist(x, y, secret.x, secret.y) < 3.5 ? 'pointer' : 'default';
    },
  };
}
