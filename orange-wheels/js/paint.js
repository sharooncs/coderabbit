// Puts the picture on the canvas. Everything it is made of, frames of the film, frames of the sketch and the photograph of
// a stop, is a picture taken from one place of the walk. The camera is nearly always somewhere in between. The graphics
// chip moves every part of a picture to where it is seen from the camera, and lays the pictures over each other there.
const MOST = 3.2e6;   // Pixels to draw at most. More cannot be seen, and costs a phone its breath.
const CARDS = 3;      // Photographs the chip holds: the stop the camera is at and the ones on either side.

const VERTEX = `#version 300 es
uniform vec2 crop;
out vec2 p;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; // One triangle, larger than the canvas.
  p = .5 + vec2(q.x, -q.y) * .5 * crop;
  gl_Position = vec4(q, 0., 1.);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D a, b, card, film, photo; // The last two: how far each part has moved, for a and b, and for the photograph.
uniform float w, v;                        // How much b counts, and the photograph.
in vec2 p;
out vec4 color;
// A sharper way to read between pixels (Catmull-Rom), so that a picture on the move is as crisp as one at rest.
vec3 read(sampler2D s, vec2 at) {
  vec2 size = vec2(textureSize(s, 0)), q = at * size, c = floor(q - .5) + .5, f = q - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 m = w1 + w2, l = (c - 1.) / size, h = (c + 2.) / size, k = (c + w2 / m) / size;
  vec4 sum = vec4(texture(s, vec2(k.x, l.y)).rgb, 1.) * m.x * w0.y + vec4(texture(s, vec2(l.x, k.y)).rgb, 1.) * w0.x * m.y
    + vec4(texture(s, k).rgb, 1.) * m.x * m.y + vec4(texture(s, vec2(h.x, k.y)).rgb, 1.) * w3.x * m.y + vec4(texture(s, vec2(k.x, h.y)).rgb, 1.) * m.x * w3.y;
  return clamp(sum.rgb / sum.a, 0., 1.);
}
bool within(vec2 at) { return all(equal(at, clamp(at, 0., 1.))); }
void main() {
  vec3 c = vec3(0.);
  if (v < 1.) {
    vec4 d = texture(film, p);
    vec2 pa = p - d.rg, pb = p - d.ba;
    float u = w;
    if (w > 0. && w < 1. && within(pa) != within(pb)) u = within(pb) ? 1. : 0.; // Near an edge, one may not have this part.
    c = u <= 0. ? read(a, pa) : u >= 1. ? read(b, pb) : mix(read(a, pa), read(b, pb), u);
  }
  if (v > 0.) c = mix(c, texture(card, p - texture(photo, p).rg).rgb, v);
  color = vec4(c, 1.);
}`;

