// Puts the film on the canvas. The camera is nearly always somewhere between two frames of the film. The graphics chip
// makes the picture for exactly that place, by moving the pixels of the frames on either side the way they travel from
// one to the other. Laying the two over each other instead shows everything double, which looks like stutter at a slow
// pace. That is what is left where there is no graphics chip to ask.
export const GRID = { wide: [16, 9], tall: [9, 16] }; // How finely the movement is known: so many places across and down.

const VERTEX = `#version 300 es
out vec2 p;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); p = vec2(q.x, 1. - q.y) * 2. - vec2(0., 1.); gl_Position = vec4(q * 4. - 1., 0., 1.); }`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D a, b, moves;
uniform float t, w; // How far the camera is from a to b, and how much b counts.
uniform vec2 size;
in vec2 p;
out vec4 color;
// A sharper way to read between pixels (Catmull-Rom), so that a picture on the move is as crisp as one at rest.
vec3 read(sampler2D s, vec2 at) {
  vec2 q = at * size, c = floor(q - .5) + .5, f = q - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 m = w1 + w2, l = (c - 1.) / size, h = (c + 2.) / size, k = (c + w2 / m) / size;
  vec4 sum = vec4(texture(s, vec2(k.x, l.y)).rgb, 1.) * m.x * w0.y + vec4(texture(s, vec2(l.x, k.y)).rgb, 1.) * w0.x * m.y
    + vec4(texture(s, k).rgb, 1.) * m.x * m.y + vec4(texture(s, vec2(h.x, k.y)).rgb, 1.) * w3.x * m.y + vec4(texture(s, vec2(k.x, h.y)).rgb, 1.) * m.x * w3.y;
  return clamp(sum.rgb / sum.a, 0., 1.);
}
void main() {
  vec2 d = texture(moves, p).rg, pa = p - d * t, pb = p + d * (1. - t);
  float v = w;
  if (w > 0. && w < 1.) { // At the edges only one of the two may have this part of the picture.
    bool ia = all(equal(pa, clamp(pa, 0., 1.))), ib = all(equal(pb, clamp(pb, 0., 1.)));
    if (ia != ib) v = ib ? 1. : 0.;
  }
  color = vec4(v <= 0. ? read(a, pa) : v >= 1. ? read(b, pb) : mix(read(a, pa), read(b, pb), v), 1.);
}`;

class Chip {
  moves = true;
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
    const name = gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    if (!gl || /swiftshader|llvmpipe|software|basic render/i.test(name)) throw new Error('no graphics chip');
    this.canvas = canvas;
    this.start();
  }
  start() {
    const { gl } = this, program = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'no program');
    gl.useProgram(program);
    this.at = Object.fromEntries(['a', 'b', 'moves', 't', 'w', 'size'].map(n => [n, gl.getUniformLocation(program, n)]));
    this.slots = [0, 1, 2].map(unit => {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      for (const size of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, size, gl.LINEAR);
      return { unit, holds: null };
    });
    gl.uniform1i(this.at.moves, 2);
    this.last = null;
  }
  // A frame stays with the chip until another needs its place, so that each is handed over once.
  place(frame, spare) {
    const { gl } = this, slot = this.slots.slice(0, 2).find(s => s.holds === frame) ?? this.slots.slice(0, 2).find(s => s !== spare && s.holds !== this.keep) ?? this.slots.slice(0, 2).find(s => s !== spare);
    if (slot.holds !== frame) {
      gl.activeTexture(gl.TEXTURE0 + slot.unit);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame);
      slot.holds = frame;
    }
    return slot;
  }
  // a and b: the frames on either side. t: where between them. w: how much b counts. travel: where every part goes.
  show(a, b, t, w, travel, [cols, rows], [width, height]) {
    const { gl, canvas, at } = this;
    if (gl.isContextLost()) return false;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height); }
    const first = w < 1 ? a : b;
    this.keep = w > 0 && w < 1 ? b : null;
    const one = this.place(first), two = this.keep ? this.place(b, one) : one;
    gl.uniform1i(at.a, one.unit); gl.uniform1i(at.b, two.unit);
    const slot = this.slots[2], still = !travel || (w <= 0 ? t === 0 : w >= 1 && t === 1);
    if (slot.holds !== (still ? 'none' : travel)) {
      gl.activeTexture(gl.TEXTURE2);
      if (still) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 1, 1, 0, gl.RG, gl.FLOAT, new Float32Array(2));
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, cols, rows, 0, gl.RG, gl.FLOAT, travel);
      slot.holds = still ? 'none' : travel;
    }
    gl.uniform1f(at.t, t); gl.uniform1f(at.w, w);
    gl.uniform2f(at.size, first.displayWidth ?? first.width, first.displayHeight ?? first.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!this.sure && first.displayWidth) this.check();
    return true;
  }
  // Once, on the first frame of film: has the chip really taken it? Some take it without a word and show nothing.
  check() {
    const { gl, canvas: { width, height } } = this, row = new Uint8Array(width * 4);
    gl.readPixels(0, height >> 1, width, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
    if (gl.getError() || !row.some((v, i) => i % 4 < 3 && v > 24)) throw new Error('the film does not reach the chip');
    this.sure = true;
  }
}

class Plain {
  moves = false;
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.over = document.createElement('canvas').getContext('2d', { alpha: false }); // Holds the frame that is melting in.
  }
  show(a, b, t, w, travel, grid, [width, height]) {
    const { ctx, over, canvas } = this;
    if (canvas.width !== width || canvas.height !== height) for (const c of [canvas, over.canvas]) { c.width = width; c.height = height; this.under = null; }
    ctx.drawImage(w < 1 ? a : b, 0, 0, width, height);
    if (w > 0 && w < 1) {
      // By way of a second canvas: WebKit takes no notice of what is underneath when a video frame is drawn half transparent.
      if (this.under !== b) { over.drawImage(b, 0, 0, width, height); this.under = b; }
      ctx.globalAlpha = w; ctx.drawImage(over.canvas, 0, 0); ctx.globalAlpha = 1;
    }
    return true;
  }
}

export class Painter {
  constructor(canvas, redraw) {
    this.canvas = canvas;
    try { this.way = new Chip(canvas); } catch { this.way = new Plain(this.fresh()); }
    this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.canvas.classList.remove('painted'); });
    this.canvas.addEventListener('webglcontextrestored', () => { try { this.way.start(); } catch { this.way = new Plain(this.fresh()); } redraw(); });
  }
  get moves() { return this.way.moves; }
  // A canvas that has been used one way cannot be used the other.
  fresh() { const c = this.canvas.cloneNode(); c.classList.remove('painted'); this.canvas.replaceWith(c); this.canvas = c; return c; }
  show(...picture) {
    let done;
    try { done = this.way.show(...picture); } catch (err) {
      if (!this.way.moves) throw err;
      this.way = new Plain(this.fresh());
      done = this.way.show(...picture);
    }
    if (done) this.canvas.classList.add('painted');
    return done;
  }
}
