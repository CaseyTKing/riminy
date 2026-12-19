/* ==========================================================================
   input.js: mouse, touch, keyboard.

   Keeps one shared `pointer` object up to date (in units, see core/ascii.js) and
   turns raw events into three simple callbacks:

     onTap(x, y)    a click, or a touch that didn't turn into a swipe
     onSwipe(dir)   +1 = swipe left (go next), -1 = swipe right (go back)
     onKey(dir)     arrow keys, same convention

   Swipes follow the momentum rule: a quick flick counts even if it is
   short, so you don't have to drag across the whole screen.
   ========================================================================== */

export const pointer = {
  x: -999, // units from the left (1 unit = one character width)
  y: -999, // units from the top (a character is 2 units tall)
  px: 0, // page pixels
  py: 0,
  inside: false, // is the pointer over the stage?
  down: false,
  type: 'mouse', // 'mouse' | 'touch' | 'pen'
  vx: 0, // velocity, units per second, smoothed
  vy: 0,
  speed: 0, // units per second, smoothed: used for "startled" reactions
  moved: 0, // timestamp of the last move
};

const SWIPE_DISTANCE = 60; // px: a long, slow drag also counts
const SWIPE_VELOCITY = 0.11; // px per ms: a quick flick counts
const TAP_SLOP = 12; // px a finger can wobble and still be a tap

/**
 * @param {HTMLElement} stage   element that receives pointer events
 * @param {(px:number, py:number) => {x:number,y:number}} toUnits
 * @param {{onTap:Function, onSwipe:Function, onKey:Function, onMove?:Function}} handlers
 */
export function initInput(stage, toUnits, handlers) {
  let start = null; // { x, y, t, id } for the active touch

  const updatePos = (e) => {
    const c = toUnits(e.clientX, e.clientY);
    const now = performance.now();
    const dt = Math.max(1, now - (pointer.moved || now - 16)) / 1000;
    const d = Math.hypot(c.x - pointer.x, c.y - pointer.y);
    // Smoothed speed so one jumpy event doesn't spook every bird.
    if (pointer.inside && d < 400) pointer.speed = pointer.speed * 0.7 + (d / dt) * 0.3;
    // Smoothed velocity (units per second), for things that get pushed the way you move.
    if (pointer.inside && d < 400) {
      pointer.vx = pointer.vx * 0.7 + ((c.x - pointer.x) / dt) * 0.3;
      pointer.vy = pointer.vy * 0.7 + ((c.y - pointer.y) / dt) * 0.3;
    }
    pointer.x = c.x;
    pointer.y = c.y;
    pointer.px = e.clientX;
    pointer.py = e.clientY;
    pointer.moved = now;
    pointer.type = e.pointerType || 'mouse';
    pointer.inside = true;
  };

  stage.addEventListener('pointermove', (e) => {
    updatePos(e);
    handlers.onMove?.();
  });

  stage.addEventListener('pointerleave', (e) => {
    // On touch, pointerleave fires as the finger lifts: keep the last
    // position briefly so creatures still react to the tap.
    if (e.pointerType === 'mouse') pointer.inside = false;
    pointer.down = false;
  });

  stage.addEventListener('pointerdown', (e) => {
    updatePos(e);
    pointer.down = true;
    if (e.pointerType === 'mouse') {
      // Mouse: react immediately on press (feels snappier than on release).
      if (e.button === 0) handlers.onTap(pointer.x, pointer.y);
      return;
    }
    // Touch/pen: wait to see if this becomes a swipe. Ignore extra fingers.
    if (start) return;
    start = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  });

  const endTouch = (e) => {
    pointer.down = false;
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const dt = Math.max(1, performance.now() - start.t);
    start = null;
    const horizontal = Math.abs(dx) > Math.abs(dy) * 1.3;
    const velocity = Math.abs(dx) / dt;
    if (horizontal && (Math.abs(dx) > SWIPE_DISTANCE || (velocity > SWIPE_VELOCITY && Math.abs(dx) > 25))) {
      handlers.onSwipe(dx < 0 ? 1 : -1);
    } else if (Math.hypot(dx, dy) < TAP_SLOP) {
      handlers.onTap(pointer.x, pointer.y);
    }
    // Touch has no hover: let the "cursor" fade away after a moment.
    setTimeout(() => {
      if (!pointer.down && pointer.type !== 'mouse') pointer.inside = false;
    }, 900);
  };
  stage.addEventListener('pointerup', endTouch);
  stage.addEventListener('pointercancel', () => {
    start = null;
    pointer.down = false;
  });

  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') handlers.onKey(1);
    else if (e.key === 'ArrowLeft') handlers.onKey(-1);
    else return;
    e.preventDefault();
  });
}
