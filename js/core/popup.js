/* ==========================================================================
   popup.js: the soft love-note popup.

   Built on the native <dialog> element, which gives us focus trapping and
   Escape-to-close for free. The open/close animation is a CSS transition
   driven by the data-state attribute (see .note in css/main.css):
   enter 260ms ease-out from scale(0.96), exit faster at 180ms.
   ========================================================================== */

const EXIT_MS = 180; // keep in sync with the CSS exit duration

let dialog, titleEl, bodyEl, onCloseCb;
let openedAt = 0;

export function initPopup() {
  dialog = document.getElementById('note');
  titleEl = dialog.querySelector('.note-title');
  bodyEl = dialog.querySelector('.note-body');

  dialog.querySelector('.note-close').addEventListener('click', closeNote);

  // Clicking the dimmed backdrop (the dialog element itself, outside the
  // card) closes the note too. On touch screens the tap that *opened* the
  // note is followed by a "click" event that lands on the new backdrop, so
  // backdrop clicks in the first moment after opening are ignored.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog && performance.now() - openedAt > 400) closeNote();
  });

  // Escape: animate out instead of the browser's instant close.
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeNote();
  });
}

/* Show a note. `text` may contain line breaks (\n). */
export function showNote(text, title = '', onClose) {
  onCloseCb = onClose;
  titleEl.textContent = title;
  titleEl.hidden = !title;
  bodyEl.textContent = text;
  dialog.dataset.state = 'closed';
  dialog.showModal();
  openedAt = performance.now();
  // Next frame: switch to "open" so the CSS transition runs.
  requestAnimationFrame(() => requestAnimationFrame(() => (dialog.dataset.state = 'open')));
}

export function closeNote() {
  if (!dialog.open || dialog.dataset.state === 'closing') return;
  dialog.dataset.state = 'closing';
  setTimeout(() => {
    dialog.close();
    dialog.dataset.state = 'closed';
    onCloseCb?.();
  }, EXIT_MS);
}

export const noteOpen = () => dialog?.open;