class Chip {
  moves = true;
  photos = true; // Whether photographs reach it whole.
  quality = 1;
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true });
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
    this.at = Object.fromEntries(['a', 'b', 'card', 'film', 'photo', 'w', 'v', 'crop'].map(n => [n, gl.getUniformLocation(program, n)]));
    let unit = 0;
    const slot = () => {
      const texture = gl.createTexture(), made = { unit, texture, holds: null };
      gl.activeTexture(gl.TEXTURE0 + unit++); gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      for (const size of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, size, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      return made;
    };
    this.film = slot(); this.photo = slot();
    this.frames = [slot(), slot()];
    this.cards = Array.from({ length: CARDS }, slot);
    gl.uniform1i(this.at.film, this.film.unit); gl.uniform1i(this.at.photo, this.photo.unit);
    this.sure = false;
  }
  fill(slot, picture) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + slot.unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    slot.holds = picture;
  }
  // A frame stays with the chip until another needs its place, so that each is handed over once.
  frame(picture, busy) {
    const slot = this.frames.find(s => s.holds === picture) ?? this.frames.find(s => s !== busy && s.holds !== this.next) ?? this.frames.find(s => s !== busy);
    if (slot.holds !== picture) this.fill(slot, picture);
    return slot;
  }
  keeps(picture) { return this.frames.some(s => s.holds === picture); }
  // Behind the photograph of a stop: the frame that will be needed first when the camera leaves.
  ready({ picture }) { if (this.sure && !this.gl.isContextLost()) this.frame(picture); }
  has(photograph) { return this.cards.some(s => s.holds === photograph); }
  // The photographs are large. They are handed over in slices, while the camera rests and before they are needed: all at
  // once would hold everything up for a moment. wanted: those not to be thrown out for it. Says whether it is complete.
  slice(photograph, piece, top, wanted) {
    const { gl } = this, { naturalWidth: width, naturalHeight: height } = photograph;
    const slot = this.cards.find(s => s.coming === photograph) ?? this.cards.find(s => !s.holds && !s.coming) ?? this.cards.find(s => !wanted.includes(s.holds));
    if (!slot || gl.isContextLost()) return false;
    gl.activeTexture(gl.TEXTURE0 + slot.unit);
    if (top === 0) {
      slot.holds = null; slot.coming = photograph;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else if (slot.coming !== photograph) return false;
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, top, gl.RGBA, gl.UNSIGNED_BYTE, piece);
    if (!this.trusted && piece.data && !this.arrived(slot, piece, top)) { this.photos = false; this.forget(); return false; }
    if (top + piece.height < height) return false;
    gl.generateMipmap(gl.TEXTURE_2D);
    slot.holds = photograph; slot.coming = null;
    return true;
  }
  // Once: is what the chip has now what it was given? If not, the photographs are shown as images instead.
  arrived({ texture }, { data, width, height }, top) {
    const { gl } = this, frame = gl.createFramebuffer(), got = new Uint8Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    this.trusted = [0.1, 0.3, 0.5, 0.7, 0.9].every(part => {
      const x = Math.floor(width * part), y = Math.floor(height * part), at = (y * width + x) * 4;
      gl.readPixels(x, top + y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, got);
      return [0, 1, 2].every(k => Math.abs(got[k] - data[at + k]) < 8);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(frame);
    return this.trusted;
  }
  forget() { for (const s of this.cards) s.holds = s.coming = null; }

  // a, b, photo: { picture, moved }, where moved says how far each part of it is from where the camera sees it, two numbers
  // for each place of the grid. w and v: how much b and the photograph count. film: its size. view: that of the window.
  show({ a, b, w, photo, v, grid, film, view }) {
    const { gl, canvas, at } = this;
    if (gl.isContextLost()) return false;
    const [width, height] = this.size(view), ratio = (view[0] / view[1]) / (film[0] / film[1]);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height); }
    gl.uniform2f(at.crop, Math.min(1, ratio), Math.min(1, 1 / ratio)); // Fill the window. What does not fit is cut off.
    const fresh = !this.sure && [a, b].find(p => p?.picture.displayWidth);
    if (fresh) { this.next = null; this.check(this.frame(fresh.picture)); }
    if (v < 1) {
      const first = w < 1 ? a : b, both = w > 0 && w < 1;
      this.next = both ? b.picture : null;
      const one = this.frame(first.picture), two = both ? this.frame(b.picture, one) : one;
      gl.uniform1i(at.a, one.unit); gl.uniform1i(at.b, two.unit);
      const d = this.field ??= new Float32Array(grid[0] * grid[1] * 4);
      for (let i = 0, j = 0; i < d.length; i += 4, j += 2) { d[i] = d[i + 2] = first.moved[j]; d[i + 1] = d[i + 3] = first.moved[j + 1]; if (both) { d[i + 2] = b.moved[j]; d[i + 3] = b.moved[j + 1]; } }
      this.travel(this.film, gl.RGBA16F, gl.RGBA, grid, d);
    }
    if (v > 0) {
      gl.uniform1i(at.card, this.cards.find(s => s.holds === photo.picture).unit);
      this.travel(this.photo, gl.RG16F, gl.RG, grid, photo.moved);
    }
    gl.uniform1f(at.w, w); gl.uniform1f(at.v, v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }
  travel(slot, kind, format, [cols, rows], numbers) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + slot.unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, kind, cols, rows, 0, format, gl.FLOAT, numbers);
  }
  size([width, height]) {
    const scale = Math.min(devicePixelRatio || 1, Math.sqrt(MOST / (width * height))) * this.quality;
    return [Math.round(width * scale), Math.round(height * scale)];
  }
  // Once, on the first frame of film: has the chip really taken it? Some take it without a word and show nothing.
  check(slot) {
    const { gl, canvas: { width, height }, at } = this, row = new Uint8Array(width * 4);
    gl.uniform1i(at.a, slot.unit); gl.uniform1i(at.b, slot.unit); gl.uniform1f(at.w, 0); gl.uniform1f(at.v, 0);
    this.travel(this.film, gl.RGBA16F, gl.RGBA, [1, 1], new Float32Array(4));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, height >> 1, width, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
    if (gl.getError() || !row.some((n, i) => i % 4 < 3 && n > 24)) throw new Error('the film does not reach the chip');
    this.sure = true;
  }
}

