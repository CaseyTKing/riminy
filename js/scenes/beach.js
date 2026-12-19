/* ==========================================================================
   Scene 4: the beach at dusk.

   The sea shimmers under a coral sky; waves wash up the sand and slide
   back. On arrival the tide rolls in from the horizon, then the shells
   appear as it pulls back and the crabs pop up out of the sand.

   - Shells: tap one to pick it up. It joins your little collection in
     the top-left corner; new shells wash up now and then.
   - Crabs wander sideways and scuttle off when the cursor comes close.
     Tap a crab: it waves its claws.
   - Moving over the sand leaves footprints; the waves wash them away.
   - Gulls glide across the sky.
   - Secret: the message in a bottle, bobbing in the shallows.
   ========================================================================== */

import { rand, pick, lerp, clamp, dist, seeded, noise2, approach, easeOutBack, easeInOutCubic, reducedMotion, rise } from '../core/util.js';
import { glow, dot, Sparks } from '../core/draw.js';

const SEA = ['#3E8FB0', '#5CB8D6', '#8FD6E8'];
const SUNSET = '#FF8A7A';
const FOAM = '#F4FBFF';
const SAND = '#E8C9A0';
const SHELLS = ['#FFD1DC', '#FFE8CC', '#E3D1FF', '#FFC2B0', '#FFF1E0'];
const CRAB = '#FF7A5C';
const HEARTS = ['#FF8FBF', '#FFB3D1', '#FF6FA8'];

