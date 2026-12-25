// Draws the walk to one canvas. The whole walk is a single number: 0 is outside the shop, 1 is O-Town, and so on;
// 2.5 is halfway along the path from stop 2 to stop 3.
// Every stretch comes twice. The sketch is a small file of low-resolution frames that arrives first and needs no decoder,
// so the walk is a walk from the start, on any browser. The clip is the full-quality film (reel.js decodes it).
import { SHOTS, SIZE } from './media.js';
import { Reel, contents } from './reel.js';
import { Painter, GRID } from './paint.js';
import { cut } from './cut.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// How far through its film a stretch should be when the walk is t of the way along it, and the other way round. The curve
// is measured from the film itself, so that every scroll of the same size covers about the same ground.
const along = ({ curve: c }, t) => { const x = clamp(t) * (c.length - 1), i = Math.min(Math.floor(x), c.length - 2); return c[i] + (c[i + 1] - c[i]) * (x - i); };
const when = ({ curve: c }, y) => { const i = clamp(c.findLastIndex(v => v <= y), 0, c.length - 2); return (i + clamp((y - c[i]) / (c[i + 1] - c[i]))) / (c.length - 1); };

const KINDS = ['sketch', 'clip'];
const REACH = 3;  // How many frames far a picture is moved at most. Any further, and what was hidden behind things is missed.
const NEAR = 6;   // How many frames from the camera a frame may be and still be shown, where it cannot be moved.
const FADE = 5;   // How many frames from its stop a photograph begins to show.
const SLICE = 320; // Rows of a photograph to hand to the graphics chip at a time.

