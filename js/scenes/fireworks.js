/* ==========================================================================
   Scene 8: the fireworks.

   A city skyline across a river at night. On arrival the windows blink
   on one by one and the first rocket goes up by itself. A couple sits on
   the near bank watching, turning towards each burst.

   - Move the cursor: it's a sparkler, throwing off little gold sparks.
   - Tap the sky: a rocket climbs from the skyline to that point and
     bursts (peony, ring, heart, gold willow or crossette). The river
     below reflects every burst.
   - Finale: after eight launches (or about 25 s), a quick barrage, then
     her name written in sparks, then heart bursts. After that a button
     offers the letter.
   - Secret: a paper sky lantern drifting slowly upwards.
   ========================================================================== */

import { rand, pick, lerp, clamp, dist, seeded, easeOutCubic, easeInOutCubic, reducedMotion, rise } from '../core/util.js';
import { glow, dot, heart, Sparks } from '../core/draw.js';

const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const PALETTE = ['#FF6FA8', '#E08CFF', '#8CB4FF', '#7CFFD4', '#FFD27A', '#FF8A5C', '#FFFFFF'];
const GOLD = '#FFD27A';
const WINDOW = ['#FFC873', '#FFB35C', '#FFE0A3', '#BFD4FF'];
const RIM = '#6B4FA8';
const TYPES = ['peony', 'ring', 'heart', 'willow', 'crossette'];

const FINALE_LAUNCHES = 8;
const FINALE_AFTER = 25; // seconds in the scene before the finale plays by itself
const MAX_PARTICLES = 1400;

