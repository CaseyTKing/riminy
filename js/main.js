/* ==========================================================================
   main.js: the conductor.

   Owns the animation loop, switches between scenes, moves the cat and
   wires up navigation (buttons, arrow keys, swipe).

   Each frame:
     1. every live scene paints itself onto its own hidden "surface"
        (soft shapes, in units; see core/ascii.js),
     2. the surfaces are blended onto one composite (during a scene change
        the old one fades out while the new one fades in), the cat is
        painted on top,
     3. the ASCII renderer turns that composite into characters on screen.

   Because the crossfade happens before the ASCII step, a scene change
   looks like the characters themselves thinning out and re-forming.

   Only visible scenes are updated. A scene you leave is paused, not
   reset: come back and the flowers you planted are still there.
   ========================================================================== */

import { content } from './content.js';
import { SCENES } from './scenes/index.js';
import createIntro from './scenes/intro.js';
import createLetter from './scenes/letter.js';
import { AsciiRenderer } from './core/ascii.js';
import { Cat } from './core/cat.js';
import { audio } from './core/audio.js';
import { pointer, initInput } from './core/input.js';
import { initPopup, showNote, noteOpen } from './core/popup.js';
import { reducedMotion, easeInOutCubic } from './core/util.js';

/* ---------- Timing ---------- */
const SCENE_FADE_MS = 900; // the dissolve between scenes
const DRIFT = 0.04; // scenes drift this fraction of the width while changing

/* ---------- DOM ---------- */
const $ = (sel) => document.querySelector(sel);
const stage = $('#stage');
const screenCanvas = $('#screen');
const prevBtn = $('#prev');
const nextBtn = $('#next');
const muteBtn = $('#mute');
const progress = $('#progress');
const introLine = $('#begin');
const hintEl = $('#hint');
const live = $('#live');
const secretBtn = $('#secret');
const readLetterBtn = $('#read-letter');
const letterEl = $('#letter');
const letterBorder = $('.letter-border');

/* ---------- Rendering ---------- */
const renderer = new AsciiRenderer(screenCanvas);
let view = { W: 120, H: 80, cols: 120, rows: 40, srcW: 240, srcH: 80 };
const surfaces = [renderer.makeSurface(), renderer.makeSurface()];
const composite = renderer.makeSurface();
const cat = new Cat();

/* ---------- State ---------- */
let mode = 'intro'; // 'intro' | 'journey' | 'letter'
let index = -1;
let liveScenes = []; // [{ scene, surface }]; the first is the current one
let transition = null; // { t0, dir, from }
let hintTimer = 0;
let clock = 0;
const instances = [];
let letterReady = false; // true once the firework finale has played
let letterScene = null;

/* ---------- What scenes can ask of the app ---------- */
const api = {
  pointer,
  content,
  firstHint: content.firstHint,

  showNote(id) {
    showNote(content.notes[id] ?? '', content.noteTitles?.[id] ?? '');
  },

  hint(text) {
    if (!text) return;
    api.firstHint = '';
    hintEl.textContent = text;
    hintEl.dataset.show = 'true';
    clearTimeout(hintTimer);
    hintTimer = setTimeout(api.dismissHint, 7000);
  },
  dismissHint() {
    hintEl.dataset.show = 'false';
  },

  begin,

  /* Fireworks: the finale has played, so the letter can be opened. */
  finaleDone() {
    letterReady = true;
    api.dismissHint();
    updateNav();
  },
  showLetter: () => showLetter(),

  /* Intro: put the "click to begin" line at this fraction of the height. */
  setIntroLineRow(fraction) {
    introLine.style.top = `${(fraction * 100).toFixed(2)}%`;
  },
};

const intro = createIntro(api);

function sceneAt(i) {
  if (!instances[i]) instances[i] = SCENES[i](api);
  return instances[i];
}

/* ---------- Sizing ---------- */
function resize() {
  view = renderer.resize(stage.clientWidth, stage.clientHeight);
  for (const s of [...surfaces, composite]) renderer.sizeSurface(s);
  cat.resize(view.W, view.H);
  for (const l of liveScenes) l.scene.resize(view.W, view.H);
}

/* ---------- Scene switching ---------- */
function show(scene, dir, { instant = false } = {}) {
  // A change while another is still fading: drop the oldest scene.
  if (transition) {
    for (const l of liveScenes.slice(1)) l.scene.leave?.();
    liveScenes = liveScenes.slice(0, 1);
    transition = null;
  }
  const prev = liveScenes[0];
  const surface = prev && prev.surface === surfaces[0] ? surfaces[1] : surfaces[0];

  scene.resize(view.W, view.H);
  scene.enter?.();

  document.documentElement.style.setProperty('--accent', scene.accent || '#FF8FBF');
  live.textContent = scene.label || '';
  audio.play(scene.track || null);

  if (!prev || instant) {
    if (prev) prev.scene.leave?.();
    liveScenes = [{ scene, surface }];
    return;
  }
  liveScenes = [{ scene, surface }, prev];
  transition = { t0: performance.now(), dir };
}