export class Film {
  constructor({ canvas, photo }, stills, { redraw, progress, begin }) {
    this.painter = new Painter(canvas, () => { this.pasted = undefined; redraw(); });
    this.photo = photo; // The full-size photograph of a stop, laid over the film while the camera rests there.
    this.stills = stills;
    this.redraw = redraw;
    this.progress = progress;
    this.begin = begin; // Called once the first sketch is in and the walk can start.
    this.set = this.goal = null;
    this.paused = false;
    this.way = 1; this.pace = 0;
    this.unpacking = 0; // Sketch frames being unpacked.
    this.light = Boolean(navigator.connection?.saveData); // Data saver on: the sketch only.
    for (const img of stills) img.addEventListener('load', redraw);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reel?.close(); else { this.reel?.again(); this.load(); redraw(); } });
  }

  // 'wide' or 'tall'. Changing it (a phone turned on its side) drops the old files and loads the other set.
  use(set) {
    if (set === this.set) return;
    this.reel?.close();
    this.shots?.forEach(s => { this.fold(s); for (const k of KINDS) s.files[k].stop?.abort(); });
    this.set = set;
    let start = 0;
    this.shots = SHOTS[set].map((info, i) => {
      const shot = { ...info, start, files: Object.fromEntries(KINDS.map(k => [k, { src: `media/${set}/${i}.${k === 'clip' ? 'mp4' : 'bin'}`, got: 0, state: 'idle' }])) };
      start += info.frames;
      return shot;
    });
    this.reel = new Reel(this.shots, this.redraw);
    this.shown = this.pasted = this.hung = this.kept = undefined;
    this.painted = false;
    this.travels = new Map(); this.sums = [];
    this.held = new Map(); this.half = null; this.misses = 0; this.painter.forget();
    this.load();
  }

  // ---- loading: the sketch underfoot alone, then two files at a time, nearest first and sketches before clips.
  load() {
    if (this.paused || !this.shots) return;
    const at = Math.floor(this.at ?? 0), files = this.shots.flatMap((s, i) => KINDS.map(kind => ({ file: s.files[kind], kind, shot: s, i })));
    // On the way somewhere, the sketches from here to there come first. Whatever else is on its way is broken off, so that
    // they have the line to themselves, and picked up later from where it was.
    const due = ({ kind, i }) => kind === 'sketch' && this.goal !== null && i >= Math.min(at, this.goal) && i <= Math.max(at, this.goal - 1);
    const rough = files.some(f => due(f) && ['idle', 'loading'].includes(f.file.state));
    if (rough) for (const f of files) if (f.file.state === 'loading' && !due(f) && f.file.got !== f.file.size) { f.file.state = 'idle'; f.file.stop.abort(); }
    const rank = ({ kind, i }) => (i >= at ? i - at : (at - i) * 2 + 0.5) + (kind === 'clip' ? 1.6 : 0);
    const queue = files.filter(f => f.file.state === 'idle' && (rough ? due(f) : f.kind === 'sketch' || !(this.light || this.reel.off))).sort((a, b) => rank(a) - rank(b));
    for (let free = (this.begun && !rough ? 2 : 1) - files.filter(f => f.file.state === 'loading').length; free > 0 && queue.length; free--) this.fetchFile(queue.shift());
  }
  // Once the reader is past the walk, no more of it is fetched unless they come back.
  pause(on) { if (on !== this.paused) { this.paused = on; this.load(); } }
  // The walk is on its way to this room and cannot dawdle: it has far to go, or is waiting already. null: no hurry.
  hurry(goal) { if (goal !== this.goal) { this.goal = goal; this.load(); } }
  retry() { for (const s of this.shots) for (const k of KINDS) if (s.files[k].state === 'failed') Object.assign(s.files[k], { state: 'idle', tries: 0 }); this.load(); }

  async fetchFile({ file, kind, shot }) {
    const { signal } = file.stop = new AbortController(), again = file.tries > 0, whole = shot[kind];
    // The browser may have kept a file from before the film was changed. The next try gets past that, and then has the say.
    const fits = size => { if (size !== whole && !again) throw new Error(`${file.src}: ${size} bytes instead of ${whole}`); };
    file.state = 'loading';
    try {
      const res = await fetch(file.src, { signal, cache: again ? 'reload' : 'default', headers: file.got ? { range: `bytes=${file.got}-` } : {} });
      if (!res.ok) throw new Error(`${file.src}: ${res.status}`);
      if (signal.aborted) return;
      if (res.status !== 206 || !res.headers.get('content-range')?.startsWith(`bytes ${file.got}-`)) { // From the start.
        file.got = 0;
        file.size = Number(res.headers.get('content-length')) || 0;
        if (file.size && !res.headers.get('content-encoding')) fits(file.size);
        file.bytes = new Uint8Array(file.size || 4e6);
      }
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (signal.aborted) return;
        if (done) break;
        if (kind === 'clip' && this.reel.off) { file.state = 'idle'; file.stop.abort(); this.load(); return; } // No use for it.
        if (file.got + value.length > file.bytes.length) { const more = new Uint8Array((file.got + value.length) * 1.5); more.set(file.bytes); file.bytes = more; }
        file.bytes.set(value, file.got);
        file.got += value.length;
        if (kind === 'clip' && !file.map) {
          const map = contents(file.bytes, file.got);
          if (map && map.sizes.length !== shot.frames) throw new Error(`${file.src}: ${map.sizes.length} frames instead of ${shot.frames}`);
          file.map = map; // From here on, what has arrived can be shown.
        }
        this.progress();
      }
      fits(file.got);
      if (kind === 'sketch') { Object.assign(file, unpack(file.bytes.subarray(0, file.got))); file.bytes = null; this.path(shot); }
      else if (!file.map) throw new Error(`${file.src}: not a clip`);
      file.state = 'ready';
    } catch (err) {
      if (signal.aborted) return;
      file.tries = (file.tries ?? 0) + 1;
      file.got = 0;
      file.map = file.bytes = null;
      file.state = 'failed';
      if (file.tries < 4) setTimeout(() => { if (!signal.aborted && file.state === 'failed') { file.state = 'idle'; this.load(); } }, 2500 * (file.tries - 1));
      else console.warn(err);
    }
    if (!this.begun) { this.begun = true; this.begin(); }
    this.progress();
    this.redraw();
    this.load();
  }

  // The sketch frame nearest to y (0 to 1 through the film). It and those just ahead get decoded meanwhile.
  rough(shot, y) {
    const list = shot.files.sketch.frames;
    if (!list) return null;
    const x = y * (list.length - 1), n = Math.round(x), made = shot.bitmaps ??= new Map();
    for (let k = 0; k <= 4 && this.unpacking < 2; k++) { // Two at a time: some browsers unpack them where everything else has to wait.
      const j = n + k * this.way;
      if (!list[j] || made.has(j)) continue;
      this.unpacking++;
      made.set(j, null);
      createImageBitmap(list[j]).then(b => { if (shot.bitmaps === made && made.has(j)) { made.set(j, b); this.redraw(); } else b.close(); }, () => {}).finally(() => { this.unpacking--; });
    }
    let best;
    for (const [j, b] of made) {
      if (Math.abs(j - n) > 8) { b?.close(); made.delete(j); }
      else if (b && (best === undefined || Math.abs(j - x) < Math.abs(best - x))) best = j;
    }
    return best === undefined ? null : { a: { picture: made.get(best), at: shot.start + best / (list.length - 1) * (shot.frames - 1) } };
  }
  fold(shot) { shot.bitmaps?.forEach(b => b?.close()); shot.bitmaps = null; }

  // How much has arrived of what the walk is waiting for: the sketch or, if that cannot be had, the clip. '' if unknown.
  percent(at) {
    const { shot } = this.stretch(at), { sketch, clip } = shot.files;
    const [got, all] = sketch.tries ? [clip.got, clip.size] : [sketch.got, shot.sketch];
    return all ? `${Math.min(99, Math.round(100 * got / all))}%` : '';
  }

  // Whether the stretch being walked can be shown moving. The walk waits for it, for a moment, rather than skip ahead.
  canWalk(at) {
    const { shot, x } = this.stretch(at), { sketch, clip } = shot.files;
    return Boolean(sketch.frames) || this.reel.can(x) || (sketch.state === 'failed' && clip.state !== 'loading');
  }

  // Where the camera is: in which stretch, how far through its film, and at which frame of the whole film.
  stretch(at) {
    const i = clamp(Math.floor(at), 0, this.shots.length - 1), shot = this.shots[i], last = shot.frames - 1, far = along(shot, at - i) * last, path = this.path(shot);
    let k = far;
    if (path) {
      let n = Math.min(Math.floor(far), last - 1);
      while (n > 0 && path[n] > far) n--;
      while (n < last - 1 && path[n + 1] <= far) n++;
      k = n + clamp((far - path[n]) / (path[n + 1] - path[n]));
    }
    return { i, shot, y: k / last, x: shot.start + k };
  }
  // The nearest place where a single frame of the film is exact, so that a camera at rest shows a clean picture.
  settle(at) {
    const { i, shot, y } = this.stretch(at), last = shot.frames - 1, k = Math.round(y * last);
    return i + when(shot, (this.path(shot)?.[k] ?? k) / last);
  }
  // How far along each frame really lies. The steps from one to the next are a little uneven. Taken as even, they would show
  // as a tremble in a slow walk. Only against the steps around them: how the pace changes over a longer way is right as it is.
  path(shot) {
    const { moves } = shot.files.sketch, many = GRID[this.set][0] * GRID[this.set][1] * 2, steps = shot.frames - 1;
    if (!moves || shot.path) return shot.path;
    const all = new Float32Array(many / 2), sizes = Array.from({ length: steps }, (_, n) => {
      for (let i = 0; i < all.length; i++) { const a = moves[n * many + i * 2], b = moves[n * many + i * 2 + 1]; all[i] = Math.sqrt(a * a * a * a + b * b * b * b); } // They are stored as roots.
      return all.sort()[all.length >> 1];
    });
    const path = new Float64Array(steps + 1);
    for (let n = 0; n < steps; n++) {
      const near = sizes.slice(Math.max(0, n - 4), n + 5), usual = near.reduce((a, b) => a + b) / near.length;
      path[n + 1] = path[n] + (usual > 4 ? clamp(sizes[n] / usual, 0.5, 2) : 1);
    }
    return (shot.path = path.map(v => v * steps / path[steps]));
  }

  // ---- drawing
  // The size of the window, in CSS pixels.
  fit(width, height) { if (width !== this.view?.[0] || height !== this.view[1]) { this.view = [width, height]; this.pasted = undefined; this.redraw(); } }

  // rest: the stop the camera is standing still at, or -1. still: it is not moving, wherever it is.
  draw(at, rest, still) {
    const { painter, reel } = this, { i, shot, y, x } = this.stretch(at), now = performance.now(), gone = now - (this.time ?? now), dt = clamp(gone / 1000, 0.004, 0.1);
    if (this.at === undefined || Math.floor(this.at) !== i) { this.at = at; this.shots.forEach((s, k) => { if (Math.abs(k - i) > 1) this.fold(s); }); this.load(); }
    this.at = at; this.time = now;
    const moved = x - (this.x ?? x);
    this.x = x;
    if (Math.abs(moved) > 0.001) this.way = Math.sign(moved);
    if (this.pace && !still && gone < 200) painter.pace(gone);
    // Standing still, or put somewhere else at once, there is no pace to decode ahead for.
    if (still || Math.abs(moved) > 150) this.pace = 0;
    else this.pace += (Math.abs(moved) / dt - this.pace) * 0.35;
    if (rest < 0) this.since = undefined; else this.since ??= now;
    const settled = rest >= 0 && now - this.since > 250;
    if (rest >= 0 && !settled) { clearTimeout(this.soon); this.soon = setTimeout(this.redraw, 260); }

    reel.aim(x, this.way, this.pace);
    // In a hurry, a frame that is a little off beats a switch to the sketch.
    const exact = painter.moves && Boolean(shot.files.sketch.moves), strict = exact && this.pace < 120, near = strict ? REACH : NEAR;
    const off = p => Math.min(...[p.a, p.b].map(q => (q ? Math.abs(q.at - x) : Infinity)));
    const found = [reel.look(x), this.kept].find(p => p && off(p) <= near), clip = found && (found !== this.kept || painter.keeps(found.a.picture)) ? found : null;
    // The clip: the frames for this place, or the last one shown. If neither will do, what is on screen stays for a moment,
    // and then comes the sketch.
    const last = this.shown && Math.abs(this.shown.x - x), pick = clip ?? (this.shown?.sharp && last < (strict ? 1.5 : 10) && reel.can(x) ? null : this.rough(shot, y));
    const photo = this.photograph(x, now);
    if (pick || photo?.v >= 1) this.paint(pick ?? {}, photo, x, exact, pick === clip, last);
    const lost = !this.painted || painter.lost || (!pick && !photo && last > 60);
    if (settled) this.collect(rest);
    // As an image over the canvas it only serves until there is film. With a graphics chip it stays till the chip has it.
    const image = rest >= 0 && !painter.has(this.stills[rest]) && (painter.moves ? this.photo.classList.contains('up') : settled);
    this.hang(lost ? Math.round(at) : image ? rest : -1);
  }

  // The camera is at x. The picture is made from what was taken nearest to it, on either side (paint.js).
  paint({ a, b }, photo, x, exact, sharp, last) {
    if (!this.view) return;
    const { painter } = this, reach = p => clamp(x, p.at - REACH, p.at + REACH);
    // Slowly, both frames count, each the more the nearer it is. In a hurry the nearer one will do.
    let w = a ? 0 : 1, place = a || b ? reach(a ?? b) : x;
    if (a && b) { const t = x - a.at, near = Math.round(t); w = near + (t - near) * (1 - smooth(120, 200, this.pace)); w = w < 0.02 ? 0 : w > 0.98 ? 1 : w; }
    if (!exact && (a || b)) place = a && b ? a.at + w : (a ?? b).at;
    if (place !== x) {
      // A frame further off than the one on screen would make the walk jump back. So would one that has been passed already.
      if (this.shown && (this.shown.sharp || !sharp) && Math.abs(place - x) > last + 0.5) return;
      if (this.shown && this.pace && last < 4 && (place - this.shown.x) * this.way < -0.5) return;
    }
    this.shown = { x: place, sharp };
    const v = photo?.v ?? 0, old = this.pasted;
    if (old && old.a === a?.picture && old.b === b?.picture && Math.abs(old.w - w) < 0.01 && Math.abs(old.x - place) < 0.004 && Math.abs(old.v - v) < 0.004) return;
    const seen = (p, to, k) => ({ picture: p.picture, moved: this.carry(p.at, exact ? to : p.at, k) });
    if (painter.show({ a: a && seen(a, reach(a), 0), b: b && seen(b, reach(b), 1), w, photo: photo && seen(photo, x, 2), v, grid: GRID[this.set], film: SIZE[this.set], view: this.view })) {
      this.pasted = { a: a?.picture, b: b?.picture, w, x: place, v }; this.painted = true;
      if (sharp && v < 1) this.kept = { a: w > 0.5 ? b : a };
    }
  }

  // How far every part of the picture has moved between two places of the film, in fractions of its size.
  carry(from, to, k) {
    const [cols, rows] = GRID[this.set], sum = this.sums[k] ??= new Float32Array(cols * rows * 2), low = Math.min(from, to), high = Math.max(from, to), way = Math.sign(to - from);
    sum.fill(0);
    for (let n = Math.floor(low); n < high; n++) {
      const step = this.travel(n), part = way * (Math.min(n + 1, high) - Math.max(n, low));
      if (step) for (let i = 0; i < sum.length; i++) sum[i] += part * step[i];
    }
    return sum;
  }
  // The same from frame n to the next. Between two stretches: nowhere.
  travel(n) {
    let made = this.travels.get(n);
    if (made === undefined) {
      const shot = this.shots.findLast(s => s.start <= n), moves = shot?.files.sketch.moves, k = n - shot?.start, [cols, rows] = GRID[this.set], [width, height] = SIZE[this.set], many = cols * rows * 2;
      if (!moves || k >= shot.frames - 1) return null;
      made = Float32Array.from(moves.subarray(k * many, (k + 1) * many), (m, i) => m * Math.abs(m) / 16129 * (i % 2 ? 0.1 * width / height : 0.1));
      if (this.travels.size > 80) this.travels.clear();
      this.travels.set(n, made);
    }
    return made;
  }

  // ---- the photographs of the stops, sharper than any film
  place(stop) { return stop < this.shots.length ? this.shots[stop].start : this.reel.last; }
  // The one the camera is close to, if the chip holds it, and how much of it to show. It comes and goes with the distance
  // and moves along with the film, so that arriving and leaving is all one movement.
  photograph(x, now) {
    const { i, shot, y } = this.stretch(this.at), stop = y < 0.5 ? i : i + 1, far = Math.min(y, 1 - y) * (shot.frames - 1), picture = this.stills[stop];
    if (far > FADE || !this.painter.has(picture)) return null;
    const rise = clamp((now - this.held.get(picture)) / 500);
    if (rise < 1) this.redraw();
    const v = (1 - smooth(0, FADE, far)) * (1 - smooth(60, 160, this.pace)) * rise;
    return v > 0.004 ? { picture, at: this.place(stop), v: v > 0.996 ? 1 : v } : null;
  }
  // While the camera rests and no finger is about to move it, the chip is handed the photograph of this stop and those on
  // either side, slice by slice.
  collect(rest) {
    const { painter, set } = this;
    if (!painter.moves || painter.lost || this.busy || this.finger) return;
    const wanted = [rest, rest + this.way, rest - this.way].map(k => this.stills[k]).filter(Boolean);
    const next = wanted.find(p => !painter.has(p) && p.complete && p.naturalWidth && (p.naturalWidth > p.naturalHeight) === (set === 'wide'));
    if (!next) return;
    if (this.half?.of !== next) this.half = { of: next, top: 0 };
    const { half } = this;
    this.busy = true;
    this.slice(next.currentSrc, half.top).then(piece => {
      const { height } = piece;
      if (this.half === half && this.since !== undefined && !this.finger) { // Otherwise the camera is off again: another time.
        const all = painter.slice(next, piece, half.top, wanted);
        half.top += height;
        this.misses = 0;
        if (all) this.held.set(next, performance.now() - 500 * getComputedStyle(this.photo).opacity);
        if (all || half.top >= next.naturalHeight) this.half = null;
      }
      piece.close();
      setTimeout(() => { this.busy = false; this.redraw(); }, 16);
    }).catch(() => { // Once more in a second. After a few of those, not before the camera has moved.
      this.half = null;
      setTimeout(() => { this.busy = false; if (++this.misses < 4) this.redraw(); }, 1000);
    });
  }
  // One slice of a photograph, cut in the background (cut.js), or here if that cannot be had.
  slice(src, top) {
    if (this.cutter === undefined) {
      try { this.cutter = new Worker(new URL('./cut.js', import.meta.url), { type: 'module' }); } catch { this.cutter = null; }
    }
    const { cutter } = this;
    if (!cutter) return cut(src, top, SLICE);
    return new Promise((done, fail) => {
      // Some browsers do not let it in, or let it in but not at the photographs. Then the page does the work itself.
      const instead = () => { cutter.terminate(); this.cutter = null; cut(src, top, SLICE).then(done, fail); };
      cutter.onmessage = ({ data }) => (data ? done(data) : instead());
      cutter.onerror = e => { e.preventDefault(); instead(); };
      cutter.postMessage({ src, top, rows: SLICE });
    });
  }
  // The same as an image laid over the canvas: before there is any film, and where there is no graphics chip.
  hang(stop) {
    const { photo } = this, src = stop >= 0 ? this.stills[stop].currentSrc : '';
    if (src && src !== this.hung) {
      this.hung = src; this.fresh = false;
      photo.classList.remove('up');
      photo.src = src;
      photo.decode().then(() => { if (this.hung === src) { this.fresh = true; this.redraw(); } }, () => { if (this.hung === src) this.hung = undefined; });
    }
    photo.classList.toggle('up', Boolean(src) && this.fresh && src === this.hung);
  }
}

// A sketch file: how many frames, the length of each (32-bit, little-endian), then the frames themselves, as WebP. After
// that, for every frame of the clip but the last, how the picture moves to the next one (see travel).
function unpack(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), count = v.getUint32(0, true);
  let at = 4 + count * 4;
  const frames = Array.from({ length: count }, (_, i) => { const n = v.getUint32(4 + i * 4, true); at += n; return new Blob([bytes.subarray(at - n, at)], { type: 'image/webp' }); });
  return { frames, moves: at < bytes.length ? new Int8Array(bytes.slice(at).buffer) : null };
}
