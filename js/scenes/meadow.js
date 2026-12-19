/* ==========================================================================
   Scene 3: the sunset meadow.

   A big striped sun sinks onto the hills; tall grass with golden seed
   heads sways in front of it. On arrival the sun settles, the grass grows
   up, the fence rises and the fireflies switch on one by one.

   - Fireflies drift about and gather gently toward the cursor.
     Tap one to catch it: it flies into the jar, which glows brighter.
     Tap the jar to let them all go.
   - Dandelion clocks: brush past one and its seeds blow away (they grow
     back after a while).
   - The grass parts around the cursor.
   - Secret: the owl sitting on the fence post.
   ========================================================================== */

import { rand, pick, lerp, clamp, dist, seeded, noise2, fbm, approach, easeOutBack, easeInOutCubic, reducedMotion, rise, linear } from '../core/util.js';
import { glow, dot, Sparks } from '../core/draw.js';

const SUN_TOP = '#FFD27A';
const SUN_LOW = '#FF6A5C';
const HILLS = '#B06BB8';
const STALK = ['#B8683E', '#A35A36', '#C9784A'];
const HEAD = ['#FFC38A', '#FFD9A0', '#FFB36B'];
const FIREFLY = '#E6FF8A';
const GLASS = '#BFD8E8';
const OWL = '#C9A27A';
const POST = '#8E6B4F';

