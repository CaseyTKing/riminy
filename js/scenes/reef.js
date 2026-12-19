/* ==========================================================================
   Scene 5: the reef.

   Underwater: beams of light slant down from the surface, kelp sways,
   coral grows on the sandy floor and a school of little fish swims about.
   On arrival the light fades in, kelp and coral grow up from the floor,
   the fish swim in from the sides and the jellyfish drift up.

   - Fish school together (a simple "boids" flock) and scatter away from
     the cursor, then regroup.
   - Jellyfish pulse along and drift gently away from the cursor. Tap one
     and it glows.
   - Tap anywhere: a burst of bubbles.
   - Secret: the clam on the floor. It opens now and then to show a pearl.
   ========================================================================== */

import { rand, pick, lerp, clamp, dist, seeded, noise2, approach, easeOutBack, reducedMotion, rise } from '../core/util.js';
import { glow, dot, Sparks } from '../core/draw.js';

const RAY = '#9FE8F0';
const SAND = '#C9B48A';
const KELP = ['#3FA552', '#58C463', '#2E8B45'];
const CORALS = ['#FF7A8A', '#FF9A5C', '#C78BFF', '#FF6FB0'];
const SCHOOL = ['#7FD8FF', '#FFE08A'];
const JELLY = ['#FFB3E6', '#C9B3FF', '#9FE8F0'];
const BUBBLE = '#DDF8FF';

