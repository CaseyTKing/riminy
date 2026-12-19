/* ==========================================================================
   ascii.js: turns soft, glowing pictures into dense ASCII.

   How the look works
   ------------------
   Scenes never place characters themselves. They paint ordinary shapes
   (petals, stems, glows, gradients) onto a small hidden canvas: the
   "source". This renderer then looks at every character cell of the
   screen and asks the source two things:

     how bright is it here?  → picks a character, from ' ' . : - = + * # % @
     what colour is it here? → colours that character

   so a bright pink petal becomes a cluster of dense pink '@#%' and its
   soft edge thins out into ': .' on the black. A blurred copy of the source
   is added underneath as a faint bloom, and each cell flickers very
   slightly so the characters feel alive.

   Because shapes move smoothly in the source, motion stays fluid even
   though the output is made of fixed character cells.

   It runs as one WebGL fragment shader (fast even on phones). Browsers
   without WebGL get a slower Canvas 2D fallback that looks the same,
   minus the bloom.

   Coordinates ("units")
   ---------------------
   Scenes draw in square units where 1 unit = the width of one character
   cell. A cell is two units tall. So a circle of radius 5 looks round, and
   the screen is W = cols units wide and H = rows * 2 units tall.
   ========================================================================== */

const MONO =
  '"Cascadia Mono", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace';

/* Characters that may appear, in any order: they are sorted by how much
   ink they put on screen when the atlas is built (fonts differ).
   No tall characters like | [ ] ( ): they make stripes in solid areas. */
const CANDIDATES = ' .\'`,:;-~^"+=*<>!ox%#&@8$';
const RAMP_SIZE = 18; // how many brightness steps
const SS = 2; // source pixels per cell, each way (2×2 = light antialiasing)

/* Cell width in CSS px for a given screen width. Smaller = more detail.
   ~260 columns on a laptop, ~95 on a phone. */
function cellWidthFor(width) {
  return Math.max(4, Math.min(5.8, width / 260));
}

/* ------------------------------------------------------------------------ */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;   // pixel positions on 3x phones need it
#else
precision mediump float;
#endif
uniform sampler2D uSrc;     // the scene, SS×SS pixels per cell
uniform sampler2D uAtlas;   // RAMP_SIZE glyphs side by side, white on clear
uniform vec2 uGrid;         // cols, rows
uniform vec2 uCell;         // cell size in device px
uniform float uHeight;      // canvas height in device px
uniform float uN;           // glyphs in the atlas (ramp + 4 edge glyphs)
uniform float uRamp;        // how many of them are the brightness ramp
uniform float uEdge;        // how sharp a change counts as an edge
uniform float uTime;
uniform float uGlow;        // bloom strength
uniform sampler2D uBlur;    // a tiny copy of the source: upscaled, it is a soft blur

