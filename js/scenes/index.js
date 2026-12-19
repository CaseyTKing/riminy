/* ==========================================================================
   scenes/index.js: the journey, in order.

   To add, remove or reorder scenes, edit this list. Each entry is a
   function that creates a scene (see README.md, "Adding a scene").
   Every scene has an `accent`: its light colour. Along the journey they
   move from morning gold through sunset to deep night blue.
   ========================================================================== */

import createGarden from './garden.js';
import createRoses from './roses.js';
import createMeadow from './meadow.js';
import createBeach from './beach.js';
import createReef from './reef.js';
import createWindow from './window.js';
import createStars from './stars.js';
import createFireworks from './fireworks.js';

export const SCENES = [
  createGarden,
  createRoses,
  createMeadow,
  createBeach,
  createReef,
  createWindow,
  createStars,
  createFireworks,
];
