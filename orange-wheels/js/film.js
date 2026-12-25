// Draws the walk to one canvas. The whole walk is a single number: 0 is outside the shop, 1 is O-Town, and so on;
// 2.5 is halfway along the path from stop 2 to stop 3.
// Every stretch comes twice. The sketch is a small file of low-resolution frames that arrives first and needs no decoder,
// so the walk is a walk from the start, on any browser. The clip is the full-quality film (reel.js decodes it).
import { SHOTS, SIZE } from './media.js';
import { Reel, contents } from './reel.js';
import { Painter, GRID } from './paint.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// How far through its film a stretch should be when the walk is t of the way along it, and the other way round. The curve
// is measured from the film itself, so that every scroll of the same size covers about the same ground.
const along = ({ curve: c }, t) => { const x = clamp(t) * (c.length - 1), i = Math.min(Math.floor(x), c.length - 2); return c[i] + (c[i + 1] - c[i]) * (x - i); };
const when = ({ curve: c }, y) => { const i = clamp(c.findLastIndex(v => v <= y), 0, c.length - 2); return (i + clamp((y - c[i]) / (c[i + 1] - c[i]))) / (c.length - 1); };

const KINDS = ['sketch', 'clip'];

export class Film {
  constructor({ canvas, photo }, stills, { redraw, progress, begin }) {
    this.painter = new Painter(canvas, redraw);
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
    this.shown = this.pasted = this.hung = undefined;
    this.painted = false;
    this.travels = new Map();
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
    const { signal } = file.stop = new AbortController(), again = file.tries > 0;
    file.state = 'loading';
    try {
      const res = await fetch(file.src, { signal, cache: again ? 'reload' : 'default', headers: file.got ? { range: `bytes=${file.got}-` } : {} });
      if (!res.ok) throw new Error(`${file.src}: ${res.status}`);
      if (signal.aborted) return;
      if (res.status !== 206 || !res.headers.get('content-range')?.startsWith(`bytes ${file.got}-`)) { // From the start.
        file.got = 0;
        file.size = Number(res.headers.get('content-length')) || 0;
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
      // The browser may have kept this file from before the film was changed. The next try gets past that.
      if (kind === 'sketch' && file.got !== shot.sketch && !again) throw new Error(`${file.src}: ${file.got} bytes instead of ${shot.sketch}`);
      if (kind === 'sketch') { Object.assign(file, unpack(file.bytes.subarray(0, file.got))); file.bytes = null; }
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
    return best === undefined ? null : { a: made.get(best), n: shot.start + best / (list.length - 1) * (shot.frames - 1), t: 0 };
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

  stretch(at) {
    const i = clamp(Math.floor(at), 0, this.shots.length - 1), shot = this.shots[i], y = along(shot, at - i);
    return { i, shot, y, x: shot.start + y * (shot.frames - 1) };
  }
  // The nearest place where a single frame of the film is exact, so that a camera at rest shows a clean picture.
  settle(at) {
    const { i, shot, y } = this.stretch(at);
    return i + when(shot, Math.round(y * (shot.frames - 1)) / (shot.frames - 1));
  }

  // ---- drawing
  // rest: the stop the camera is standing still at, or -1. still: it is not moving, wherever it is.
  draw(at, rest, still) {
    const { i, shot, y, x } = this.stretch(at), now = performance.now(), dt = clamp((now - (this.time ?? now)) / 1000, 0.004, 0.1);
    if (this.at === undefined || Math.floor(this.at) !== i) { this.at = at; this.shots.forEach((s, k) => { if (Math.abs(k - i) > 1) this.fold(s); }); this.load(); }
    this.at = at; this.time = now;
    const moved = x - (this.x ?? x);
    this.x = x;
    if (Math.abs(moved) > 0.001) this.way = Math.sign(moved);
    // Standing still, or put somewhere else at once, there is no pace to decode ahead for.
    if (still || Math.abs(moved) > 150) this.pace = 0;
    else this.pace += (Math.abs(moved) / dt - this.pace) * 0.35;

    this.reel.aim(x, this.way, this.pace);
    const off = p => Math.abs((p.b && !p.a ? p.n + 1 : p.n) + (p.a && p.b ? p.t : 0) - x), found = this.reel.look(x), clip = found && off(found) <= 6 ? found : null;
    // The clip. If it has nothing for this place, what is on screen will do for a moment, and then the sketch.
    const last = this.shown && Math.abs(this.shown.x - x), pick = clip ?? (this.shown?.sharp && last < 10 && this.reel.can(x) ? null : this.rough(shot, y));
    if (pick) this.paint(pick, x, pick === clip, last);
    const lost = !this.painted || (!pick && last > 60);
    // The photograph comes once the camera has stood still for a moment, and goes before it moves.
    if (rest < 0) this.since = undefined; else this.since ??= now;
    const settled = rest >= 0 && now - this.since > 250;
    if (rest >= 0 && !settled) { clearTimeout(this.soon); this.soon = setTimeout(this.redraw, 260); }
    this.hang(lost ? Math.round(at) : settled ? rest : -1);
  }

  // The camera is at x. The picture is made from the film frames on either side of it (paint.js).
  paint({ a, b, n, t }, x, sharp, last) {
    const { painter } = this, travel = sharp && painter.moves ? this.travel(n) : null;
    // Slowly, both frames count, each the more the nearer it is. In a hurry the nearer one will do.
    let w = !a ? 1 : !b ? 0 : t;
    if (a && b) { w = Math.round(t) + (t - Math.round(t)) * (1 - smooth(120, 200, this.pace)); w = w < 0.02 ? 0 : w > 0.98 ? 1 : w; }
    if (travel) x = n + t; else { x = n + w; t = w; }
    // A frame further off than the one on screen would make the walk jump back. So would one that has been passed already.
    if (this.shown && (this.shown.sharp || !sharp) && Math.abs(x - this.x) > last + 0.5) return;
    if (this.shown && this.pace && last < 4 && (x - this.shown.x) * this.way < -0.5) return;
    this.shown = { x, sharp };
    const now = this.pasted;
    if (now && now.a === a && now.b === b && Math.abs(now.w - w) < 0.01 && Math.abs(now.t - t) < 0.004) return;
    if (painter.show(a, b, t, w, travel, GRID[this.set], SIZE[this.set])) { this.pasted = { a, b, t, w }; this.painted = true; }
  }

  // Where every part of the picture goes from frame n to the next, in fractions of its size. Between two stretches: nowhere.
  travel(n) {
    let made = this.travels.get(n);
    if (made === undefined) {
      const shot = this.shots.findLast(s => s.start <= n), { moves } = shot.files.sketch, [cols, rows] = GRID[this.set], [width, height] = SIZE[this.set], many = cols * rows * 2, from = (n - shot.start) * many;
      if (!moves) return null;
      made = new Float32Array(many);
      if (n - shot.start < shot.frames - 1) for (let i = 0; i < many; i++) { const v = moves[from + i] / 127; made[i] = v * Math.abs(v) * (i % 2 ? 0.1 * width / height : 0.1); }
      if (this.travels.size > 40) this.travels.clear();
      this.travels.set(n, made);
    }
    return made;
  }

  // The photograph of the stop the camera rests at is unpacked and fades in while nothing moves.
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