function go(dir) {
  if (noteOpen()) return;
  if (mode === 'letter') {
    if (dir < 0) closeLetter();
    return;
  }
  if (mode !== 'journey') return;
  const target = index + dir;
  if (target === SCENES.length && letterReady) return showLetter();
  if (target < 0 || target >= SCENES.length) return;
  index = target;
  api.dismissHint();
  cat.travel(dir);
  show(sceneAt(index), dir);
  updateNav();
}

function updateNav() {
  prevBtn.disabled = index <= 0;
  nextBtn.disabled = mode === 'letter' || (index >= SCENES.length - 1 && !letterReady);
  nextBtn.setAttribute('aria-label', index >= SCENES.length - 1 && letterReady ? 'Read your letter' : 'Next scene');
  // The "Read your letter" button belongs to the fireworks, once the finale has played.
  const offerLetter = letterReady && mode === 'journey' && index === SCENES.length - 1;
  readLetterBtn.dataset.show = String(offerLetter);
  readLetterBtn.tabIndex = offerLetter ? 0 : -1;
  [...progress.children].forEach((dot, i) => {
    dot.dataset.current = String(i === index);
  });
  progress.setAttribute('aria-label', `Scene ${index + 1} of ${SCENES.length}`);
}

function begin() {
  if (mode !== 'intro') return;
  mode = 'journey';
  audio.unlock(); // inside the click: browsers need a gesture for sound
  document.body.dataset.mode = 'journey';
  index = 0;
  cat.enter();
  show(sceneAt(0), 1);
  updateNav();
}

/* ---------- Input ---------- */
function handleTap(x, y) {
  if (noteOpen()) return;
  if (mode === 'intro') return begin();
  if (mode === 'letter') return letterScene?.tap(x, y);
  if (cat.hit(x, y)) return cat.poke();
  liveScenes[0]?.scene.tap?.(x, y);
}

initInput(stage, (px, py) => renderer.toUnits(px, py), {
  onTap: handleTap,
  onSwipe: (dir) => go(dir),
  onKey: (dir) => {
    if (mode !== 'intro') go(dir);
  },
  onMove: () => {
    const s = liveScenes[0]?.scene;
    if (mode === 'letter') return void (stage.style.cursor = 'default');
    const over = mode === 'journey' && cat.hit(pointer.x, pointer.y);
    stage.style.cursor = over ? 'pointer' : s?.cursor?.(pointer.x, pointer.y) || 'default';
  },
});

prevBtn.addEventListener('click', () => go(-1));
nextBtn.addEventListener('click', () => go(1));
introLine.addEventListener('click', (e) => {
  e.stopPropagation();
  begin();
});
secretBtn.addEventListener('click', () => {
  const s = liveScenes[0]?.scene;
  if (s && mode === 'journey') api.showNote(s.id);
});
readLetterBtn.addEventListener('click', () => showLetter());
$('#letter-back').addEventListener('click', () => closeLetter());
$('#letter-again').addEventListener('click', () => startAgain());

function renderMute() {
  muteBtn.setAttribute('aria-pressed', String(audio.muted));
  muteBtn.setAttribute('aria-label', audio.muted ? 'Turn sound on' : 'Mute sound');
  muteBtn.querySelector('.mute-label').textContent = audio.muted ? 'sound off' : 'sound on';
  muteBtn.title = audio.muted ? 'Sound off' : 'Sound on';
}
muteBtn.addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  renderMute();
});

/* ---------- The letter ---------- */
const BORDER_FONT = '13px ' + getComputedStyle(document.documentElement).getPropertyValue('--mono');
const LINE_H = 16;

// An ASCII frame sized to the card: dotted corners, a wavy top and bottom
// with a heart in the middle, and sides that alternate | and :.
function drawLetterBorder() {
  const card = letterBorder.parentElement;
  const m = document.createElement('canvas').getContext('2d');
  m.font = BORDER_FONT;
  const cw = m.measureText('M').width || 7.8;
  const cols = Math.max(12, Math.floor(card.clientWidth / cw));
  const rows = Math.max(6, Math.floor(card.clientHeight / LINE_H));
  const inner = cols - 2;
  const wave = (n, offset) => Array.from({ length: n }, (_, i) => '~*~-'[(i + offset) % 4]).join('');
  const withHeart = (n) => {
    const mid = ' <3 ';
    const side = Math.max(0, Math.floor((n - mid.length) / 2));
    return (wave(side, 0) + mid + wave(n - side - mid.length, 2)).slice(0, n);
  };
  const lines = ['.' + withHeart(inner) + '.'];
  for (let r = 1; r < rows - 1; r++) {
    const ch = r % 3 === 0 ? ':' : '|';
    lines.push(ch + ' '.repeat(inner) + ch);
  }
  lines.push("'" + withHeart(inner) + "'");
  letterBorder.textContent = lines.join('\n');
}

