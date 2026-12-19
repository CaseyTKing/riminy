/* ==========================================================================
   content.js: everything personal lives here.

   This is the only file you need to edit to make the site yours.
   Each placeholder in [SQUARE BRACKETS] is meant to be replaced.
   Line breaks: use \n inside a string, or a template string (backticks).
   ========================================================================== */

export const content = {
  /* Her name. Drawn in big ASCII letters on the intro screen and, later,
     spelled out in sparks by the firework finale. Any characters work. */
  name: 'Riminy',

  /* Small line under the name on the intro screen. */
  introLine: 'Click anywhere to begin',

  /* Shown in the browser tab. */
  pageTitle: 'For Riminy',

  /* One hidden love note per scene. Each scene hides one clickable spot
     (a snail, a shell, a star...) that opens its note in a popup.
     Keep them short-ish; a few sentences reads best in the popup. */
  notes: {
    garden:    '[LOVE NOTE FOR GARDEN]',
    roses:     '[LOVE NOTE FOR ROSE GARDEN]',
    meadow:    '[LOVE NOTE FOR SUNSET MEADOW]',
    beach:     '[LOVE NOTE FOR BEACH]',
    reef:      '[LOVE NOTE FOR UNDERWATER REEF]',
    window:    '[LOVE NOTE FOR RAINY WINDOW]',
    stars:     '[LOVE NOTE FOR STARRY NIGHT]',
    fireworks: '[LOVE NOTE FOR FIREWORKS]',
  },

  /* Optional: a short title above each note. Leave as '' for none. */
  noteTitles: {
    garden:    'Found in the grass',
    roses:     '',
    meadow:    '',
    beach:     '',
    reef:      '',
    window:    '',
    stars:     '',
    fireworks: '',
  },

  /* The final letter, shown after the fireworks inside an ASCII border.
     Paragraphs are separated by a blank line. */
  letter: {
    greeting: '[GREETING, e.g. "My dearest Riminy,"]',
    body: `[FINAL LETTER: FIRST PARAGRAPH]

[FINAL LETTER: SECOND PARAGRAPH]

[FINAL LETTER: AS MANY PARAGRAPHS AS YOU LIKE]`,
    signoff: '[SIGN-OFF, e.g. "Forever yours,"]',
    signature: '[YOUR NAME]',
  },

  /* A short hint shown once in the first scene, so she knows things are
     clickable. Set to '' to hide it. */
  firstHint: 'Try clicking the grass, and saying hello to the dogs',
};