export default function createFireworks(api) {
  const { pointer } = api;
  let W = 120, H = 80, time = 0, age = 99;
  let sky = 60, water = 64; // skyline base and the river's top edge
  let S = 1;
  let buildings = [], windows = [], stars = [];
  let rockets = [], parts = [], flashes = [];
  let lantern = null;
  let couple = { x: 0, y: 0, look: 0 };
  let launches = 0, idle = 0, firstLaunched = false;
  let finale = null; // { t, stage }
  let finaleDone = false;
  let nameDots = [];
  let hinted = false;
  let rim = { c: RIM, k: 0 }; // the skyline's edge catches the colour of the last burst
  const sparks = new Sparks(260); // sparkler + little hearts
  let sparkle = 0;

  const calm = () => (reducedMotion() ? 0.3 : 1);
  const present = () => pointer.inside || performance.now() - pointer.moved < 2500;

  /* ---------- layout ---------- */
  function layout() {
    const portrait = H > W * 1.2;
    S = clamp(Math.min(W / 200, H / 130), 0.75, 1.3);
    water = H * (portrait ? 0.8 : 0.78);
    sky = water;
    const rng = seeded(29);

    // Buildings: a few towers among lower blocks, with antennas on the tallest.
    buildings = [];
    windows = [];
    let x = -3;
    while (x < W + 3) {
      const w = (6 + rng() * 10) * S;
      const tall = rng() < 0.22;
      const h = (tall ? 26 + rng() * 22 : 8 + rng() * 14) * S * (portrait ? 1.1 : 1);
      const b = { x, w, h, top: sky - h, antenna: tall && rng() < 0.7, roof: rng() < 0.25 ? 'step' : 'flat', blink: rng() * 6 };
      buildings.push(b);
      // A grid of windows; about half lit. Each switches on at its own moment during the entrance.
      for (let wy = b.top + 2; wy < sky - 1.5; wy += 2.6) {
        for (let wx = x + 1.2; wx < x + w - 1; wx += 2) {
          if (rng() < 0.45) continue;
          windows.push({ x: wx, y: wy, c: WINDOW[Math.floor(rng() * (rng() < 0.85 ? 3 : 4))], on: 0.2 + rng() * 1.8, p: rng() * 50, flick: rng() < 0.06 });
        }
      }
      x += w + rng() * 1.5 * S;
    }

    stars = Array.from({ length: Math.round(W * sky * 0.004) }, () => ({ x: rng() * W, y: rng() * sky * 0.85, r: 0.4 + rng() * 0.25, p: rng() * 6 }));
    couple = { x: W * (portrait ? 0.62 : 0.68), y: H * (portrait ? 0.93 : 0.94), look: 0 };
    buildName();
  }

  // Her name, sampled from a text mask (as the intro does) into target points.
  function buildName() {
    const name = api.content.name || '';
    const m = document.createElement('canvas').getContext('2d');
    m.font = `italic 700 100px ${SERIF}`;
    const w100 = Math.max(1, m.measureText(name).width);
    const size = Math.max(10, Math.min((W * 0.78 * 100) / w100, sky * 0.32));
    const mask = document.createElement('canvas');
    mask.width = Math.ceil(W);
    mask.height = Math.ceil(H);
    const mc = mask.getContext('2d', { willReadFrequently: true });
    mc.font = `italic 700 ${size}px ${SERIF}`;
    mc.textAlign = 'center';
    mc.textBaseline = 'middle';
    mc.fillStyle = '#fff';
    mc.fillText(name, W / 2, sky * 0.38);
    const d = mc.getImageData(0, 0, mask.width, mask.height).data;
    nameDots = [];
    for (let y = 0; y < mask.height; y += 1) {
      for (let x = 0; x < mask.width; x += 1) {
        if (d[(y * mask.width + x) * 4 + 3] >= 110) nameDots.push({ tx: x + 0.5, ty: y + 0.5 });
      }
    }
    // Keep it light on big screens.
    if (nameDots.length > 2200) {
      const keep = 2200 / nameDots.length;
      nameDots = nameDots.filter(() => Math.random() < keep);
    }
  }

  /* ---------- fireworks ---------- */
  function launch(tx, ty, type = pick(TYPES), color = pick(PALETTE)) {
    const x0 = clamp(tx + rand(-10, 10) * S, 2, W - 2);
    rockets.push({ x0, y0: sky, x: x0, y: sky, tx, ty, t: 0, dur: rand(0.85, 1.15) * (0.6 + 0.4 * (sky - ty) / sky), type, color, wob: rand(0, 6) });
    idle = 0;
  }

  function add(p) {
    if (parts.length >= MAX_PARTICLES) parts.shift();
    p.age = 0;
    p.trail = [];
    parts.push(p);
  }

  function burst(r) {
    const { x, y, color } = r;
    const v = rand(34, 42) * S;
    flashes.push({ x, y, c: color, t: 0 });
    rim = { c: color, k: 1 };
    couple.look = clamp((x - couple.x) / (W * 0.4), -1, 1);
    const second = pick(PALETTE.filter((c) => c !== color));
    switch (r.type) {
      case 'ring': {
        const n = 72, tilt = rand(0, Math.PI), squash = rand(0.35, 0.8);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const ex = Math.cos(a) * v, ey = Math.sin(a) * v * squash;
          add({ x, y, vx: ex * Math.cos(tilt) - ey * Math.sin(tilt), vy: ex * Math.sin(tilt) + ey * Math.cos(tilt), c: color, life: rand(1.4, 1.8), drag: 1.6, g: 5, size: 0.7, tl: 4 });
        }
        // A smaller core of the second colour.
        for (let i = 0; i < 30; i++) {
          const a = rand(0, Math.PI * 2), s = rand(0, v * 0.35);
          add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c: second, life: 1.2, drag: 2, g: 5, size: 0.6, tl: 2 });
        }
        break;
      }
      case 'heart': {
        const n = 80;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const hx = 16 * Math.pow(Math.sin(a), 3);
          const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
          add({ x, y, vx: hx * v * 0.055, vy: hy * v * 0.055, c: i % 2 ? '#FF6FA8' : '#FF9CC4', life: rand(1.6, 2), drag: 1.7, g: 3, size: 0.8, tl: 4 });
        }
        break;
      }
      case 'willow': {
        for (let i = 0; i < 110; i++) {
          const a = rand(0, Math.PI * 2), s = v * Math.sqrt(rand(0.15, 1)) * 0.75;
          add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3, c: GOLD, fade: '#FF8A3C', life: rand(2.6, 3.4), drag: 1.5, g: 9, size: 0.65, tl: 12 });
        }
        break;
      }
      case 'crossette': {
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + rand(-0.1, 0.1);
          add({ x, y, vx: Math.cos(a) * v * 0.8, vy: Math.sin(a) * v * 0.8, c: color, life: 0.65, drag: 1.2, g: 4, size: 0.8, tl: 4, split: second });
        }
        break;
      }
      case 'name':
        break;
      default: { // peony: a full sphere, flickering white at the end
        for (let i = 0; i < 130; i++) {
          const a = rand(0, Math.PI * 2), s = v * (0.75 + 0.25 * Math.cbrt(Math.random()));
          add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c: Math.random() < 0.25 ? second : color, life: rand(1.5, 2.1), drag: 1.5, g: 6, size: 0.75, tl: 5, flicker: Math.random() < 0.5 });
        }
      }
    }
  }

  /* ---------- the finale ---------- */
  function startFinale() {
    if (finale) return;
    finale = { t: 0, next: 0, named: false, hearts: 0 };
    api.dismissHint();
  }

  function updateFinale(dt) {
    const f = finale;
    f.t += dt;
    // 1. Barrage: rockets every ~0.14 s for 2.4 s.
    if (f.t < 2.4) {
      f.next -= dt;
      if (f.next <= 0) {
        f.next = reducedMotion() ? 0.5 : rand(0.1, 0.18);
        launch(rand(W * 0.1, W * 0.9), rand(sky * 0.12, sky * 0.5));
      }
    }
    // 2. Her name: sparks burst from the centre and ease into the letters.
    if (!f.named && f.t > 3.4) {
      f.named = true;
      const cx = W / 2, cy = sky * 0.38;
      flashes.push({ x: cx, y: cy, c: '#FFFFFF', t: 0 });
      rim = { c: '#FFD1E6', k: 1 };
      for (const d of nameDots) {
        const a = rand(0, Math.PI * 2), r = rand(0, 4);
        d.sx = cx + Math.cos(a) * r;
        d.sy = cy + Math.sin(a) * r;
        d.mid = { x: cx + Math.cos(a) * rand(10, 30) * S, y: cy + Math.sin(a) * rand(6, 18) * S };
        d.delay = rand(0, 0.35);
        d.seed = rand(0, 100);
        d.vy = 0;
        d.vx = rand(-1, 1);
        d.c = pick(['#FFFFFF', '#FFE6F1', '#FFD27A', '#FF9CC4']);
      }
      f.nameT = 0;
    }
    if (f.named) {
      f.nameT += dt;
      // The letters hold for ~3.5 s after forming (1.4 s), then fall.
      if (f.nameT > 4.9) {
        for (const d of nameDots) {
          d.vy += 14 * dt;
          d.fallX = (d.fallX || 0) + d.vx * dt;
          d.fallY = (d.fallY || 0) + d.vy * dt;
        }
      }
      // 3. Heart bursts.
      if (f.nameT > 5.6 && f.hearts < 3) {
        f.hd = (f.hd ?? 0) - dt;
        if (f.hd <= 0) {
          f.hd = 0.55;
          f.hearts++;
          launch(W * [0.3, 0.7, 0.5][f.hearts - 1], sky * [0.3, 0.3, 0.2][f.hearts - 1], 'heart', '#FF6FA8');
        }
      }
      if (f.nameT > 8.5 && !finaleDone) {
        finaleDone = true;
        api.finaleDone?.();
      }
      if (f.nameT > 9) {
        f.named = 'done';
      }
    }
  }

  function drawName(ctx) {
    const f = finale;
    if (!f || f.named !== true) return;
    const t = f.nameT;
    const fade = clamp(1 - (t - 5.4) / 1.8, 0, 1);
    if (fade <= 0) return;
    for (const d of nameDots) {
      const k = easeInOutCubic(clamp((t - d.delay) / 1.4, 0, 1));
      // Out to a scattered midpoint, then into place: a little arc rather than a straight line.
      const ax = lerp(d.sx, d.mid.x, Math.min(1, k * 2)), ay = lerp(d.sy, d.mid.y, Math.min(1, k * 2));
      let x = lerp(ax, d.tx, k), y = lerp(ay, d.ty, k);
      x += d.fallX || 0;
      y += d.fallY || 0;
      const tw = k >= 1 ? 0.6 + 0.4 * Math.sin(time * 9 + d.seed) : 1;
      ctx.globalAlpha = tw * fade;
      ctx.fillStyle = d.c;
      ctx.beginPath();
      ctx.arc(x, y, 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- the lantern (secret) ---------- */
  function newLantern(first) {
    lantern = {
      x: rand(W * 0.55, W * 0.9),
      y: first ? sky - 4 : sky + 4,
      vy: -rand(1.6, 2.2) * S,
      p: rand(0, 6),
    };
  }

  function drawLantern(ctx) {
    if (!lantern || age < 4) return;
    const { x, y } = lantern;
    const fl = 0.8 + 0.2 * Math.sin(time * 11 + lantern.p) * Math.sin(time * 7);
    const s = 1.1 * S;
    glow(ctx, x, y, 5 * s, '#FFB35C', 0.35 * fl);
    // Paper body: a rounded trapezoid, bright at the bottom where the flame is.
    const g = ctx.createLinearGradient(x, y - 2.2 * s, x, y + 2 * s);
    g.addColorStop(0, '#C86A2E');
    g.addColorStop(1, '#FFD27A');
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.moveTo(x - 1.5 * s, y - 2.2 * s);
    ctx.lineTo(x + 1.5 * s, y - 2.2 * s);
    ctx.lineTo(x + 1.1 * s, y + 2 * s);
    ctx.lineTo(x - 1.1 * s, y + 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    dot(ctx, x, y + 1.6 * s, 0.55 * s, '#FFF4D6', fl);
  }

  /* ---------- drawing ---------- */
  function drawSky(ctx) {
    // A faint purple haze above the city, brighter while bursts light it up.
    const g = ctx.createLinearGradient(0, sky * 0.4, 0, sky);
    g.addColorStop(0, 'rgba(40, 20, 70, 0)');
    g.addColorStop(1, `rgba(70, 35, 110, ${0.08 + rim.k * 0.06})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, sky * 0.4, W, sky * 0.6);
    const on = rise(age, 0, 1.5);
    for (const s of stars) dot(ctx, s.x, s.y, s.r, '#DDE6FF', (0.4 + 0.3 * Math.sin(time * 1.5 + s.p)) * on);
  }

  function drawFlashes(ctx) {
    for (const f of flashes) {
      const k = 1 - f.t / 0.35;
      glow(ctx, f.x, f.y, 12 * S, f.c, 0.45 * k);
      glow(ctx, f.x, f.y, 3 * S, '#FFFFFF', 0.9 * k);
    }
  }

  function drawRockets(ctx) {
    for (const r of rockets) {
      dot(ctx, r.x, r.y, 0.65, '#FFF4D6', 1);
      glow(ctx, r.x, r.y, 2.2, GOLD, 0.5);
    }
  }

  function drawParts(ctx, mirror = false) {
    ctx.lineCap = 'round';
    for (const p of parts) {
      const k = p.age / p.life;
      let a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      if (p.flicker && k > 0.55) a *= Math.random() < 0.5 ? 1 : 0.15;
      const c = p.fade && k > 0.5 ? p.fade : p.c;
      const ys = mirror ? (y) => water + (water - y) * 0.6 + Math.sin(time * 3 + y) * 0.4 : (y) => y;
      const xs = mirror ? (x, y) => x + Math.sin(time * 4 + y * 0.7) * 0.6 : (x) => x;
      if (mirror) a *= 0.45;
      if (p.trail.length > 1) {
        ctx.strokeStyle = c;
        ctx.lineWidth = p.size * 0.8;
        for (let i = 1; i < p.trail.length; i++) {
          ctx.globalAlpha = a * (i / p.trail.length) * 0.7;
          ctx.beginPath();
          ctx.moveTo(xs(p.trail[i - 1].x, p.trail[i - 1].y), ys(p.trail[i - 1].y));
          ctx.lineTo(xs(p.trail[i].x, p.trail[i].y), ys(p.trail[i].y));
          ctx.stroke();
        }
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = k < 0.15 ? '#FFFFFF' : c;
      ctx.beginPath();
      ctx.arc(xs(p.x, p.y), ys(p.y), p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCity(ctx) {
    const k = rise(age, 0, 1.2);
    // Silhouettes.
    ctx.fillStyle = '#000';
    for (const b of buildings) {
      ctx.fillRect(b.x, b.top, b.w, sky - b.top + 0.5);
      if (b.roof === 'step') ctx.fillRect(b.x + b.w * 0.25, b.top - 2 * S, b.w * 0.5, 2 * S);
    }
    // Rim light on the roofs and edges, tinted by the latest burst.
    ctx.strokeStyle = rim.k > 0.05 ? rim.c : RIM;
    ctx.lineWidth = 0.55;
    ctx.globalAlpha = (0.45 + rim.k * 0.5) * k;
    ctx.beginPath();
    for (const b of buildings) {
      if (b.roof === 'step') {
        ctx.moveTo(b.x, b.top + 0.3);
        ctx.lineTo(b.x + b.w * 0.25, b.top + 0.3);
        ctx.lineTo(b.x + b.w * 0.25, b.top - 2 * S);
        ctx.lineTo(b.x + b.w * 0.75, b.top - 2 * S);
        ctx.lineTo(b.x + b.w * 0.75, b.top + 0.3);
        ctx.lineTo(b.x + b.w, b.top + 0.3);
      } else {
        ctx.moveTo(b.x, b.top + 0.3);
        ctx.lineTo(b.x + b.w, b.top + 0.3);
      }
      ctx.moveTo(b.x + b.w, b.top);
      ctx.lineTo(b.x + b.w, b.top + Math.min(6, sky - b.top));
    }
    ctx.stroke();
    // Antennas with a slow red blink.
    for (const b of buildings) {
      if (!b.antenna) continue;
      const ax = b.x + b.w * 0.5, top = b.top - (b.roof === 'step' ? 2 * S : 0);
      ctx.globalAlpha = 0.6 * k;
      ctx.beginPath();
      ctx.moveTo(ax, top);
      ctx.lineTo(ax, top - 5 * S);
      ctx.stroke();
      const on = Math.sin(time * 2 + b.blink) > 0.6 ? 1 : 0.15;
      dot(ctx, ax, top - 5 * S, 0.6, '#FF4D5E', on * k);
    }
    ctx.globalAlpha = 1;
    // Windows switch on one by one.
    for (const w of windows) {
      if (age < w.on) continue;
      let a = 0.85;
      if (w.flick) a *= 0.6 + 0.4 * Math.sin(time * 13 + w.p) * Math.sin(time * 5.1 + w.p);
      ctx.globalAlpha = a;
      ctx.fillStyle = w.c;
      ctx.fillRect(w.x, w.y, 0.9, 1.2);
    }
    ctx.globalAlpha = 1;
  }

  function drawWater(ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, water, W, H - water);
    // The city lights, stretched into shimmering streaks.
    const on = rise(age, 0.6, 1.5);
    for (let i = 0; i < windows.length; i += 3) {
      const w = windows[i];
      if (age < w.on) continue;
      const y = water + (water - w.y) * 0.5;
      if (y > H) continue;
      const wob = Math.sin(time * 2 + w.p + y) * 0.8;
      ctx.globalAlpha = 0.22 * on;
      ctx.fillStyle = w.c;
      ctx.fillRect(w.x + wob - 0.6, y, 2, 0.8);
    }
    ctx.globalAlpha = 1;
    drawParts(ctx, true);
    // The waterline.
    ctx.strokeStyle = RIM;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 2) {
      const y = water + 0.3 + Math.sin(x * 0.3 + time * 1.5) * 0.25;
      x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Two people sitting on the near bank, heads turning towards the latest burst.
  function drawCouple(ctx) {
    const k = rise(age, 0.3, 1);
    if (k <= 0) return;
    const { x, y } = couple;
    const s = 2.2 * S;
    const lit = rim.k > 0.05 ? rim.c : '#8A6CC9';
    // A dark pool first so they stand out from the reflections.
    glow(ctx, x, y - 2 * s, 9 * s, '#000', 0.9);
    // The bank they sit on.
    ctx.fillStyle = '#000';
    ctx.fillRect(x - 10 * s, y, 20 * s, H - y);
    ctx.strokeStyle = lit;
    ctx.globalAlpha = 0.6 * k;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(x - 10 * s, y);
    ctx.lineTo(x + 10 * s, y);
    ctx.stroke();
    for (const [dx, h, lean] of [[-1.6, 1, 0.15], [1.6, 0.9, -0.1]]) {
      const px = x + dx * s;
      const head = { x: px + lean * s + couple.look * 0.5 * s, y: y - 5 * h * s };
      // Body: shoulders to the bank, rim lit.
      ctx.fillStyle = '#000';
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(px - 1.5 * s, y);
      ctx.quadraticCurveTo(px - 1.6 * s, y - 3.2 * h * s, head.x, y - 3.6 * h * s);
      ctx.quadraticCurveTo(px + 1.6 * s, y - 3.2 * h * s, px + 1.5 * s, y);
      ctx.fill();
      ctx.strokeStyle = lit;
      ctx.globalAlpha = (0.55 + rim.k * 0.4) * k;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(head.x, head.y, 1.15 * s, 0, Math.PI * 2);
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- the scene ---------- */
  return {
    id: 'fireworks',
    label: 'Fireworks over a city by a river, with two people watching from the bank.',
    track: 'fireworks',
    accent: '#E08CFF',

    resize(w, h) {
      W = w;
      H = h;
      layout();
    },

    enter() {
      age = 0;
      firstLaunched = false;
      if (!lantern) newLantern(true);
    },

    update(dt) {
      time += dt;
      age += dt;
      idle += dt;

      if (!firstLaunched && age > 1.2) {
        firstLaunched = true;
        launch(W * 0.5, sky * 0.3, 'peony', '#E08CFF');
      }
      if (!hinted && age > 4.5) {
        hinted = true;
        if (!finale) api.hint('Tap the sky to launch a firework.');
      }
      // Now and then one goes up by itself.
      if (idle > (finaleDone ? 2.5 : 4) && !reducedMotion() && (!finale || finale.named === 'done')) {
        launch(rand(W * 0.15, W * 0.85), rand(sky * 0.15, sky * 0.45));
      }
      if (!finale && (launches >= FINALE_LAUNCHES || age > FINALE_AFTER)) startFinale();
      if (finale) updateFinale(dt);

      for (const r of rockets) {
        r.t += dt / r.dur;
        const e = easeOutCubic(Math.min(1, r.t));
        r.x = lerp(r.x0, r.tx, e) + Math.sin(r.t * 14 + r.wob) * 0.3 * (1 - e);
        r.y = lerp(r.y0, r.ty, e);
        // A spray of gold behind the rocket.
        if (Math.random() < 0.8) add({ x: r.x, y: r.y + 0.5, vx: rand(-2, 2), vy: rand(2, 6), c: GOLD, life: 0.5, drag: 3, g: 4, size: 0.45, tl: 0 });
        if (r.t >= 1) {
          r.done = true;
          burst(r);
        }
      }
      rockets = rockets.filter((r) => !r.done);

      const born = [];
      for (const p of parts) {
        p.age += dt;
        if (p.tl) {
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > p.tl) p.trail.shift();
        }
        p.vy += p.g * dt;
        const drag = Math.exp(-p.drag * dt);
        p.vx *= drag;
        p.vy *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        // Crossette stars split into four as they die.
        if (p.split && p.age >= p.life) {
          const a0 = Math.atan2(p.vy, p.vx) + Math.PI / 4;
          for (let i = 0; i < 4; i++) {
            const a = a0 + (i * Math.PI) / 2, s = 15 * S;
            born.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c: p.split, life: rand(0.8, 1.1), drag: 1.8, g: 6, size: 0.6, tl: 3 });
          }
        }
      }
      parts = parts.filter((p) => p.age < p.life && p.y < water + 1);
      for (const b of born) add(b);
      for (const f of flashes) f.t += dt;
      flashes = flashes.filter((f) => f.t < 0.35);
      rim.k *= Math.exp(-dt * 1.6);
      couple.look *= Math.exp(-dt * 0.4);

      // The lantern drifts up and sways; a new one rises when it's gone.
      if (lantern && age > 4) {
        lantern.y += lantern.vy * dt * calm();
        lantern.x += Math.sin(time * 0.5 + lantern.p) * 0.6 * dt;
        if (lantern.y < -6) newLantern(false);
      }

      // The sparkler.
      if (present() && pointer.y < water && !reducedMotion()) {
        sparkle += dt * (18 + Math.min(60, pointer.speed * 0.6));
        while (sparkle > 1) {
          sparkle--;
          const a = rand(0, Math.PI * 2), s = rand(4, 14);
          sparks.add({ kind: 'dot', x: pointer.x, y: pointer.y, vx: Math.cos(a) * s - pointer.vx * 0.15, vy: Math.sin(a) * s - pointer.vy * 0.15, drag: 3.5, g: 10, life: rand(0.25, 0.5), size: 0.45, color: pick(['#FFF4D6', GOLD, '#FFB35C']) });
        }
      }
      sparks.update(dt);
    },

    draw(ctx) {
      drawSky(ctx);
      drawFlashes(ctx);
      drawLantern(ctx);
      drawParts(ctx);
      drawRockets(ctx);
      drawName(ctx);
      drawCity(ctx);
      drawWater(ctx);
      drawCouple(ctx);
      sparks.draw(ctx);
    },

    tap(x, y) {
      if (lantern && age > 4 && dist(x, y, lantern.x, lantern.y) < 4 * S) {
        for (let i = 0; i < 10; i++) sparks.add({ kind: 'heart', x: lantern.x, y: lantern.y, vx: rand(-8, 8), vy: rand(-8, 2), drag: 2, life: 1.2, size: 1.4, color: pick(['#FFB35C', '#FF9CC4']) });
        api.showNote('fireworks');
        return;
      }
      if (y < water - 4) {
        launch(x, y);
        launches++;
        api.dismissHint();
        // The couple share a heart now and then.
        if (launches % 3 === 0) sparks.add({ kind: 'heart', x: couple.x, y: couple.y - 9 * S, vx: rand(-1, 1), vy: -4, drag: 0.5, life: 2, size: 1.8, color: '#FF6FA8' });
      }
    },

    secretSpot() {
      return lantern ? { x: lantern.x, y: lantern.y } : { x: -99, y: -99 };
    },

    cursor(x, y) {
      if (lantern && age > 4 && dist(x, y, lantern.x, lantern.y) < 4 * S) return 'pointer';
      return 'default';
    },

    // For the test pass: play the finale now.
    finale: startFinale,
  };
}