export default function createReef(api) {
  const { pointer } = api;
  let W = 120, H = 80, time = 0, age = 99;
  let floor = 70, S = 1;
  let rays = [], kelp = [], corals = [], fish = [], bigFish = [], jellies = [], dunes = [];
  let clam = { x: 0, y: 0, open: 0, t: 0 };
  let hinted = false;
  const bubbles = new Sparks(300);
  const sparks = new Sparks(200);

  const calm = () => (reducedMotion() ? 0.25 : 1);
  const present = () => pointer.inside || performance.now() - pointer.moved < 2500;

  /* ---------- layout ---------- */
  function layout() {
    const portrait = H > W * 1.2;
    floor = H * (portrait ? 0.84 : 0.86);
    S = clamp(Math.min(W / 200, H / 130), 0.6, 1.3);
    const rng = seeded(8);

    rays = Array.from({ length: 6 }, (_, i) => ({ x: (i + 0.3 + rng() * 0.4) * (W / 6), w: (6 + rng() * 10) * S, p: rng() * 6 }));

    dunes = [];
    for (let x = -2; x <= W + 2; x += 2) dunes.push({ x, y: floor + Math.sin(x * 0.04 + 1) * 2 + Math.sin(x * 0.13) * 0.8 });

    kelp = [];
    const nk = Math.max(4, Math.round(W / 26));
    for (let i = 0; i < nk; i++) {
      const x = (i + rng()) * (W / nk);
      kelp.push({ x, h: (floor - H * 0.15) * (0.35 + rng() * 0.55), c: pick(KELP), p: rng() * 6, delay: rng() * 0.8 });
    }

    // Branching coral: a list of segments, each with the "time" it grows at.
    corals = [];
    const nc = portrait ? 3 : 4;
    for (let i = 0; i < nc; i++) {
      const x = ((i + 0.5) / nc) * W + (rng() - 0.5) * 12;
      const color = CORALS[i % CORALS.length];
      const kind = i % 3 === 1 ? 'brain' : i % 3 === 2 ? 'fan' : 'branch';
      const c = { x, y: floor, color, kind, segs: [], size: (24 + rng() * 10) * S, delay: rng() * 0.6 };
      if (kind === 'branch') {
        const grow = (x0, y0, ang, len, depth, t0) => {
          const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
          c.segs.push({ x0, y0, x1, y1, w: Math.max(0.6, 2.4 - depth * 0.45) * S, t0, t1: t0 + 0.25 });
          if (depth < 4) {
            const n = depth < 1 ? 3 : 2;
            for (let k = 0; k < n; k++) grow(x1, y1, ang + (k - (n - 1) / 2) * 0.55 + (rng() - 0.5) * 0.3, len * 0.72, depth + 1, t0 + 0.25);
          }
        };
        grow(x, floor, -Math.PI / 2, c.size * 0.35, 0, 0);
      } else if (kind === 'fan') {
        for (let k = 0; k < 13; k++) {
          const a = -Math.PI / 2 + (k / 12 - 0.5) * 1.8;
          c.segs.push({ x0: x, y0: floor, x1: x + Math.cos(a) * c.size, y1: floor + Math.sin(a) * c.size * 0.95, w: 0.6 * S, t0: (k % 4) * 0.1, t1: 0.9 });
        }
      }
      corals.push(c);
    }

    clam.x = W * (portrait ? 0.68 : 0.62);
    clam.y = floor + 1;
  }

  function populate() {
    const n = W > 150 ? 60 : 34;
    fish = Array.from({ length: n }, (_, i) => {
      const fromLeft = i % 2 === 0;
      return {
        x: fromLeft ? rand(-40, -5) : rand(W + 5, W + 40), y: rand(H * 0.2, floor - 12),
        vx: fromLeft ? 14 : -14, vy: 0, c: SCHOOL[i % 7 === 0 ? 1 : 0], seed: rand(0, 99),
      };
    });
    bigFish = Array.from({ length: 2 }, (_, i) => ({ x: i ? W + 20 : -20, y: rand(H * 0.3, floor - 18), dir: i ? -1 : 1, p: rand(0, 6), color: i ? '#FFB38A' : '#B3A6FF' }));
    jellies = Array.from({ length: W > 150 ? 3 : 2 }, (_, i) => ({ x: rand(W * 0.15, W * 0.85), y: H + 10 + i * 12, vx: 0, vy: 0, c: JELLY[i % 3], p: rand(0, 6), glow: 0 }));
  }

  /* ---------- update ---------- */
  function updateFish(dt) {
    // The school's wandering goal.
    const gx = W / 2 + noise2(1.3, time * 0.07) * W * 0.4;
    const gy = lerp(H * 0.2, floor - 12, 0.5 + noise2(7.1, time * 0.07) * 0.6);
    const here = present();
    for (const f of fish) {
      let ax = 0, ay = 0, cx = 0, cy = 0, vx = 0, vy = 0, n = 0;
      for (const o of fish) {
        if (o === f) continue;
        const dx = o.x - f.x, dy = o.y - f.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 225) continue;
        n++;
        cx += o.x; cy += o.y; vx += o.vx; vy += o.vy;
        if (d2 < 14) { ax -= dx / (d2 + 0.1) * 8; ay -= dy / (d2 + 0.1) * 8; } // personal space
      }
      if (n) {
        ax += (cx / n - f.x) * 0.8 + (vx / n - f.vx) * 0.9;
        ay += (cy / n - f.y) * 0.8 + (vy / n - f.vy) * 0.9;
      }
      ax += (gx - f.x) * 0.12;
      ay += (gy - f.y) * 0.12;
      if (here) {
        const d = dist(f.x, f.y, pointer.x, pointer.y);
        if (d < 18) {
          const k = (1 - d / 18) * 260;
          ax += ((f.x - pointer.x) / (d + 0.1)) * k;
          ay += ((f.y - pointer.y) / (d + 0.1)) * k;
        }
      }
      if (f.y < 6) ay += 30;
      if (f.y > floor - 6) ay -= 30;
      f.vx += ax * dt;
      f.vy += ay * dt;
      const sp = Math.hypot(f.vx, f.vy);
      const max = 26, min = 7;
      const k = sp > max ? max / sp : sp < min ? min / (sp + 0.01) : 1;
      f.vx *= k;
      f.vy *= k;
      f.x += f.vx * dt * calm();
      f.y += f.vy * dt * calm();
    }
  }

  function updateJellies(dt) {
    for (const j of jellies) {
      // Pulse: a quick push upward each beat, then a slow sink.
      const beat = Math.max(0, Math.sin(time * 1.6 + j.p));
      j.vy = approach(j.vy, -beat * 6 + 1.2, 2, dt);
      j.vx = approach(j.vx, noise2(j.p, time * 0.2) * 3, 1, dt);
      if (present()) {
        const d = dist(j.x, j.y, pointer.x, pointer.y);
        if (d < 16) {
          j.vx += ((j.x - pointer.x) / d) * 20 * dt;
          j.vy += ((j.y - pointer.y) / d) * 20 * dt;
        }
      }
      j.x += j.vx * dt * calm();
      j.y += j.vy * dt * calm();
      if (j.y < -12) { j.y = H + 10; j.x = rand(W * 0.1, W * 0.9); }
      j.x = clamp(j.x, 4, W - 4);
      j.glow = Math.max(0, j.glow - dt * 0.5);
    }
  }

  /* ---------- drawing ---------- */
  function drawLight(ctx) {
    const k = rise(age, 0, 1.8);
    // The surface: a bright rippling line at the top.
    ctx.strokeStyle = RAY;
    ctx.lineWidth = 0.6;
    ctx.globalAlpha = 0.6 * k;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 1.5) {
      const y = 2.5 + Math.sin(x * 0.15 + time * 1.5) * 0.8 + noise2(x * 0.1, time * 0.5) * 0.8;
      x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    // Slanting beams that slowly brighten and fade.
    for (const r of rays) {
      const a = (0.06 + 0.05 * Math.sin(time * 0.4 + r.p)) * k;
      const g = ctx.createLinearGradient(0, 0, 0, floor);
      g.addColorStop(0, `rgba(159,232,240,${a * 2})`);
      g.addColorStop(1, 'rgba(159,232,240,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(r.x - r.w / 2, 0);
      ctx.lineTo(r.x + r.w / 2, 0);
      ctx.lineTo(r.x + r.w / 2 + floor * 0.35, floor);
      ctx.lineTo(r.x - r.w / 2 + floor * 0.35 - r.w, floor);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloor(ctx) {
    const up = rise(age, 0.2, 1.2);
    const off = (1 - up) * 12;
    ctx.fillStyle = SAND;
    ctx.globalAlpha = 0.09;
    ctx.beginPath();
    ctx.moveTo(-2, H);
    for (const p of dunes) ctx.lineTo(p.x, p.y + off);
    ctx.lineTo(W + 2, H);
    ctx.fill();
    ctx.strokeStyle = SAND;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    dunes.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y + off) : ctx.moveTo(p.x, p.y + off)));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawKelp(ctx) {
    for (const k of kelp) {
      const g = rise(age, 0.6 + k.delay, 1.8);
      if (g <= 0) continue;
      const h = k.h * g;
      const segs = 14;
      ctx.strokeStyle = k.c;
      ctx.lineWidth = 1.3 * S;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      let px = k.x, py = floor;
      ctx.moveTo(px, py);
      const pts = [];
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        // A wave travels up the strand; the cursor nudges it aside.
        let sway = Math.sin(time * 1.2 - t * 3 + k.p) * t * 4 * calm();
        if (pointer.inside) {
          const d = Math.abs(pointer.x - k.x);
          if (d < 10 && pointer.y < floor && pointer.y > floor - h) sway += (k.x > pointer.x ? 1 : -1) * (1 - d / 10) * 5 * t;
        }
        px = k.x + sway;
        py = floor - h * t;
        ctx.lineTo(px, py);
        pts.push({ x: px, y: py, t });
      }
      ctx.stroke();
      // Leaves: little blades alternating along the strand.
      ctx.fillStyle = k.c;
      pts.forEach((p, i) => {
        if (i % 2) return;
        const side = i % 4 ? 1 : -1;
        ctx.beginPath();
        ctx.ellipse(p.x + side * 2 * S, p.y, 2.4 * S, 0.9 * S, side * 0.6, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
  }

  function drawCorals(ctx) {
    for (const c of corals) {
      const t = (age - 1 - c.delay) / 1.6;
      const grow = reducedMotion() ? 2 : t;
      if (grow <= 0) continue;
      ctx.strokeStyle = c.color;
      ctx.lineCap = 'round';
      if (c.kind === 'brain') {
        const g = clamp(grow, 0, 1);
        const r = c.size * 0.55 * easeOutBack(g);
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, r, r * 0.75, 0, Math.PI, 0);
        ctx.fill();
        // Wiggly grooves.
        ctx.strokeStyle = '#2A0A14';
        ctx.lineWidth = 0.4;
        for (let k = 1; k < 4; k++) {
          ctx.beginPath();
          for (let a = Math.PI; a <= Math.PI * 2; a += 0.15) {
            const rr = r * (k / 4) + Math.sin(a * 9 + k) * 0.5;
            const px = c.x + Math.cos(a) * rr, py = c.y + Math.sin(a) * rr * 0.75;
            a === Math.PI ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        continue;
      }
      for (const s of c.segs) {
        const k = clamp((grow - s.t0) / (s.t1 - s.t0), 0, 1);
        if (k <= 0) continue;
        const sway = c.kind === 'fan' ? Math.sin(time * 0.9 + s.x1 * 0.2) * 0.6 * calm() : 0;
        ctx.lineWidth = s.w;
        ctx.beginPath();
        ctx.moveTo(s.x0, s.y0);
        ctx.lineTo(lerp(s.x0, s.x1 + sway, k), lerp(s.y0, s.y1, k));
        ctx.stroke();
        if (c.kind === 'branch' && k >= 1 && s.w < 0.9 * S) dot(ctx, s.x1, s.y1, 0.9 * S, shade2(c.color)); // glowing tips
      }
      if (c.kind === 'fan') {
        // Cross threads make it a net.
        ctx.lineWidth = 0.3;
        ctx.globalAlpha = 0.6;
        for (let r = 0.35; r < 1; r += 0.22) {
          ctx.beginPath();
          c.segs.forEach((s, i) => {
            const k = clamp((grow - s.t0) / (s.t1 - s.t0), 0, 1);
            if (k < r) return;
            const px = lerp(s.x0, s.x1, r), py = lerp(s.y0, s.y1, r);
            i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          });
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
  }
  const shade2 = (hex) => (hex === '#C78BFF' ? '#F0DDFF' : '#FFE3D1');

  function drawFish(ctx) {
    for (const f of fish) {
      const a = Math.atan2(f.vy, f.vx);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(a);
      ctx.fillStyle = f.c;
      const wag = Math.sin(time * 14 + f.seed) * 0.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.2 * S, 1 * S, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-1.8 * S, 0);
      ctx.lineTo(-3.4 * S, (-1.1 + wag) * S);
      ctx.lineTo(-3.4 * S, (1.1 + wag) * S);
      ctx.fill();
      ctx.restore();
    }
    // Two bigger angelfish cruise slowly across.
    for (const b of bigFish) {
      const s = S * 1.8;
      ctx.save();
      ctx.translate(b.x, b.y + Math.sin(time * 0.8 + b.p) * 2);
      ctx.scale(b.dir * s, s);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(3, 0);
      ctx.quadraticCurveTo(0, -4.5, -2.5, 0);
      ctx.quadraticCurveTo(0, 4.5, 3, 0);
      ctx.fill();
      ctx.beginPath(); // tail
      ctx.moveTo(-2, 0);
      ctx.lineTo(-4, -1.6 + Math.sin(time * 6) * 0.3);
      ctx.lineTo(-4, 1.6 + Math.sin(time * 6) * 0.3);
      ctx.fill();
      ctx.strokeStyle = '#1A0E20'; // stripes
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0.8, -2.6); ctx.lineTo(0.8, 2.6);
      ctx.moveTo(-0.9, -2); ctx.lineTo(-0.9, 2);
      ctx.stroke();
      dot(ctx, 2, -0.4, 0.35, '#1A0E20');
      ctx.restore();
    }
  }

  function drawJellies(ctx) {
    for (const j of jellies) {
      const beat = Math.max(0, Math.sin(time * 1.6 + j.p));
      const s = S * 1.4;
      const w = (3.2 - beat * 0.8) * s, h = (2.6 + beat * 0.5) * s;
      glow(ctx, j.x, j.y, w * 2.4, j.c, 0.18 + j.glow * 0.4);
      // Bell.
      ctx.fillStyle = j.c;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.ellipse(j.x, j.y, w, h, 0, Math.PI, 0);
      ctx.quadraticCurveTo(j.x, j.y + h * 0.35, j.x - w, j.y);
      ctx.fill();
      // Tentacles trailing behind as it moves.
      ctx.strokeStyle = j.c;
      ctx.lineWidth = 0.35;
      ctx.globalAlpha = 0.65;
      for (let k = 0; k < 5; k++) {
        const x0 = j.x + (k / 4 - 0.5) * w * 1.5;
        ctx.beginPath();
        ctx.moveTo(x0, j.y);
        for (let t = 1; t <= 6; t++) {
          ctx.lineTo(x0 + Math.sin(time * 2 + k + t * 0.8) * 0.9 * t * 0.3 - j.vx * t * 0.15, j.y + t * 1.6 * s);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawClam(ctx) {
    const g = rise(age, 1.6, 0.8, easeOutBack);
    if (g <= 0) return;
    const s = S * 1.6 * g;
    const open = clam.open;
    ctx.save();
    ctx.translate(clam.x, clam.y);
    ctx.scale(s, s);
    // Bottom shell.
    ctx.fillStyle = '#B3A6CC';
    ctx.beginPath();
    ctx.ellipse(0, -0.6, 3.4, 1.4, 0, 0, Math.PI);
    ctx.fill();
    // The pearl, when open.
    if (open > 0.15) {
      glow(ctx, 0, -1.4, 4, '#FFF4FA', 0.5 * open);
      dot(ctx, 0, -1.3, 0.9, '#FFF4FA', open);
    }
    // Top shell, hinged at the back.
    ctx.save();
    ctx.translate(-3.2, -0.8);
    ctx.rotate(-open * 0.7);
    ctx.fillStyle = '#D3C6EC';
    ctx.beginPath();
    ctx.ellipse(3.2, 0, 3.4, 1.6, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#2A2238'; // ridges
    ctx.lineWidth = 0.25;
    ctx.beginPath();
    for (let k = -2; k <= 2; k++) {
      ctx.moveTo(3.2, 0);
      ctx.lineTo(3.2 + k * 1.2, -1.5);
    }
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  /* ---------- the scene ---------- */
  return {
    id: 'reef',
    label: 'An underwater reef: light rays, kelp, coral, a school of fish, jellyfish and a clam.',
    track: 'reef',
    accent: '#5CD6E0',

    resize(w, h) {
      const sx = w / W, sy = h / H;
      W = w;
      H = h;
      layout();
      if (!fish.length) populate();
      else for (const o of [...fish, ...bigFish, ...jellies]) { o.x *= sx; o.y *= sy; }
    },

    enter() {
      age = 0;
      // The fish swim back in from the sides each visit.
      fish.forEach((f, i) => {
        const fromLeft = i % 2 === 0;
        f.x = fromLeft ? rand(-40, -5) : rand(W + 5, W + 40);
        f.vx = fromLeft ? 14 : -14;
      });
    },

    update(dt) {
      time += dt;
      age += dt;
      if (!hinted && age > 4) {
        hinted = true;
        api.hint('Swim your cursor through the fish.');
      }
      updateFish(dt);
      updateJellies(dt);
      for (const b of bigFish) {
        b.x += b.dir * 5 * dt * calm();
        if (b.x > W + 25) { b.dir = -1; b.y = rand(H * 0.3, floor - 18); }
        if (b.x < -25) { b.dir = 1; b.y = rand(H * 0.3, floor - 18); }
      }
      // The clam opens for a few seconds every so often.
      clam.t += dt;
      const cycle = clam.t % 12;
      clam.open = approach(clam.open, cycle > 8 || clam.peek > 0 ? 1 : 0, 3, dt);
      clam.peek = Math.max(0, (clam.peek || 0) - dt);
      // Bubbles: streams from the floor.
      if (Math.random() < dt * 6 * rise(age, 0.5, 1)) {
        const x = pick(corals)?.x ?? rand(0, W);
        bubbles.add({ x: x + rand(-3, 3), y: floor - 2, vx: 0, vy: rand(-8, -5), drag: 0, life: rand(4, 8), size: rand(0.3, 0.7), color: BUBBLE });
      }
      for (const b of bubbles.list) b.vx = Math.sin(time * 3 + b.y * 0.3) * 1.5;
      bubbles.update(dt);
      sparks.update(dt);
    },

    draw(ctx) {
      drawLight(ctx);
      drawFloor(ctx);
      drawKelp(ctx);
      drawCorals(ctx);
      drawClam(ctx);
      drawFish(ctx);
      drawJellies(ctx);
      // Bubbles are little rings.
      ctx.strokeStyle = BUBBLE;
      ctx.lineWidth = 0.25;
      for (const b of bubbles.list) {
        ctx.globalAlpha = 0.8 * (1 - b.age / b.life);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * 1.6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      sparks.draw(ctx);
    },

    tap(x, y) {
      if (dist(x, y, clam.x, clam.y - 1.5 * S) < 5.5 * S) {
        clam.peek = 4;
        clam.open = Math.max(clam.open, 0.5);
        api.showNote('reef');
        return;
      }
      for (const j of jellies) {
        if (dist(x, y, j.x, j.y) < 5 * S) {
          j.glow = 1;
          j.vy -= 8;
          return;
        }
      }
      for (let i = 0; i < 14; i++) {
        bubbles.add({ x: x + rand(-1.5, 1.5), y: y + rand(-1, 1), vx: 0, vy: rand(-14, -6), drag: 0.3, life: rand(1.5, 3), size: rand(0.3, 0.9), color: BUBBLE });
      }
      api.dismissHint();
    },

    secretSpot() {
      return { x: clam.x, y: clam.y - 1.5 * S };
    },

    cursor(x, y) {
      if (dist(x, y, clam.x, clam.y - 1.5 * S) < 5.5 * S) return 'pointer';
      return 'default';
    },
  };
}