// Without a graphics chip: one frame melts into the next, and the photograph is an image laid over the canvas (film.js).
class Plain {
  moves = false;
  photos = false;
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.over = document.createElement('canvas').getContext('2d', { alpha: false }); // Holds the frame that is melting in.
  }
  show({ a, b, w, film: [width, height] }) {
    const { ctx, over, canvas } = this;
    for (const c of [canvas, over.canvas]) if (c.width !== width || c.height !== height) { c.width = width; c.height = height; this.under = null; }
    ctx.drawImage((w < 1 ? a : b).picture, 0, 0, width, height);
    if (w > 0 && w < 1) {
      // By way of a second canvas: WebKit takes no notice of what is underneath when a video frame is drawn half transparent.
      if (this.under !== b.picture) { over.drawImage(b.picture, 0, 0, width, height); this.under = b.picture; }
      ctx.globalAlpha = w; ctx.drawImage(over.canvas, 0, 0); ctx.globalAlpha = 1;
    }
    return true;
  }
  keeps() { return false; }
  ready() {}
  has() { return false; }
  slice() { return false; }
  forget() {}
}

export class Painter {
  constructor(canvas, redraw) {
    this.canvas = canvas;
    this.redraw = redraw;
    try { this.way = new Chip(canvas); } catch { this.plain(); return; }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.classList.remove('painted'); this.lost = true; this.redraw(); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; try { this.way.start(); } catch { this.plain(); } this.redraw(); });
  }
  // A canvas that has been used one way cannot be used the other.
  plain() {
    const c = this.canvas.cloneNode();
    c.classList.remove('painted');
    this.canvas.replaceWith(c);
    this.canvas = c;
    this.lost = false;
    this.way = new Plain(c);
  }
  get moves() { return this.way.moves; }
  get photos() { return this.way.photos; }
  has(photograph) { return !this.lost && this.way.has(photograph); }
  keeps(picture) { return !this.lost && this.way.keeps(picture); }
  ready(film) { if (!this.lost) this.way.ready(film); }
  slice(...piece) { return !this.lost && this.way.slice(...piece); }
  forget() { this.way.forget(); }
  show(picture) {
    let done;
    try { done = this.way.show(picture); } catch (err) {
      if (!this.way.moves) throw err;
      this.plain();
      done = Boolean(picture.a ?? picture.b) && this.way.show(picture);
      this.redraw();
    }
    if (done) this.canvas.classList.add('painted');
    return done;
  }

  // Watch how fast the pictures really come while the camera moves. If they are slow, draw fewer pixels. If that does not
  // help, it was not the drawing, and the last step is taken back.
  pace(ms) {
    if (!this.moves || this.tuned) return;
    const times = this.times ??= [];
    times.push(ms);
    if (times.length < 50) return;
    const usual = times.sort((x, y) => x - y)[25];
    this.times = null;
    if (this.before && usual > this.before * 0.9) { this.way.quality /= 0.75; this.tuned = true; }
    else if (usual > 21 && this.way.quality > 0.5) { this.before = usual; this.way.quality *= 0.75; }
    else this.before = undefined;
  }
}