export default function createMeadow(api) {
  const { pointer } = api;
  let W = 120, H = 80, time = 0, age = 99;
  let horizon = 50, sunR = 20, S = 1;
  let stalks = [], hills = [], streaks = [], flies = [], caught = [], dandelions = [], posts = [];
  let jar = { x: 0, y: 0, w: 10, h: 13 };
  let owl = { x: 0, y: 0, blink: 0, look: 0 };
  let hinted = false;
  const sparks = new Sparks(400);

  const calm = () => (reducedMotion() ? 0.25 : 1);
  const present = () => pointer.inside || performance.now() - pointer.moved < 2500;
  const wind = (x) => (fbm(x * 0.02 - time * 0.3, time * 0.05, 2) * 1.4 + Math.sin(time * 0.8 + x * 0.02) * 0.3) * calm();

  /* ---------- layout ---------- */
  function layout() {
    const portrait = H > W * 1.2;
    horizon = H * (portrait ? 0.5 : 0.6);
    S = clamp(Math.min(W / 200, H / 130), 0.6, 1.3);
    sunR = Math.min(W * (portrait ? 0.34 : 0.17), H * 0.26);

    const rng = seeded(11);
    hills = [0, 1].map((k) => {
      const pts = [];
      for (let x = -2; x <= W + 2; x += 2) {
        const y = horizon - (k ? 3 : 7) - (k ? 4 : 6) * (0.5 + 0.5 * Math.sin(x * (k ? 0.05 : 0.028) + k * 2 + 0.6)) - 2 * Math.sin(x * 0.11 + k);
        pts.push({ x, y });
      }
      return pts;
    });

    streaks = Array.from({ length: 6 }, (_, i) => ({
      x: rng() * W, y: lerp(H * 0.08, horizon - sunR * 0.9, rng()), w: (20 + rng() * 40) * S, speed: 0.5 + rng(), seed: i * 3,
    }));

    // Grass: taller toward the viewer.
    stalks = [];
    const n = Math.round(W * (H - horizon) * 0.02);
    for (let i = 0; i < n; i++) {
      const d = Math.sqrt(rng());
      const y = horizon + 1 + d * (H - horizon);
      stalks.push({
        x: rng() * (W + 4) - 2, y,
        h: lerp(3, 26, d) * (0.6 + rng() * 0.6) * S,
        head: rng() < 0.4,
        c: Math.floor(rng() * STALK.length),
        p: rng() * 10,
        d,
      });
    }
    stalks.sort((a, b) => a.y - b.y);

    // Fence along the middle ground, and the owl on one post.
    posts = [];
    const fenceY = lerp(horizon, H, 0.32);
    const gap = 18 * S;
    for (let x = W * 0.04; x < W * (portrait ? 0.7 : 0.45); x += gap) posts.push({ x, y: fenceY, h: 9 * S });
    const op = posts[Math.min(1, posts.length - 1)];
    owl.x = op.x;
    owl.y = op.y - op.h;

    // Kept clear of the nav buttons in the bottom-right corner.
    jar = { x: W * (portrait ? 0.8 : 0.7), y: portrait ? H - 32 : H - 5, w: 10 * S, h: 13 * S };

    dandelions = [];
    for (let i = 0; i < Math.round(W / 22); i++) {
      const y = lerp(horizon + 6, H - 6, rng());
      dandelions.push({ x: rng() * W, y, h: lerp(6, 14, (y - horizon) / (H - horizon)) * S, full: 1, regrow: 0, p: rng() * 6 });
    }
  }

  function populate() {
    const n = W > 150 ? 36 : 24;
    flies = Array.from({ length: n }, (_, i) => ({
      x: rand(0, W), y: rand(horizon - 20, H - 4), seed: rand(0, 99), on: i / n, vx: 0, vy: 0,
    }));
  }

  /* ---------- update ---------- */
  function updateFlies(dt) {
    const here = present();
    for (const f of flies) {
      if (f.flight) {
        // On its way into the jar.
        f.flight.t += dt / 0.9;
        if (f.flight.t >= 1) {
          caught.push({ x: jar.x, y: jar.y - jar.h * 0.4, vx: rand(-4, 4), vy: rand(-4, 4), seed: f.seed });
          f.gone = true;
        }
        continue;
      }
      let tx = W / 2 + fbm(f.seed, time * 0.05, 2) * W * 0.9;
      let ty = lerp(horizon - 15, H, 0.5 + fbm(f.seed + 7, time * 0.05, 2) * 0.9);
      if (here && dist(pointer.x, pointer.y, f.x, f.y) < 40) {
        // Curious: drift toward the cursor, but keep a little distance.
        const a = time * 0.6 + f.seed;
        tx = pointer.x + Math.cos(a) * 8;
        ty = pointer.y + Math.sin(a) * 5;
      }
      f.vx = approach(f.vx, clamp((tx - f.x) * 0.6, -10, 10), 1.5, dt);
      f.vy = approach(f.vy, clamp((ty - f.y) * 0.6, -8, 8), 1.5, dt);
      f.x += (f.vx + noise2(f.seed, time) * 4) * dt * calm();
      f.y += (f.vy + noise2(f.seed + 4, time) * 3) * dt * calm();
    }
    flies = flies.filter((f) => !f.gone);
    // Caught ones bump around inside the glass.
    for (const c of caught) {
      c.vx += noise2(c.seed, time * 2) * 20 * dt;
      c.vy += noise2(c.seed + 3, time * 2) * 20 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      const l = jar.x - jar.w / 2 + 1.2, r = jar.x + jar.w / 2 - 1.2;
      const t = jar.y - jar.h + 3, b = jar.y - 1.2;
      if (c.x < l || c.x > r) { c.vx *= -1; c.x = clamp(c.x, l, r); }
      if (c.y < t || c.y > b) { c.vy *= -1; c.y = clamp(c.y, t, b); }
    }
  }

  function updateDandelions(dt) {
    for (const d of dandelions) {
      const hx = d.x + wind(d.x) * 0.15 * d.h, hy = d.y - d.h;
      if (d.full > 0.5 && present() && pointer.speed > 4 && dist(pointer.x, pointer.y, hx, hy) < 5) blow(d, hx, hy);
      if (d.full < 1) {
        d.regrow -= dt;
        if (d.regrow < 0) d.full = Math.min(1, d.full + dt * 0.3);
      }
    }
  }
  function blow(d, hx, hy) {
    d.full = 0;
    d.regrow = 6;
    for (let i = 0; i < 16; i++) {
      const a = rand(0, Math.PI * 2);
      sparks.add({ x: hx + Math.cos(a) * 1.5, y: hy + Math.sin(a) * 1.5, vx: rand(4, 14) * (pointer.vx >= 0 ? 1 : -1), vy: rand(-6, 1), g: -1, drag: 0.6, life: rand(2.5, 4), size: 0.35, color: '#FFF4E6' });
    }
  }

  /* ---------- drawing ---------- */
  function drawSky(ctx) {
    const k = rise(age, 0, 2);
    // Warm light low down, violet higher up.
    glow(ctx, W / 2, horizon, Math.max(W, H) * 0.6, '#FF7A5C', 0.1 * k);
    glow(ctx, W / 2, -H * 0.2, W * 0.6, '#8A5CC9', 0.1 * k);
    // Long thin clouds lit from below.
    for (const s of streaks) {
      const x = ((s.x + time * s.speed) % (W + s.w)) - s.w / 2;
      ctx.globalAlpha = 0.35 * k;
      ctx.strokeStyle = '#FF9AA8';
      ctx.lineWidth = 0.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - s.w / 2, s.y);
      ctx.quadraticCurveTo(x, s.y - 0.8 + noise2(s.seed, time * 0.2), x + s.w / 2, s.y + 0.3);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // The sun: sinks into place, striped across its lower half.
    const settle = rise(age, 0, 2.8, easeInOutCubic);
    const sy = lerp(horizon - sunR * 1.6, horizon - sunR * 0.25, settle);
    glow(ctx, W / 2, sy, sunR * 1.8, SUN_LOW, 0.2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, hillTop());
    ctx.clip();
    const g = ctx.createLinearGradient(0, sy - sunR, 0, sy + sunR);
    g.addColorStop(0, SUN_TOP);
    g.addColorStop(1, SUN_LOW);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(W / 2, sy, sunR, 0, Math.PI * 2);
    ctx.fill();
    // Dark bands, thicker toward the bottom, sliding slowly downward.
    ctx.fillStyle = '#000';
    // (At least a character row thick, or they blur away in the ASCII.)
    const gap = Math.max(4.5, sunR / 8);
    const shift = (time * 1.2 * calm()) % gap;
    for (let i = 0; i < 10; i++) {
      const y = sy - sunR * 0.15 + i * gap + shift;
      const k = clamp((y - sy + sunR * 0.15) / sunR, 0, 1);
      ctx.fillRect(W / 2 - sunR, y, sunR * 2, 1.1 + k * gap * 0.55);
    }
    ctx.restore();
  }
  const hillTop = () => horizon - 1;

  function drawHills(ctx) {
    const k = rise(age, 0.2, 1.5);
    hills.forEach((pts, i) => {
      // Fill below the ridge with black so the sun sits behind the hills.
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, H);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.lineTo(W + 2, H);
      ctx.fill();
      ctx.strokeStyle = i ? '#D97B8A' : HILLS;
      ctx.globalAlpha = (i ? 0.6 : 0.45) * k;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
  }

  function drawFence(ctx) {
    for (let i = 0; i < posts.length; i++) {
      const p = posts[i];
      const g = rise(age, 0.6 + i * 0.12, 0.7, easeOutBack);
      if (g <= 0) continue;
      ctx.fillStyle = POST;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(p.x - 0.8, p.y - p.h * g, 1.6, p.h * g);
      if (i > 0 && g > 0.9) {
        const q = posts[i - 1];
        ctx.strokeStyle = POST;
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(q.x, q.y - q.h * 0.7);
        ctx.lineTo(p.x, p.y - p.h * 0.7);
        ctx.moveTo(q.x, q.y - q.h * 0.3);
        ctx.lineTo(p.x, p.y - p.h * 0.3);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawOwl(ctx) {
    const g = rise(age, 3.2, 0.8, easeOutBack);
    if (g <= 0) return;
    const s = S * 1.6;
    ctx.save();
    ctx.translate(owl.x, owl.y);
    ctx.scale(s * g, s * g);
    // A dark halo so the owl stands clear of the grass behind it.
    ctx.save();
    ctx.scale(1, 1.6);
    glow(ctx, 0, -3.6, 7, '#000000', 0.9);
    ctx.restore();
    // Body and head.
    ctx.fillStyle = OWL;
    ctx.beginPath();
    ctx.ellipse(0, -3.6, 2.8, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -8, 2.9, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Ear tufts.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 1.6, -9.6);
      ctx.lineTo(side * 2.7, -11.4);
      ctx.lineTo(side * 2.6, -9);
      ctx.fill();
    }
    // A paler chest.
    ctx.fillStyle = '#F0DCC0';
    ctx.beginPath();
    ctx.ellipse(0, -3, 1.6, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Big eyes that follow the cursor, and blink.
    const open = owl.blink > 0 ? 0.15 : 1;
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#1A1008';
      ctx.beginPath();
      ctx.ellipse(side * 1.25, -8, 1.15, 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFC24A';
      ctx.beginPath();
      ctx.ellipse(side * 1.25, -8, 0.9, 0.9 * open, 0, 0, Math.PI * 2);
      ctx.fill();
      if (open > 0.5) dot(ctx, side * 1.25 + owl.look * 0.4, -8, 0.4, '#1A1008');
    }
    ctx.restore();
  }

  /* Grass in two passes (behind and in front of the fence): near = false
     draws the stalks above fenceY, near = true the ones below it. */
  function drawGrass(ctx, near) {
    const grow = age < 3 && !reducedMotion();
    const fenceY = posts[0]?.y ?? horizon;
    const mine = (s) => (s.y > fenceY) === near;
    for (let c = 0; c < STALK.length; c++) {
      ctx.strokeStyle = STALK[c];
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      for (const s of stalks) {
        if (s.c !== c || !mine(s)) continue;
        const h = grow ? s.h * rise(age, 0.3 + s.d * 0.6 + (s.p % 1) * 0.4, 1.2) : s.h;
        if (h < 0.3) continue;
        const b = bendOf(s, h);
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(s.x + b * 0.3, s.y - h * 0.55, s.x + b, s.y - h);
      }
      ctx.globalAlpha = 0.55;
      ctx.stroke();
    }
    // Seed heads catch the light.
    for (const s of stalks) {
      if (!s.head || !mine(s)) continue;
      const h = grow ? s.h * rise(age, 0.3 + s.d * 0.6 + (s.p % 1) * 0.4, 1.2) : s.h;
      if (h < s.h * 0.6) continue;
      const b = bendOf(s, h);
      ctx.save();
      ctx.translate(s.x + b, s.y - h);
      ctx.rotate(b * 0.08);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = HEAD[s.c];
      ctx.beginPath();
      ctx.ellipse(0, -0.8 * S, 0.45 * S + s.d * 0.3, (1.3 + s.d * 1.2) * S, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function bendOf(s, h) {
    let b = (wind(s.x) + Math.sin(time * 2 + s.p) * 0.1 * calm()) * h * 0.25;
    if (pointer.inside) {
      const d = dist(s.x, s.y - h / 2, pointer.x, pointer.y);
      if (d < 12) b += (s.x >= pointer.x ? 1 : -1) * (1 - d / 12) * h * 0.5;
    }
    return b;
  }

  function drawDandelions(ctx) {
    for (const d of dandelions) {
      const g = rise(age, 1 + d.p * 0.15, 1.2);
      if (g <= 0) continue;
      const hx = d.x + wind(d.x) * 0.15 * d.h, hy = d.y - d.h * g;
      ctx.strokeStyle = '#9CC47A';
      ctx.lineWidth = 0.35;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.quadraticCurveTo(d.x, d.y - d.h * 0.5, hx, hy);
      ctx.stroke();
      ctx.globalAlpha = 1;
      const r = 2 * S * d.full * g;
      if (r > 0.2) {
        glow(ctx, hx, hy, r * 1.8, '#FFF4E6', 0.35);
        ctx.strokeStyle = '#FFF4E6';
        ctx.lineWidth = 0.25;
        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.moveTo(hx, hy);
          ctx.lineTo(hx + Math.cos(a) * r, hy + Math.sin(a) * r);
        }
        ctx.stroke();
      }
    }
  }

  function drawFlies(ctx) {
    flies.forEach((f) => {
      const on = rise(age, 1.8 + f.on * 2.2, 0.4);
      if (on <= 0) return;
      let x = f.x, y = f.y;
      if (f.flight) {
        const t = easeInOutCubic(Math.min(1, f.flight.t));
        const mx = (f.flight.x0 + jar.x) / 2, my = Math.min(f.flight.y0, jar.y) - 20;
        x = lerp(lerp(f.flight.x0, mx, t), lerp(mx, jar.x, t), t);
        y = lerp(lerp(f.flight.y0, my, t), lerp(my, jar.y - jar.h * 0.5, t), t);
      }
      const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.2 + f.seed * 3), 2);
      glow(ctx, x, y, 4.5, FIREFLY, 0.6 * pulse * on);
      dot(ctx, x, y, 0.75, '#FBFFD9', (0.5 + 0.5 * pulse) * on);
    });
  }

  function drawJar(ctx) {
    const g = rise(age, 1.2, 0.8, easeOutBack);
    if (g <= 0) return;
    const { x, y, w, h } = jar;
    const n = caught.length;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(g, g);
    ctx.globalAlpha = 0.85; // dark glass hides the grass behind it
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.roundRect(-w / 2 - 1.5, -h - 2.5, w + 3, h + 3, 2);
    ctx.fill();
    ctx.strokeStyle = GLASS;
    ctx.lineWidth = 0.5;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h, w, h, 2);
    ctx.stroke();
    ctx.globalAlpha = 0.35; // a glint down one side
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 1.3, -h + 2.5);
    ctx.lineTo(-w / 2 + 1.3, -2);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#C9A27A';
    ctx.fillRect(-w / 2 - 0.4, -h - 1.6, w + 0.8, 1.8); // lid
    ctx.restore();
    ctx.globalAlpha = 1;
    glow(ctx, x, y - h / 2, w * (0.8 + n * 0.08), FIREFLY, Math.min(0.5, 0.04 + n * 0.05));
    for (const c of caught) {
      glow(ctx, c.x, c.y, 2.4, FIREFLY, 0.6);
      dot(ctx, c.x, c.y, 0.55, '#FBFFD9');
    }
  }

  /* ---------- the scene ---------- */
  return {
    id: 'meadow',
    label: 'A meadow at sunset: tall grass, dandelions, fireflies you can catch in a jar, and an owl on a fence.',
    track: 'meadow',
    accent: '#FF9A5C',

    resize(w, h) {
      const sx = w / W, sy = h / H;
      W = w;
      H = h;
      layout();
      if (!flies.length && !caught.length) populate();
      else for (const f of flies) { f.x *= sx; f.y *= sy; }
      caught.forEach((c) => { c.x = jar.x; c.y = jar.y - jar.h / 2; });
    },

    enter() {
      age = 0;
    },

    update(dt) {
      time += dt;
      age += dt;
      // A one-time hint, once the scene has built itself.
      if (!hinted && age > 4.5) {
        hinted = true;
        api.hint('Catch the fireflies in the jar.');
      }
      updateFlies(dt);
      updateDandelions(dt);
      owl.blink = Math.max(0, owl.blink - dt);
      if (Math.random() < dt * 0.3) owl.blink = 0.18;
      owl.look = approach(owl.look, present() ? clamp((pointer.x - owl.x) / 20, -1, 1) : 0, 4, dt);
      // Fireflies come back over time, so the jar game never runs out.
      if (flies.length < 10 && Math.random() < dt * 0.5) flies.push({ x: rand(0, W), y: H + 2, seed: rand(0, 99), on: 0, vx: 0, vy: -4 });
      sparks.update(dt);
    },

    draw(ctx) {
      drawSky(ctx);
      drawHills(ctx);
      drawGrass(ctx, false);
      drawFence(ctx);
      drawOwl(ctx);
      drawDandelions(ctx);
      drawGrass(ctx, true);
      drawJar(ctx);
      drawFlies(ctx);
      sparks.draw(ctx);
    },

    tap(x, y) {
      if (dist(x, y, owl.x, owl.y - 7 * S) < 4.5 * S) {
        owl.blink = 0.3;
        api.showNote('meadow');
        return;
      }
      if (Math.abs(x - jar.x) < jar.w / 2 + 1 && y > jar.y - jar.h - 2 && y < jar.y + 1) {
        // Open the jar: everyone flies free.
        for (const c of caught) flies.push({ x: c.x, y: c.y, seed: c.seed, on: 0, vx: rand(-8, 8), vy: rand(-14, -8) });
        caught = [];
        return;
      }
      let best = null, bd = 6;
      for (const f of flies) {
        if (f.flight) continue;
        const d = dist(x, y, f.x, f.y);
        if (d < bd) { bd = d; best = f; }
      }
      if (best) {
        best.flight = { t: 0, x0: best.x, y0: best.y };
        api.dismissHint();
        return;
      }
      for (const d of dandelions) {
        const hx = d.x, hy = d.y - d.h;
        if (d.full > 0.5 && dist(x, y, hx, hy) < 4) return blow(d, hx, hy);
      }
      // Anywhere else: a little shimmer of light.
      for (let i = 0; i < 8; i++) sparks.add({ kind: 'glow', x, y, vx: rand(-6, 6), vy: rand(-6, 3), drag: 2, life: 0.8, size: 1.5, color: FIREFLY });
    },

    secretSpot() {
      return { x: owl.x, y: owl.y - 7 * S };
    },

    cursor(x, y) {
      if (dist(x, y, owl.x, owl.y - 7 * S) < 4.5 * S) return 'pointer';
      for (const f of flies) if (dist(x, y, f.x, f.y) < 6) return 'pointer';
      return 'default';
    },
  };
}