float lum(vec2 c) {
  vec3 s = texture2D(uSrc, (c + 0.5) / uGrid).rgb;
  return max(s.r, max(s.g, s.b));
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uHeight - gl_FragCoord.y); // y down
  vec2 cell = floor(p / uCell);
  vec2 local = (p - cell * uCell) / uCell;
  vec2 uvCell = (cell + 0.5) / uGrid;
  vec2 uvPix = p / (uGrid * uCell);

  vec3 outc = vec3(0.0);

  if (cell.x < uGrid.x && cell.y < uGrid.y) {
    vec3 src = texture2D(uSrc, uvCell).rgb;
    float b = max(src.r, max(src.g, src.b));
    // Very faint light makes no characters (it only shows in the bloom),
    // so the background stays truly black.
    // A gentle flicker: each cell's brightness wobbles a little, a few
    // times a second, so the texture of characters is never frozen.
    float flick = hash(cell + floor(uTime * 6.0)) - 0.5;
    float bb = clamp(b + flick * 0.035 * step(0.04, b), 0.0, 1.0);
    float idx = b < 0.07 ? 0.0 : max(1.0, floor(bb * (uRamp - 1.0) + 0.5));

    // Edges: where brightness changes sharply (the rim of a petal, the
    // side of a stem) use a character that follows it: a bar, a slash,
    // a dash or a backslash, depending on the edge's angle.
    // This outlines shapes, so small things stay readable.
    float tl = lum(cell + vec2(-1.0, -1.0)), t = lum(cell + vec2(0.0, -1.0)), tr = lum(cell + vec2(1.0, -1.0));
    float l = lum(cell + vec2(-1.0, 0.0)), r = lum(cell + vec2(1.0, 0.0));
    float bl = lum(cell + vec2(-1.0, 1.0)), bm = lum(cell + vec2(0.0, 1.0)), br = lum(cell + vec2(1.0, 1.0));
    float gx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
    float gy = ((bl + 2.0 * bm + br) - (tl + 2.0 * t + tr)) * 0.5; // a row is 2 units tall
    // Only the bright side of a strong edge, so thin features (grass)
    // do not turn into rows of bars.
    float around = (l + r + t + bm) * 0.25;
    if (b > 0.45 && b >= around && length(vec2(gx, gy)) > uEdge) {
      float a = atan(gy, gx);
      if (a < 0.0) a += 3.14159265;
      float e = a < 0.3927 || a >= 2.7489 ? 0.0   // gradient across: |
              : a < 1.1781 ? 1.0                   // diagonal: /
              : a < 1.9635 ? 2.0                   // gradient up/down: -
              : 3.0;                               // the other diagonal
      idx = uRamp + e;
      bb = max(bb, 0.6);
    }
    float cov = texture2D(uAtlas, vec2((idx + clamp(local.x, 0.02, 0.98)) / uN, local.y)).a;
    // Colour: the cell's hue at a pleasant brightness. Dim cells are
    // shown with sparse characters rather than as dark colour.
    // pow() deepens the hue a little, so pinks and greens stay rich
    // instead of washing out towards white.
    vec3 hue = pow(src / max(b, 0.001), vec3(1.5));
    outc = hue * mix(0.55, 1.12, max(b, bb * step(uRamp - 0.5, idx))) * cov;
  }

  // Bloom: a soft halo, from the tiny copy stretched over the screen.
  outc += texture2D(uBlur, uvPix).rgb * uGlow;

  gl_FragColor = vec4(min(outc, vec3(1.0)), 1.0);
}
`;

export class AsciiRenderer {
  /** @param {HTMLCanvasElement} canvas  the visible canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.glow = 0.16;
    this.edge = 2.4; // lower = more outlines
    this.gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (this.gl) this._initGL();
    else this.ctx2d = canvas.getContext('2d');
  }

  /* Size everything to the screen. Returns the layout scenes need. */
  resize(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cwDev = Math.max(4, Math.round(cellWidthFor(width) * dpr));
    const chDev = cwDev * 2;
    const devW = Math.round(width * dpr);
    const devH = Math.round(height * dpr);

    this.dpr = dpr;
    this.cwDev = cwDev;
    this.chDev = chDev;
    this.cols = Math.ceil(devW / cwDev);
    this.rows = Math.ceil(devH / chDev);
    this.cw = cwDev / dpr; // CSS px per cell (and per unit)
    this.ch = chDev / dpr;

    this.canvas.width = devW;
    this.canvas.height = devH;
    this.canvas.style.width = width + 'px';
    this.canvas.style.height = height + 'px';

    this._buildAtlas();
    if (this.gl) {
      this.gl.viewport(0, 0, devW, devH);
      this._uploadAtlas();
    }
    return this.layout();
  }

  layout() {
    return {
      cols: this.cols,
      rows: this.rows,
      W: this.cols, // width in units
      H: this.rows * 2, // height in units
      srcW: this.cols * SS,
      srcH: this.rows * SS,
    };
  }

  /* Make a source canvas of the right size, with its context already
     scaled to units. Scenes draw into these. */
  makeSurface() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const s = { canvas, ctx };
    this.sizeSurface(s);
    return s;
  }
  sizeSurface(s) {
    s.canvas.width = this.cols * SS;
    s.canvas.height = this.rows * SS;
    // 1 unit = SS px across, SS/2 px down (a cell is 2 units tall).
    s.ctx.setTransform(SS, 0, 0, SS / 2, 0, 0);
    s.ctx.imageSmoothingEnabled = true;
  }

  /* Page pixels → units. */
  toUnits(px, py) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (px - r.left) / this.cw, y: (py - r.top) / this.cw };
  }

  /* ---------- glyph atlas ---------- */
  _buildAtlas() {
    const w = this.cwDev, h = this.chDev;
    const fontPx = Math.round(w / 0.6);
    const font = `${fontPx}px ${MONO}`;

    // Measure how much ink each candidate character uses.
    const probe = document.createElement('canvas');
    probe.width = w;
    probe.height = h;
    const pc = probe.getContext('2d', { willReadFrequently: true });
    pc.font = font;
    pc.textAlign = 'center';
    pc.textBaseline = 'middle';
    const scored = [];
    for (const ch of new Set(CANDIDATES)) {
      pc.clearRect(0, 0, w, h);
      pc.fillStyle = '#fff';
      pc.fillText(ch, w / 2, h / 2 + 0.5);
      const d = pc.getImageData(0, 0, w, h).data;
      let sum = 0;
      for (let i = 3; i < d.length; i += 4) sum += d[i];
      scored.push({ ch, ink: sum });
    }
    scored.sort((a, b) => a.ink - b.ink);

    // Pick RAMP_SIZE characters spread evenly by ink, space first and the
    // densest last. Walking the sorted list forwards keeps the ramp
    // strictly increasing (a bright cell always gets a denser character).
    const inked = scored.filter((s) => s.ch !== ' ');
    const max = inked[inked.length - 1].ink;
    const ramp = [' '];
    let j = 0;
    for (let i = 1; i < RAMP_SIZE && j < inked.length; i++) {
      const target = (i / (RAMP_SIZE - 1)) * max;
      const left = RAMP_SIZE - 1 - i; // picks still to make after this one
      while (j < inked.length - 1 - left && inked[j].ink < target) j++;
      ramp.push(inked[j].ch);
      j++;
    }
    ramp[ramp.length - 1] = inked[inked.length - 1].ch;
    this.ramp = ramp;

    // After the ramp come the four edge characters (see the shader).
    this.glyphs = ramp.concat(['|', '/', '-', '\\']);
    const atlas = document.createElement('canvas');
    atlas.width = w * this.glyphs.length;
    atlas.height = h;
    const ac = atlas.getContext('2d');
    ac.font = font;
    ac.textAlign = 'center';
    ac.textBaseline = 'middle';
    ac.fillStyle = '#fff';
    this.glyphs.forEach((ch, i) => ac.fillText(ch, i * w + w / 2, h / 2 + 0.5));
    this.atlas = atlas;
    this.font = font;
  }

  /* ---------- WebGL ---------- */
  _initGL() {
    const gl = this.gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.prog = prog;

    // One big triangle covering the screen.
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = (unit) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.srcTex = tex(0);
    this.atlasTex = tex(1);
    this.blurTex = tex(2);

    this.u = {};
    for (const name of ['uSrc', 'uAtlas', 'uBlur', 'uGrid', 'uCell', 'uHeight', 'uN', 'uRamp', 'uEdge', 'uTime', 'uGlow']) {
      this.u[name] = gl.getUniformLocation(prog, name);
    }
    gl.uniform1i(this.u.uSrc, 0);
    gl.uniform1i(this.u.uAtlas, 1);
    gl.uniform1i(this.u.uBlur, 2);

    // If the GPU drops the context (phone under memory pressure), rebuild.
    this.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.canvas.addEventListener('webglcontextrestored', () => {
      this._initGL();
      this._uploadAtlas();
    });
  }

  _uploadAtlas() {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlas);
  }

  /* Draw one frame from a source canvas (see makeSurface). */
  render(source, time) {
    if (!this.gl) return this._render2d(source);
    const gl = this.gl;
    if (gl.isContextLost()) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    // Bloom source: shrink the picture twice (each step averages pixels).
    if (this.glow > 0) {
      const b = this._blurStages ??= [document.createElement('canvas'), document.createElement('canvas')];
      // Second stage: 1/6 across, 1/3 down. Cells are 1:2, so this keeps the blur round.
      const sizes = [[Math.ceil(this.cols / 2), Math.ceil(this.rows / 2)], [Math.ceil(this.cols / 6), Math.ceil(this.rows / 3)]];
      let from = source;
      b.forEach((c, i) => {
        const [w, h] = sizes[i];
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        const x = c.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.drawImage(from, 0, 0, w, h);
        from = c;
      });
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.blurTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
    }
    gl.uniform2f(this.u.uGrid, this.cols, this.rows);
    gl.uniform2f(this.u.uCell, this.cwDev, this.chDev);
    gl.uniform1f(this.u.uHeight, this.canvas.height);
    gl.uniform1f(this.u.uN, this.glyphs.length);
    gl.uniform1f(this.u.uRamp, this.ramp.length);
    gl.uniform1f(this.u.uEdge, this.edge);
    gl.uniform1f(this.u.uTime, time);
    gl.uniform1f(this.u.uGlow, this.glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---------- Canvas 2D fallback (no WebGL) ---------- */
  _render2d(source) {
    const ctx = this.ctx2d;
    if (!this._small) {
      this._small = document.createElement('canvas');
      this._sctx = this._small.getContext('2d', { willReadFrequently: true });
    }
    const { cols, rows } = this;
    if (this._small.width !== cols || this._small.height !== rows) {
      this._small.width = cols;
      this._small.height = rows;
    }
    this._sctx.drawImage(source, 0, 0, cols, rows);
    const d = this._sctx.getImageData(0, 0, cols, rows).data;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.font = this.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const n = this.ramp.length;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const m = Math.max(r, g, b) / 255;
        if (m < 0.07) continue;
        const k = Math.min(1.12, 0.55 + 0.57 * m) / Math.max(m, 0.001) / 255;
        ctx.fillStyle = `rgb(${Math.min(255, r * k * 255) | 0},${Math.min(255, g * k * 255) | 0},${Math.min(255, b * k * 255) | 0})`;
        ctx.fillText(this.ramp[Math.max(1, Math.round(m * (n - 1)))], (x + 0.5) * this.cwDev, (y + 0.5) * this.chDev);
      }
    }
  }
}
