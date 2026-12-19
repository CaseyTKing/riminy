# Sounds

All optional. Drop files here with exactly these names and each scene will fade its sound in.
Any file that's missing is simply skipped, so the site works silently without them.

| File | Where it plays | What to look for |
|---|---|---|
| `intro.mp3` | intro screen | very soft music box or piano (only heard after the first click) |
| `garden-birdsong.mp3` | 1. Garden | morning birdsong, light breeze |
| `roses-breeze.mp3` | 2. Rose garden | gentle wind through leaves, distant birds |
| `meadow-crickets.mp3` | 3. Sunset meadow | evening crickets, warm field ambience |
| `beach-waves.mp3` | 4. Beach | slow waves on sand, a far-off gull |
| `reef-underwater.mp3` | 5. Reef | muffled underwater ambience, bubbles |
| `window-rain.mp3` | 6. Rainy window | rain on glass, indoors, maybe a crackling candle or fire |
| `stars-night.mp3` | 7. Starry night | quiet night, soft crickets or a gentle synth pad |
| `fireworks.mp3` | 8. Fireworks | distant fireworks with a calm background |
| `letter.mp3` | final letter | the song that means something to you two |

Tips:
- Each file loops, so pick sounds that loop cleanly (many ambience recordings are made to loop).
  30 seconds to 2 minutes is plenty.
- Keep them small: MP3 at 96–128 kbps, mono is fine for ambience. Large files delay the fade-in.
- They're played at a soft volume and crossfade over 2.5 seconds; the mute button is always available.
- To use different names or add a sound for a new scene, edit `TRACKS` in `js/core/audio.js`.

## Free sources

Check each sound's licence; the ones below are free to use, some ask for credit.

- **Pixabay Sound Effects**: https://pixabay.com/sound-effects/ (no credit needed)
- **Freesound**: https://freesound.org/ (filter by the "Creative Commons 0" licence to skip attribution)
- **Mixkit**: https://mixkit.co/free-sound-effects/ (free licence, no credit needed)
- **BBC Sound Effects**: https://sound-effects.bbcrewind.co.uk/ (free for personal use)

Search terms that work well: "birdsong morning loop", "crickets night ambience", "ocean waves loop",
"underwater ambience", "rain on window", "night ambience", "fireworks distant".

Note: sound can't load when the page is opened straight from a file (`file://`). Use a local server
(see the main README) or the real website.
