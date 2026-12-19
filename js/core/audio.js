/* ==========================================================================
   audio.js: ambient sound with crossfades.

   - Uses the Web Audio API (not plain <audio> volume) because iOS Safari
     ignores `audio.volume`, so crossfades would not work on iPhones.
   - Nothing plays until unlock() is called from a click (browsers block
     sound that starts without a user gesture).
   - If a file is missing or fails to decode, that track is silently
     skipped. The site works perfectly well with no audio files at all.
   - Note: fetch() doesn't work on file:// URLs, so test audio through a
     local web server (see README.md).
   ========================================================================== */

/* Map of track name → file. Scenes refer to tracks by name.
   Add a line here when you add a scene with its own sound. */
export const TRACKS = {
  intro: 'assets/audio/intro.mp3',
  garden: 'assets/audio/garden-birdsong.mp3',
  roses: 'assets/audio/roses-breeze.mp3',
  meadow: 'assets/audio/meadow-crickets.mp3',
  beach: 'assets/audio/beach-waves.mp3',
  reef: 'assets/audio/reef-underwater.mp3',
  window: 'assets/audio/window-rain.mp3',
  stars: 'assets/audio/stars-night.mp3',
  fireworks: 'assets/audio/fireworks.mp3',
  letter: 'assets/audio/letter.mp3',
};

const FADE_SECONDS = 2.5; // crossfade length between scenes
const VOLUME = 0.6; // master ambient volume (0–1)

class AudioManager {
  constructor() {
    this.ctx = null; // AudioContext, created on unlock
    this.master = null; // master GainNode (mute toggles this)
    this.buffers = new Map(); // name → AudioBuffer | null (null = missing)
    this.loading = new Map(); // name → Promise
    this.current = null; // { name, source, gain }
    this.wanted = null; // the track the current scene asked for
    this.muted = localStorage.getItem('muted') === '1';
  }

  /* Call from inside a click/tap handler. Safe to call more than once. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return; // very old browser: stay silent
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : VOLUME;
      this.master.connect(this.ctx.destination);

      // Pause sound when the tab is hidden; resume when it comes back.
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend();
        else this.ctx.resume();
      });
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.wanted) this.play(this.wanted);
  }

  /* Fetch + decode a track once. Resolves to the buffer, or null. */
  _load(name) {
    if (this.buffers.has(name)) return Promise.resolve(this.buffers.get(name));
    if (this.loading.has(name)) return this.loading.get(name);
    const url = TRACKS[name];
    const p = (url ? fetch(url) : Promise.reject())
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((data) => new Promise((res, rej) => this.ctx.decodeAudioData(data, res, rej)))
      .catch(() => null) // missing file → silence, never an error
      .then((buf) => {
        this.buffers.set(name, buf);
        this.loading.delete(name);
        return buf;
      });
    this.loading.set(name, p);
    return p;
  }

  /* Crossfade to a track by name. Pass null for silence. */
  async play(name) {
    this.wanted = name;
    if (!this.ctx) return; // not unlocked yet; unlock() will retry
    if (this.current?.name === name) return;

    // Fade out whatever is playing.
    const old = this.current;
    this.current = null;
    if (old) this._fadeOut(old);
    if (!name) return;

    const buf = await this._load(name);
    // The visitor may have moved on while we were loading.
    if (!buf || this.wanted !== name || this.current) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + FADE_SECONDS);
    source.connect(gain).connect(this.master);
    source.start();
    this.current = { name, source, gain };
  }

  _fadeOut({ source, gain }) {
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
    source.stop(now + FADE_SECONDS + 0.1);
  }

  /* Short one-shot sound effects (e.g. a firework pop). Optional. */
  async sfx(name, volume = 1) {
    if (!this.ctx || this.muted) return;
    const buf = await this._load(name);
    if (!buf) return;
    const s = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    g.gain.value = volume;
    s.buffer = buf;
    s.connect(g).connect(this.master);
    s.start();
  }

  setMuted(muted) {
    this.muted = muted;
    localStorage.setItem('muted', muted ? '1' : '0');
    if (!this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(muted ? 0 : VOLUME, now + 0.25);
  }
}

export const audio = new AudioManager();