function fillLetter() {
  const L = content.letter || {};
  letterEl.querySelector('.letter-greeting').textContent = L.greeting || '';
  const body = letterEl.querySelector('.letter-body');
  body.replaceChildren(
    ...String(L.body || '')
      .split(/\n\s*\n/)
      .map((para) => {
        const p = document.createElement('p');
        p.textContent = para.trim();
        return p;
      }),
  );
  letterEl.querySelector('.letter-signoff').textContent = L.signoff || '';
  letterEl.querySelector('.letter-signature').textContent = L.signature || '';
}

function showLetter() {
  if (mode !== 'journey' || !letterReady || noteOpen()) return;
  mode = 'letter';
  document.body.dataset.mode = 'letter';
  api.dismissHint();
  letterScene ||= createLetter(api);
  index = SCENES.length - 1;
  show(letterScene, 1);
  fillLetter();
  letterEl.dataset.show = 'true';
  letterEl.setAttribute('aria-hidden', 'false');
  drawLetterBorder();
  updateNav();
  // Move focus into the letter so keyboard and screen-reader visitors land on it.
  setTimeout(() => letterEl.querySelector('.letter-greeting').focus({ preventScroll: true }), 50);
}

function hideLetter() {
  letterEl.dataset.show = 'false';
  letterEl.setAttribute('aria-hidden', 'true');
  mode = 'journey';
  document.body.dataset.mode = 'journey';
}

function closeLetter() {
  if (mode !== 'letter') return;
  hideLetter();
  index = SCENES.length - 1;
  cat.travel(-1);
  show(sceneAt(index), -1);
  updateNav();
}

function startAgain() {
  if (mode !== 'letter') return;
  hideLetter();
  index = 0;
  cat.travel(1);
  show(sceneAt(0), 1);
  updateNav();
}

/* ---------- Loop ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); // no jumps after a hidden tab
  last = now;
  clock += dt;
  pointer.speed *= Math.exp(-dt * 6);

  // Transition progress (0 → 1), eased.
  let p = 1;
  if (transition) {
    p = Math.min(1, (now - transition.t0) / SCENE_FADE_MS);
    if (p >= 1) {
      for (const l of liveScenes.slice(1)) l.scene.leave?.();
      liveScenes = liveScenes.slice(0, 1);
      transition = null;
    }
  }
  const e = easeInOutCubic(p);

  // 1. Each live scene paints its surface.
  for (const l of liveScenes) {
    const ctx = l.surface.ctx;
    ctx.clearRect(0, 0, view.W, view.H);
    l.scene.update(dt);
    ctx.save();
    l.scene.draw(ctx);
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // 2. Blend them onto the composite.
  const c = composite.ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
  c.fillStyle = '#000';
  c.fillRect(0, 0, view.srcW, view.srcH);
  c.globalCompositeOperation = 'lighter'; // a true crossfade: old×(1−e) + new×e
  const drift = reducedMotion() || !transition ? 0 : DRIFT * view.srcW;
  const dir = transition?.dir ?? 1;
  liveScenes.forEach((l, i) => {
    const incoming = i === 0;
    c.globalAlpha = transition ? (incoming ? e : 1 - e) : 1;
    const x = incoming ? dir * drift * (1 - e) : -dir * drift * e;
    c.drawImage(l.surface.canvas, x, 0);
  });
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
  c.setTransform(composite.canvas.width / view.W, 0, 0, composite.canvas.height / view.H, 0, 0);
  cat.update(dt);
  cat.draw(c);

  // 3. ASCII.
  renderer.render(composite.canvas, clock);
  requestAnimationFrame(frame);
}

/* ---------- Start ---------- */
function start() {
  document.title = content.pageTitle || content.name;
  initPopup();
  renderMute();

  progress.innerHTML = SCENES.map(() => '<span class="dot" data-current="false"></span>').join('');

  const touch = window.matchMedia('(pointer: coarse)').matches;
  introLine.textContent = touch ? content.introLine.replace(/^Click/, 'Tap') : content.introLine;

  resize();
  show(intro, 1, { instant: true });

  let pending = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      resize();
      if (mode === 'letter') drawLetterBorder();
    });
  });
  requestAnimationFrame(frame);

  // ?debug in the address gives window.riminy in the console.
  if (new URLSearchParams(location.search).has('debug')) {
    window.riminy = { scene: () => liveScenes[0]?.scene, renderer, view: () => view, cat, go, audio, showLetter, mode: () => mode };
  }
}

(document.fonts?.ready ?? Promise.resolve()).then(start);
