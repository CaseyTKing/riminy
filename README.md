# Riminy

A small animated ASCII-art world: eight scenes, from a morning garden to fireworks at night,
ending with a letter. Plain HTML, CSS and JavaScript (ES modules). No build step, no dependencies.

riminy.2kp8nw78bf.workers.dev

## Making it yours

Edit **`js/content.js`**. It holds every bit of personal text: the name, the eight hidden love notes,
their titles, the first-scene hint and the final letter. Anything in `[SQUARE BRACKETS]` is a placeholder.
Use `\n` for a line break inside a note, or a blank line between paragraphs in the letter.

## Running it locally

ES modules and audio loading don't work from a `file://` address, so open it through a tiny local server.
From inside this folder, run one of:

```
npx serve .
python -m http.server 8000
```

Then open the address it prints (for example http://localhost:8000).
Add `?debug` to the address to get `window.riminy` in the browser console
(`riminy.scene()`, `riminy.go(1)`, `riminy.cat`, ...).

## Putting it online

Upload the whole folder as-is to any static host (GitHub Pages, Netlify, Cloudflare Pages, Vercel, or
any web server). `index.html` is the entry point.

## Sound

Optional. See `assets/audio/README.md` for the file names and where to find free sounds.
The site works silently if the files aren't there.

## How it's put together

```
index.html            page skeleton: the screen canvas, buttons, the note popup, the letter card
css/main.css          everything that isn't ASCII: buttons, hint, popup, the letter card
js/content.js         all personal text
js/main.js            the conductor: loop, scene switching, navigation, sound, the letter
js/core/ascii.js      the ASCII renderer: turns a hidden canvas into glowing characters
js/core/draw.js       shape helpers for scenes: glow, dot, heart, leaves, flowers, particles
js/core/cat.js        the guide cat that walks between scenes
js/core/audio.js      ambient sound with crossfades (track list lives here)
js/core/popup.js      the love-note popup
js/core/input.js      pointer, swipe and arrow keys
js/core/util.js       maths, noise, easing and colour helpers
js/scenes/index.js    the journey: which scenes, in which order
js/scenes/*.js        one file per scene, plus intro.js and letter.js
```

**Scenes paint pictures, not characters.** Each scene draws ordinary soft shapes (gradients, circles,
lines) onto its own hidden canvas, its *surface*. `main.js` blends the surfaces together (that's the
crossfade between scenes), paints the cat on top, and `AsciiRenderer` turns the result into ASCII in a
single WebGL pass: brightness picks the character (18 steps from a space to dense glyphs like `#&@8$`), colour tints it, and strong edges get
`| / - \`. Without WebGL a slower canvas fallback does the same.

**Units.** Scenes work in *units*: 1 unit is one character's width, and a character is 2 units tall.
The screen is `W` units wide and `H` units tall (`resize(W, H)` tells the scene). Desktop is about
240 units across, a phone about 98. Because of the conversion:

- Details smaller than about one character row (2 units) blur away. Make stripes, gaps and dots at
  least ~1 unit.
- Large faint glows turn into rings or boxes of `-` and `'`. Keep big background glows faint
  (alpha ≤ ~0.12) and put the brightness in smaller shapes.
- To make something stand out from a busy background, paint black behind it first (a `glow` in
  `#000`, or a thick black stroke).

Only the scene on screen is updated. When you leave a scene it is paused, not reset, so it is exactly
as you left it when you come back.

## Adding a scene

1. Create `js/scenes/myscene.js`. `stars.js` is a compact complete example. It default-exports a
   function that receives `api` and returns the scene:

   ```js
   import { rise } from '../core/util.js';
   import { glow, dot } from '../core/draw.js';

   export default function createMyScene(api) {
     let W = 120, H = 80, time = 0, age = 99, hinted = false;
     return {
       id: 'myscene',                 // key into content.notes
       label: 'Describe the scene.',  // read out by screen readers
       track: 'myscene',              // sound, a key of TRACKS in core/audio.js (or null)
       accent: '#B5A8FF',             // its light colour: tints the current progress dot

       resize(w, h) { W = w; H = h; },         // lay things out for this size, in units
       enter() { age = 0; },                   // became visible: restart the entrance
       leave() {},                             // optional: faded out
       update(dt) {                            // dt in seconds
         time += dt; age += dt;
         if (!hinted && age > 5) { hinted = true; api.hint('Tap the moon.'); }
       },
       draw(ctx) {                             // ctx is a canvas 2D context, in units
         const k = rise(age, 0.5, 2);          // 0 → 1 between 0.5 s and 2.5 s after arriving
         glow(ctx, W / 2, H / 3, 10 * k, '#F2F0FF', 0.4);
         dot(ctx, W / 2, H / 3, 4 * k, '#FFFFFF');
       },
       tap(x, y) {},                           // click or tap, in units
       cursor(x, y) { return 'default'; },     // CSS cursor at that point
       secretSpot() { return { x: 0, y: 0 }; }, // where the hidden note is (used by tests)
     };
   }
   ```

2. Add it to the list in `js/scenes/index.js`. The order of the list is the order of the journey.
   The last scene is the fireworks: its finale unlocks the letter.
3. Add a note for its `id` to `notes` in `js/content.js`, and optionally a sound to `TRACKS` in
   `js/core/audio.js`.

**Entrances.** Every scene builds itself when you arrive: plants grow, stars blink on, the tide comes
in. Keep an `age` that `enter()` resets to 0 and `update()` advances, and scale or fade each part with
`rise(age, start, duration, ease?)`. It returns 0 before `start`, eases to 1 over `duration`, and is
always 1 when the visitor prefers reduced motion. `age` is 99 until `enter()` runs, so layout code
that runs earlier (in `resize`) sees a finished scene; don't record "born at" times there.

**Hints.** Show a scene's one-time hint from `update()`, as above, not from `setTimeout`: a timer
can fire after the visitor has moved on and show the hint in the wrong scene.

What `api` gives a scene:

| | |
|---|---|
| `api.pointer` | live pointer: `x`, `y` (units), `vx`, `vy` and `speed` (units/s, smoothed), `inside`, `down`, `type` (`'mouse'`/`'touch'`/`'pen'`), `moved` (timestamp) |
| `api.content` | everything from `content.js` |
| `api.showNote(id)` | opens the love note for that id |
| `api.hint(text)` / `api.dismissHint()` | a small one-time hint at the bottom |
| `api.finaleDone()` | (fireworks) the finale has played: offer the letter |

Drawing helpers in `js/core/draw.js` (all in units; `a` is opacity):

| | |
|---|---|
| `glow(ctx, x, y, r, color, a)` | a soft radial glow |
| `dot(ctx, x, y, r, color, a)` | a filled circle |
| `heart(ctx, x, y, size, color, a)` | a heart, `size` units across |
| `curve`, `leaf`, `lily`, `blossom`, `rose` | stems and flowers (see the comments above each) |
| `partial(ctx, pts, t)` | strokes the first fraction `t` of a polyline: lines that draw themselves |
| `along(pts, t)` | the point and angle a fraction `t` along a polyline |
| `new Sparks(max)` | a small particle system: `.add({ x, y, vx, vy, life, size, color, kind, g, drag })`, `.update(dt)`, `.draw(ctx)`; `kind` is `'dot'`, `'glow'` or `'heart'` |

Useful bits of `js/core/util.js`: `rand`, `pick`, `lerp`, `clamp`, `dist`, `seeded(seed)` (a
repeatable random generator, so layouts don't change on resize), `noise2` and `fbm` (smooth noise),
the easings, `rgba(hex, a)`, `shade(hex, amount)` and `reducedMotion()`. Respect `reducedMotion()`:
calm ambient movement when it returns true.
