// How the picture moves from every frame of the film to the next: for a coarse grid of places, how far that part goes.
// One small file holds it for a whole set. For each stretch: the size of every step (a byte each), and then the shape of the
// movement at every fourth step and the last, two signed bytes for each place, across and down. In between, the shape
// changes evenly. Sizes and shapes are kept as square roots, so that small ones are exact.
export const GRID = { wide: [16, 9], tall: [9, 16] }; // How finely the movement is known: so many places across and down.
const EVERY = 4;

export class Moves {
  constructor(bytes, shots, [cols, rows], [width, height]) {
    this.many = cols * rows * 2;
    this.down = width / height; // Distances are in widths of the picture. Down it, they count for more or less.
    this.shots = shots;
    this.made = new Map();
    this.sums = [];
    let at = 0;
    this.parts = shots.map(({ frames }) => {
      const steps = frames - 1, keys = Math.floor((steps - 2) / EVERY) + 2, sizes = bytes.subarray(at, at + steps);
      at += steps;
      const shapes = new Int8Array(bytes.buffer, bytes.byteOffset + at, keys * this.many);
      at += keys * this.many;
      return { steps, keys, sizes, shapes };
    });
    if (at !== bytes.length) throw new Error('the movement does not fit the film');
    this.parts.forEach(p => { p.path = this.path(p); });
  }

  // From frame n of the whole film to the next, in fractions of the picture. null: nowhere, as between two stretches.
  step(n) {
    let made = this.made.get(n);
    if (made !== undefined) return made;
    const i = this.shots.findLastIndex(s => s.start <= n), part = this.parts[i], k = n - this.shots[i]?.start;
    if (!part || k >= part.steps) return null;
    const { steps, keys, sizes, shapes } = part, { many } = this, size = (sizes[k] / 255) ** 2 / 10, a = Math.min(Math.floor(k / EVERY), keys - 2);
    const from = a * EVERY, to = a + 1 === keys - 1 ? steps - 1 : from + EVERY, f = to > from ? (k - from) / (to - from) : 0;
    const read = j => { const v = shapes[j] / 127; return v * Math.abs(v) * 8; };
    made = Float32Array.from({ length: many }, (_, j) => (read(a * many + j) * (1 - f) + read((a + 1) * many + j) * f) * size * (j % 2 ? this.down : 1));
    if (this.made.size > 80) this.made.clear();
    this.made.set(n, made);
    return made;
  }

  // How far every part of the picture has moved between two places of the film. k: which of the results to write over.
  carry(from, to, k) {
    const sum = this.sums[k] ??= new Float32Array(this.many), low = Math.min(from, to), high = Math.max(from, to), way = Math.sign(to - from);
    sum.fill(0);
    for (let n = Math.floor(low); n < high; n++) {
      const step = this.step(n), part = way * (Math.min(n + 1, high) - Math.max(n, low));
      if (step) for (let i = 0; i < sum.length; i++) sum[i] += part * step[i];
    }
    return sum;
  }

  // How far along each frame really lies. The steps from one to the next are a little uneven. Taken as even, they would show
  // as a tremble in a slow walk. Only against the steps around them: how the pace changes over a longer way is right as it is.
  path({ steps, sizes }) {
    const path = new Float64Array(steps + 1), size = Float32Array.from(sizes, v => v * v);
    for (let n = 0; n < steps; n++) {
      const near = size.subarray(Math.max(0, n - 4), n + 5), usual = near.reduce((a, b) => a + b) / near.length;
      path[n + 1] = path[n] + (usual > 16 ? Math.min(2, Math.max(0.5, size[n] / usual)) : 1);
    }
    return path.map(v => v * steps / path[steps]);
  }
}