export default function createBeach(api) {
  const { pointer } = api;
  let W = 120, H = 80, time = 0, age = 99;
  let horizon = 30, shoreBase = 50, S = 1;
  let shells = [], collected = [], crabs = [], prints = [], gulls = [], specks = [], stars = [];
  let bottle = { x: 0 };
  let lastPrint = null, printSide = 1, washTimer = 8;
  let hinted = false;
  const sparks = new Sparks(300);

  const calm = () => (reducedMotion() ? 0.25 : 1);
  const present = () => pointer.inside || performance.now() - pointer.moved < 2500;

  /* Where the water's edge is at x, right now. The tide brings it from
     the horizon on arrival; then waves rock it up and down the sand. */
  function shore(x) {
    const tide = rise(age, 0, 2.4, easeInOutCubic);
    const swell = (Math.sin(time * 0.55) * 0.5 + 0.5) * 6 * S * calm();
    const edge = Math.sin(x * 0.045 + time * 0.3) * 1.6 + noise2(x * 0.03, time * 0.2) * 2.2;
    return lerp(horizon + 1, shoreBase + swell + edge, tide);
  }
  const reachMax = () => shoreBase + 8 * S;

  /* ---------- layout ---------- */
  function layout() {
    const portrait = H > W * 1.2;
    horizon = H * (portrait ? 0.3 : 0.36);
    shoreBase = H * (portrait ? 0.5 : 0.58);
    S = clamp(Math.min(W / 200, H / 130), 0.6, 1.3);
    bottle.x = W * (portrait ? 0.3 : 0.24);
    const rng = seeded(3);
    specks = Array.from({ length: Math.round(W * (H - shoreBase) * 0.05) }, () => ({ x: rng() * W, y: shoreBase + rng() * (H - shoreBase), a: 0.1 + rng() * 0.25 }));
    stars = Array.from({ length: 30 }, () => ({ x: rng() * W, y: rng() * horizon * 0.7, p: rng() * 6 }));
  }

  function newShell(x, y) {
    return {
      x: x ?? rand(W * 0.05, W * 0.95),
      y: y ?? rand(reachMax() + 2, H - 8),
      kind: pick(['scallop', 'spiral', 'cowrie']),
      color: pick(SHELLS), rot: rand(-0.5, 0.5), r: rand(3, 4) * S,
      // Washed-up shells fade in from when they land; the first ones with the scene.
      delay: rand(0, 0.8), born: x === undefined ? -99 : age,
    };
  }

  function populate() {
    const n = W > 150 ? 8 : 5;
    shells = Array.from({ length: n }, () => newShell());
    crabs = Array.from({ length: W > 150 ? 3 : 2 }, () => ({
      x: rand(W * 0.1, W * 0.9), y: rand(reachMax(), H - 10), dir: 1, speed: 0, tx: 0, wait: rand(0, 2), wave: 0, phase: rand(0, 6), delay: rand(0, 0.8),
    }));
    gulls = Array.from({ length: 3 }, (_, i) => ({ x: rand(0, W), y: rand(horizon * 0.2, horizon * 0.75), v: rand(4, 8) * (i % 2 ? 1 : -1), p: rand(0, 6) }));
  }

  /* ---------- update ---------- */
  function updateCrabs(dt) {
    for (const c of crabs) {
      const near = present() && dist(pointer.x, pointer.y, c.x, c.y) < 14 * S;
      if (near) {
        // Scuttle away, sideways of course.
        c.tx = c.x + (c.x > pointer.x ? 1 : -1) * 22 * S;
        c.wait = 0;
      } else if (c.wait > 0) {
        c.wait -= dt;
        if (c.wait <= 0) c.tx = clamp(c.x + rand(-25, 25) * S, 4, W - 4);
      }
      const want = c.tx - c.x;
      const top = near ? 40 : 10;
      c.speed = approach(c.speed, Math.abs(want) > 0.5 ? Math.sign(want) * top : 0, 6, dt);
      c.x = clamp(c.x + c.speed * dt * calm(), 3, W - 3);
      if (Math.abs(want) < 0.6 && c.wait <= 0) c.wait = rand(1.5, 4);
      c.phase += Math.abs(c.speed) * dt * 0.8;
      c.wave = Math.max(0, c.wave - dt);
      // Keep crabs out of the water.
      if (c.y < shore(c.x) + 2) c.y = approach(c.y, shore(c.x) + 3, 3, dt);
    }
  }

  function updatePrints(dt) {
    if (present() && pointer.y > shore(pointer.x) + 1 && pointer.y < H) {
      if (!lastPrint || dist(pointer.x, pointer.y, lastPrint.x, lastPrint.y) > 4 * S) {
        const ang = lastPrint ? Math.atan2(pointer.y - lastPrint.y, pointer.x - lastPrint.x) : 0;
        printSide *= -1;
        const ox = Math.cos(ang + Math.PI / 2) * printSide * 1.1;
        const oy = Math.sin(ang + Math.PI / 2) * printSide * 1.1;
        prints.push({ x: pointer.x + ox, y: pointer.y + oy, ang, life: 1 });
        lastPrint = { x: pointer.x, y: pointer.y };
        if (prints.length > 80) prints.shift();
      }
    }
    for (const p of prints) {
      p.life -= dt / 9;
      if (shore(p.x) > p.y - 1) p.life -= dt * 1.5; // the sea washes them off
    }
    prints = prints.filter((p) => p.life > 0);
  }

  /* ---------- drawing ---------- */
  function drawSky(ctx) {
    const k = rise(age, 0, 1.5);
    // The last of the sun: a small bright half-disc on the horizon.
    glow(ctx, W * 0.62, horizon, W * 0.3, SUNSET, 0.1 * k);
    const sr = 5 * S;
    const g = ctx.createLinearGradient(0, horizon - sr, 0, horizon);
    g.addColorStop(0, '#FFD27A');
    g.addColorStop(1, SUNSET);
    ctx.fillStyle = g;
    ctx.globalAlpha = k;
    ctx.beginPath();
    ctx.arc(W * 0.62, horizon, sr, Math.PI, 0);
    ctx.fill();
    ctx.globalAlpha = 1;
    for (const s of stars) {
      const tw = 0.5 + 0.5 * Math.sin(time * 1.5 + s.p);
      dot(ctx, s.x, s.y, 0.35, '#FFF4E6', (0.2 + 0.5 * tw) * rise(age, 1 + s.p * 0.3, 1));
    }
    // A pale crescent moon.
    const mx = W * 0.18, my = horizon * 0.35, mr = 3.2 * S;
    const mk = rise(age, 0.6, 1.4);
    glow(ctx, mx, my, mr * 3, '#E8F0FF', 0.15 * mk);
    ctx.fillStyle = '#F2F6FF';
    ctx.globalAlpha = mk;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(mx + mr * 0.55, my - mr * 0.2, mr * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Gulls: two curved strokes that flap.
    ctx.strokeStyle = '#E8E0F0';
    ctx.lineWidth = 0.4;
    ctx.globalAlpha = 0.85 * rise(age, 1.5, 1);
    for (const g of gulls) {
      const f = Math.sin(time * 4 + g.p) * 0.8;
      ctx.beginPath();
      ctx.moveTo(g.x - 2.4, g.y - f);
      ctx.quadraticCurveTo(g.x - 1, g.y - 1.2, g.x, g.y);
      ctx.quadraticCurveTo(g.x + 1, g.y - 1.2, g.x + 2.4, g.y - f);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawSea(ctx) {
    // Shimmering rows of light, brighter in the sun's reflection.
    const sunX = W * 0.62;
    const buckets = [[], [], []];
    for (let y = horizon + 0.5; y < shoreBase + 10; y += 1.6) {
      const depth = (y - horizon) / (shoreBase - horizon);
      for (let x = 0; x < W; x += 3) {
        if (y > shore(x) - 0.5) continue;
        const n = noise2(x * 0.08 + time * 0.25, y * 0.35 - time * 0.15);
        const refl = Math.max(0, 1 - Math.abs(x - sunX) / (W * 0.03 + depth * W * 0.05));
        const v = n * 0.5 + 0.5 + refl * 0.6 - 0.35;
        if (v < 0.15) continue;
        buckets[v > 0.75 ? 2 : v > 0.45 ? 1 : 0].push(x, y, 1.2 + depth * 1.8 + refl * 1.5, refl);
      }
    }
    buckets.forEach((b, i) => {
      for (let j = 0; j < b.length; j += 4) {
        const refl = b[j + 3];
        ctx.fillStyle = refl > 0.3 ? '#FFB38A' : SEA[i];
        ctx.globalAlpha = [0.45, 0.65, 0.95][i];
        ctx.fillRect(b[j], b[j + 1], b[j + 2], 0.7);
      }
    });
    ctx.globalAlpha = 1;
  }

  function drawShore(ctx) {
    // Wet sand: a faint gloss where the last wave reached.
    const tide = rise(age, 0, 2.4);
    ctx.fillStyle = '#5CB8D6';
    ctx.globalAlpha = 0.08 * tide;
    ctx.beginPath();
    ctx.moveTo(0, shoreBase);
    for (let x = 0; x <= W; x += 2) ctx.lineTo(x, shore(x));
    ctx.lineTo(W, reachMax());
    ctx.lineTo(0, reachMax());
    ctx.fill();
    // Foam: a bright lacy edge and a fainter line behind it.
    ctx.lineCap = 'round';
    for (const [off, a, w] of [[0, 0.95, 0.8], [-2.4, 0.4, 0.5], [-5, 0.2, 0.4]]) {
      ctx.strokeStyle = FOAM;
      ctx.lineWidth = w;
      ctx.globalAlpha = a;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 1.5) {
        const lace = noise2(x * 0.3, time * 0.8 + off) * 0.6;
        const y = shore(x) + off + lace;
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawSand(ctx) {
    ctx.fillStyle = SAND;
    for (const s of specks) {
      if (s.y < shore(s.x) + 1) continue;
      ctx.globalAlpha = s.a;
      ctx.fillRect(s.x, s.y, 0.5, 0.5);
    }
    ctx.globalAlpha = 1;
    for (const p of prints) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang);
      ctx.globalAlpha = 0.85 * p.life;
      ctx.fillStyle = '#D9B48A';
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.6 * S, 0.8 * S, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawShell(ctx, s, x, y, scale = 1) {
    const r = s.r * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.rot);
    ctx.fillStyle = s.color;
    ctx.strokeStyle = '#2A1A20';
    ctx.lineWidth = Math.max(0.25, r * 0.12);
    if (s.kind === 'scallop') {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.6);
      ctx.arc(0, r * 0.6, r * 1.2, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath(); // ribs
      for (let i = 1; i < 5; i++) {
        const a = -Math.PI * 0.85 + (i / 5) * Math.PI * 0.7;
        ctx.moveTo(0, r * 0.6);
        ctx.lineTo(Math.cos(a) * r * 1.15, r * 0.6 + Math.sin(a) * r * 1.15);
      }
      ctx.stroke();
    } else if (s.kind === 'spiral') {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.75, r, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.05) {
        const a = t * Math.PI * 4;
        const rr = r * 0.75 * (1 - t);
        const px = Math.cos(a) * rr, py = Math.sin(a) * rr * 1.2;
        t ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, 0);
      ctx.lineTo(r * 0.7, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawShells(ctx) {
    for (const s of shells) {
      if (s.fly) {
        const t = easeInOutCubic(Math.min(1, s.fly.t));
        const tx = collectX(collected.length), ty = 6;
        drawShell(ctx, s, lerp(s.x, tx, t), lerp(s.y, ty, t) - Math.sin(t * Math.PI) * 10, lerp(1, 0.7, t));
        continue;
      }
      const g = rise(age, 2 + s.delay, 0.7, easeOutBack) * clamp((age - s.born) / 0.5, 0, 1);
      if (g <= 0) continue;
      glow(ctx, s.x, s.y, s.r * 2.2, s.color, 0.15 * g);
      drawShell(ctx, s, s.x, s.y, g);
    }
    // The collection, top-left.
    collected.forEach((s, i) => drawShell(ctx, s, collectX(i), 6, 0.7));
  }
  const collectX = (i) => 5 + i * 6 * S;

  function drawCrabs(ctx) {
    for (const c of crabs) {
      const g = rise(age, 2.8 + c.delay, 0.6, easeOutBack);
      if (g <= 0) continue;
      const s = S * 1.7;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(s, s * g);
      const step = Math.sin(c.phase);
      // Legs, three each side, stepping.
      ctx.strokeStyle = CRAB;
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const lift = Math.sin(c.phase + i * 2 + (side > 0 ? 1 : 0)) * 0.5;
          ctx.moveTo(side * 1.5, -0.8 + i * 0.5);
          ctx.lineTo(side * 3, -1.3 + i * 0.8 - lift);
          ctx.lineTo(side * 3.6, 0.2 + i * 0.3);
        }
      }
      ctx.stroke();
      // Body.
      ctx.fillStyle = CRAB;
      ctx.beginPath();
      ctx.ellipse(0, -1.2, 2.4, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Claws: raised and snapping when waved at.
      const wave = c.wave > 0 ? Math.sin(c.wave * 20) * 0.8 : step * 0.15;
      for (const side of [-1, 1]) {
        const cx = side * 3.2, cy = -3 - (c.wave > 0 ? 1.5 : 0) + wave * side;
        ctx.beginPath();
        ctx.moveTo(side * 1.8, -2);
        ctx.lineTo(cx, cy + 0.6);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx, cy, 1, 0.75, side * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Eyes on stalks.
      ctx.fillStyle = '#FFF';
      for (const side of [-1, 1]) {
        ctx.fillRect(side * 0.7 - 0.15, -3.6, 0.3, 1.2);
        dot(ctx, side * 0.7, -3.8, 0.4, '#FFFFFF');
      }
      ctx.restore();
    }
  }

  function bottlePos() {
    const x = bottle.x + Math.sin(time * 0.3) * 3;
    const y = shore(x) - 4 * S + Math.sin(time * 1.4) * 0.8;
    return { x, y, a: Math.sin(time * 1.1) * 0.25 - 0.4 };
  }
  function drawBottle(ctx) {
    const k = rise(age, 2.2, 1);
    if (k <= 0) return;
    const b = bottlePos();
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.a);
    ctx.scale(S * 1.3, S * 1.3);
    ctx.globalAlpha = k;
    glow(ctx, 0, 0, 6, '#9FE0C8', 0.2);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.roundRect(-3.2, -1.4, 5.2, 2.8, 1.2);
    ctx.fill();
    ctx.strokeStyle = '#9FE0C8';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.roundRect(-3.2, -1.4, 5.2, 2.8, 1.2);
    ctx.moveTo(2, -0.6);
    ctx.lineTo(3.4, -0.5);
    ctx.lineTo(3.4, 0.5);
    ctx.lineTo(2, 0.6);
    ctx.stroke();
    ctx.fillStyle = '#C9A27A';
    ctx.fillRect(3.4, -0.5, 0.9, 1); // cork
    ctx.fillStyle = '#FFF1DC'; // the rolled-up letter inside
    ctx.fillRect(-2.2, -0.55, 3.4, 1.1);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* ---------- the scene ---------- */
  return {
    id: 'beach',
    label: 'A beach at dusk: waves, shells to collect, crabs, gulls and footprints in the sand.',
    track: 'beach',
    accent: '#FF8A8A',

    resize(w, h) {
      const sx = w / W, sy = h / H;
      W = w;
      H = h;
      layout();
      if (!crabs.length) populate();
      else {
        for (const s of shells) { s.x *= sx; s.y = clamp(s.y * sy, reachMax() + 2, H - 6); }
        for (const c of crabs) { c.x *= sx; c.y = clamp(c.y * sy, reachMax(), H - 8); c.tx = c.x; }
        prints = [];
      }
    },

    enter() {
      age = 0;
    },

    update(dt) {
      time += dt;
      age += dt;
      // A one-time hint, once the scene has built itself.
      if (!hinted && age > 3.5) {
        hinted = true;
        api.hint('Collect the shells. Mind the crabs.');
      }
      updateCrabs(dt);
      updatePrints(dt);
      for (const g of gulls) {
        g.x += g.v * dt * calm();
        g.y += Math.sin(time * 0.5 + g.p) * dt;
        if (g.x > W + 5) g.x = -5;
        if (g.x < -5) g.x = W + 5;
      }
      for (const s of shells) if (s.fly) s.fly.t += dt / 0.9;
      const landed = shells.filter((s) => s.fly && s.fly.t >= 1);
      for (const s of landed) {
        collected.push(s);
        shells.splice(shells.indexOf(s), 1);
      }
      if (collected.length > Math.floor((W - 30) / (6 * S))) collected.shift();
      // Now and then a wave leaves a new shell behind.
      washTimer -= dt;
      if (washTimer < 0 && shells.length < (W > 150 ? 10 : 6)) {
        washTimer = rand(4, 8);
        const x = rand(W * 0.05, W * 0.95);
        shells.push(newShell(x, reachMax() + rand(1, 5)));
      }
      sparks.update(dt);
    },

    draw(ctx) {
      drawSky(ctx);
      drawSea(ctx);
      drawSand(ctx);
      drawShore(ctx);
      drawBottle(ctx);
      drawShells(ctx);
      drawCrabs(ctx);
      sparks.draw(ctx);
    },

    tap(x, y) {
      const b = bottlePos();
      if (rise(age, 2.2, 1) > 0.5 && dist(x, y, b.x, b.y) < 4.5 * S) {
        for (let i = 0; i < 10; i++) sparks.add({ x: b.x, y: b.y, vx: rand(-8, 8), vy: rand(-10, -2), g: 18, drag: 1, life: 0.8, size: 0.45, color: FOAM });
        api.showNote('beach');
        return;
      }
      for (const s of shells) {
        if (!s.fly && dist(x, y, s.x, s.y) < s.r + 2) {
          s.fly = { t: 0 };
          for (let i = 0; i < 8; i++) sparks.add({ kind: 'glow', x: s.x, y: s.y, vx: rand(-6, 6), vy: rand(-6, 2), drag: 2, life: 0.7, size: 1.4, color: s.color });
          api.dismissHint();
          return;
        }
      }
      for (const c of crabs) {
        if (dist(x, y, c.x, c.y - 1.5 * S) < 4.5 * S) {
          c.wave = 1.2;
          for (let i = 0; i < 3; i++) sparks.add({ kind: 'heart', x: c.x, y: c.y - 5 * S, vx: rand(-4, 4), vy: rand(-10, -6), drag: 1.2, life: 1.4, size: 1.8, color: pick(HEARTS) });
          return;
        }
      }
      // In the water: a splash. On the sand: a little puff of sand.
      const wet = y < shore(x);
      for (let i = 0; i < 10; i++) {
        sparks.add({ x, y, vx: rand(-7, 7), vy: rand(-12, -4), g: 30, drag: 0.5, life: 0.7, size: 0.45, color: wet ? pick([FOAM, '#8FD6E8']) : SAND });
      }
    },

    secretSpot() {
      const b = bottlePos();
      return { x: b.x, y: b.y };
    },

    cursor(x, y) {
      const b = bottlePos();
      if (dist(x, y, b.x, b.y) < 4.5 * S) return 'pointer';
      for (const s of shells) if (dist(x, y, s.x, s.y) < s.r + 2) return 'pointer';
      return 'default';
    },
  };
}
