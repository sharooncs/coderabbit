// Draws the walk to one canvas. The whole walk is a single number: 0 is outside the shop, 1 is O-Town, and so on;
// 2.5 is halfway along the path from stop 2 to stop 3.
// Every stretch comes as film twice (reel.js decodes it). The light version is small. It arrives first, and is shown while
// it is still arriving, so that the walk is never kept waiting. The clip is the same in full quality. Browsers without a
// decoder get the sketch instead: a few of the frames, as small pictures.
import { SHOTS, SIZE, MOVES, EVERY } from './media.js';
import { Files } from './files.js';
import { Moves, GRID } from './moves.js';
import { Reel, REACH, thinned } from './reel.js';
import { Painter } from './paint.js';
import { cut } from './cut.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// How far through its film a stretch should be when the walk is t of the way along it, and the other way round. The curve
// is measured from the film itself, so that every scroll of the same size covers about the same ground.
const along = ({ curve: c }, t) => { const x = clamp(t) * (c.length - 1), i = Math.min(Math.floor(x), c.length - 2); return c[i] + (c[i + 1] - c[i]) * (x - i); };
const when = ({ curve: c }, y) => { const i = clamp(c.findLastIndex(v => v <= y), 0, c.length - 2); return (i + clamp((y - c[i]) / (c[i + 1] - c[i]))) / (c.length - 1); };

const KINDS = { lite: 'lite.mp4', clip: 'mp4', sketch: 'bin' };
const NEAR = 6;   // How many frames from the camera a frame may be and still be shown, where it cannot be moved.
const FADE = 5;   // How many frames from its stop a photograph begins to show.
const SLICE = 320; // Rows of a photograph to hand to the graphics chip at a time.

const ROOT = import.meta.url.replace(/js\/[^/]*$/, ''); // The Arabic page stands in a folder of its own, and shows the same film.
export class Film {
  constructor({ canvas, photo }, stills, { redraw, progress, begin }) {
    this.painter = new Painter(canvas, () => { this.pasted = undefined; redraw(); });
    this.photo = photo; // The full-size photograph of a stop, laid over the film while the camera rests there.
    this.stills = stills;
    this.redraw = redraw;
    this.progress = progress;
    this.begin = begin; // Called with the number of a stop, once there is time to load its photograph.
    this.set = this.goal = null;
    this.paused = false;
    this.way = 1; this.pace = 0;
    this.unpacking = 0; // Sketch frames being unpacked.
    this.saving = Boolean(navigator.connection?.saveData); // Data saver on: the light version only.
    for (const img of stills) img.addEventListener('load', redraw);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.close(); else { this.lite?.again(); this.clip?.again(); this.load(); redraw(); } });
  }

  close() { this.lite?.close(); this.clip?.close(); }

  // 'wide' or 'tall'. Changing it (a phone turned on its side) drops the old files and loads the other set.
  use(set) {
    if (set === this.set) return;
    this.close();
    this.files?.close();
    this.shots?.forEach(s => this.fold(s));
    this.set = set;
    let start = 0;
    this.shots = SHOTS[set].map(info => { const shot = { ...info, start }; start += info.frames; return shot; });
    const list = [{ src: `${ROOT}media/${set}/moves.bin`, size: MOVES[set], kind: 'moves', i: 0, done: bytes => { this.moves = new Moves(bytes, this.shots, GRID[set], SIZE[set]); } }];
    this.shots.forEach((shot, i) => {
      for (const kind in KINDS) list.push({ src: `${ROOT}media/${set}/${i}.${KINDS[kind]}`, size: shot[kind], kind, i, ...(kind === 'sketch' ? { done: bytes => { shot.pictures = unpack(bytes); } } : { frames: thinned(shot.frames, EVERY[kind]) }) });
    });
    this.moves = null;
    this.files = new Files(list, f => this.rank(f), f => this.changed(f));
    for (const f of this.files.list) if (f.kind in KINDS) (this.shots[f.i].files ??= {})[f.kind] = f;
    this.lite = new Reel(this.shots, 'lite', EVERY.lite, this.redraw);
    this.clip = new Reel(this.shots, 'clip', EVERY.clip, this.redraw);
    this.shown = this.pasted = this.hung = this.kept = undefined;
    this.painted = false;
    this.held = new Map(); this.half = null; this.misses = 0; this.painter.forget();
    this.load();
  }

  // ---- loading: the light version of the stretch underfoot and the movement, then the rest of the light version, nearest
  // first, and then the clips.
  rank({ kind, i }) {
    const blind = this.lite.off, at = Math.floor(this.at ?? 0), { goal } = this;
    if (this.paused || (blind ? kind === 'lite' || kind === 'clip' : kind === 'sketch') || (kind === 'clip' && (this.saving || this.clip.off))) return null;
    if (kind === 'moves') return this.painter.moves ? 0.2 : null;
    const far = i >= at ? i - at : (at - i) * 2 + 0.5;
    if (kind === 'clip') return far + 20;
    // On the way somewhere, what lies between here and there cannot wait.
    return goal !== null && i >= Math.min(at, goal) && i <= Math.max(at, goal - 1) ? far - 20 : far;
  }
  load() { this.blind = this.lite?.off; this.files?.load(); }
  changed(file) {
    this.progress();
    if (file.state === 'loading') return;
    if (file.kind !== 'moves') { this.begin(file.i); this.begin(file.i + 1); }
    this.redraw();
  }
  // Once the reader is past the walk, no more of it is fetched unless they come back.
  pause(on) { if (on !== this.paused) { this.paused = on; this.load(); } }
  // The walk is on its way to this room and cannot dawdle: it has far to go, or is waiting already. null: no hurry.
  hurry(goal) { if (goal !== this.goal) { this.goal = goal; this.load(); } }
  retry() { this.files.retry(); }

  // The sketch frame nearest to y (0 to 1 through the film). It and those just ahead get decoded meanwhile.
  rough(shot, y) {
    const list = shot.pictures;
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

  // How much has arrived of the stretch the walk is waiting for.
  percent(at) {
    const { shot } = this.stretch(at), { got, size } = shot.files[this.lite.off ? 'sketch' : 'lite'];
    return `${Math.min(99, Math.round(100 * got / size))}%`;
  }

  // Whether the walk can be shown moving from here, for so many more frames of this stretch. The walk waits for that, for a
  // moment, rather than skip ahead.
  canWalk(at, frames = 0) {
    const { shot, x } = this.stretch(at), { files } = shot, to = clamp(x + frames, shot.start, shot.start + shot.frames - 1), kind = this.lite.off ? 'sketch' : 'lite';
    return Boolean(shot.pictures) || [this.lite, this.clip].some(r => r.can(x) && r.can(to)) || (files[kind].state === 'failed' && files.clip.state !== 'loading');
  }

  // Where the camera is: in which stretch, how far through its film, and at which frame of the whole film.
  stretch(at) {
    const i = clamp(Math.floor(at), 0, this.shots.length - 1), shot = this.shots[i], last = shot.frames - 1, far = along(shot, at - i) * last, path = this.moves?.parts[i].path;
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
    return i + when(shot, (this.moves?.parts[i].path[k] ?? k) / last);
  }
  // ---- drawing
  // The size of the window, in CSS pixels.
  fit(width, height) { if (width !== this.view?.[0] || height !== this.view[1]) { this.view = [width, height]; this.pasted = undefined; this.redraw(); } }

  // rest: the stop the camera is standing still at, or -1. still: it is not moving, wherever it is.
  draw(at, rest, still) {
    const { painter } = this, { i, shot, y, x } = this.stretch(at), now = performance.now(), gone = now - (this.time ?? now), dt = clamp(gone / 1000, 0.004, 0.1);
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

    // The chip can move a frame to exactly this place from a little way off. Without one, it has to do where it is.
    const exact = painter.moves && Boolean(this.moves), near = exact ? REACH : NEAR, moving = !still && this.pace > 1;
    const off = p => (p ? Math.min(...[p.a, p.b].map(q => (q ? Math.abs(q.at - x) : Infinity))) : Infinity);
    this.clip.aim(x, this.way, this.pace, off(this.lite.look(x)) <= near && this.lite.can(x + 30 * this.way));
    const seen = this.clip.look(x), kept = this.kept && painter.keeps(this.kept.a.picture) ? this.kept : null;
    const sharp = [seen, kept].find(p => off(p) <= near);
    // The light version steps in where the clip has not arrived or cannot keep up. Whenever the camera moves, it stands by.
    if (!sharp || this.clip.late || this.pace > 30 || !this.clip.can(x + 8 * this.way)) this.short = now;
    if (now - this.short < 500) this.lite.aim(x, this.way, this.pace); else this.lite.idle();
    if (this.lite.off !== this.blind) this.load();
    // Once it had to step in, it stays for a few pictures. Going back and forth would show.
    const light = this.lite.look(x), last = this.shown && Math.abs(this.shown.x - x);
    this.steady = sharp ? (this.steady ?? 0) + 1 : 0;
    const back = this.shown?.sharp || !moving || this.steady > 6 || off(light) > near;
    const clip = sharp && back ? sharp : null;
    // If neither will do, what is on screen stays for a moment, and then comes the nearest there is.
    const wait = !clip && this.shown?.sharp && last < (exact ? 1.5 : 10) && this.clip.can(x) && off(light) > near;
    const pick = clip ?? (wait ? null : off(light) <= near ? light : [seen, kept, light].find(p => off(p) <= NEAR) ?? this.rough(shot, y)), film = pick && (pick === clip || pick === seen || pick === kept);
    const photo = this.photograph(x, now);
    if (pick || photo?.v >= 1) this.paint(pick ?? {}, photo, x, exact, Boolean(film), last);
    const lost = !this.painted || painter.lost || (!pick && !photo && last > 60);
    if (settled) { if (photo?.v >= 1 && pick) painter.ready(pick.a ?? pick.b); this.collect(rest); }
    // As an image over the canvas it only serves until there is film. With a graphics chip it stays till the chip has it.
    const image = rest >= 0 && !painter.has(this.stills[rest]) && (painter.photos ? this.photo.classList.contains('up') : settled);
    this.hang(lost ? Math.round(at) : image ? rest : -1);
  }

  // The camera is at x. The picture is made from what was taken nearest to it, on either side (paint.js).
  paint({ a, b }, photo, x, exact, sharp, last) {
    if (!this.view) return;
    const { painter } = this, reach = p => clamp(x, p.at - REACH, p.at + REACH);
    // Slowly, both frames count, each the more the nearer it is. In a hurry the nearer one will do.
    let w = a ? 0 : 1, place = a || b ? reach(a ?? b) : x;
    if (a && b) { const t = (x - a.at) / (b.at - a.at), near = Math.round(t); w = near + (t - near) * (1 - smooth(120, 200, this.pace)); w = w < 0.02 ? 0 : w > 0.98 ? 1 : w; }
    if (!exact && (a || b)) place = a && b ? a.at + w * (b.at - a.at) : (a ?? b).at;
    if (place !== x) {
      // A frame further off than the one on screen would make the walk jump back. So would one that has been passed already.
      if (this.shown && (this.shown.sharp || !sharp) && Math.abs(place - x) > last + 0.5) return;
      if (this.shown && this.pace && last < 4 && (place - this.shown.x) * this.way < -0.5) return;
    }
    this.shown = { x: place, sharp };
    const v = photo?.v ?? 0, old = this.pasted;
    if (old && old.a === a?.picture && old.b === b?.picture && Math.abs(old.w - w) < 0.01 && Math.abs(old.x - place) < 0.004 && Math.abs(old.v - v) < 0.004) return;
    const seen = (p, to, k) => ({ picture: p.picture, moved: this.moves?.carry(p.at, exact ? to : p.at, k) ?? this.nowhere() });
    if (painter.show({ a: a && seen(a, reach(a), 0), b: b && seen(b, reach(b), 1), w, photo: photo && seen(photo, x, 2), v, grid: GRID[this.set], film: SIZE[this.set], view: this.view })) {
      this.pasted = { a: a?.picture, b: b?.picture, w, x: place, v }; this.painted = true;
      if (sharp && v < 1) this.kept = { a: w > 0.5 ? b : a };
    }
  }

  nowhere() { const [cols, rows] = GRID[this.set]; return new Float32Array(cols * rows * 2); }

  // ---- the photographs of the stops, sharper than any film
  place(stop) { return stop < this.shots.length ? this.shots[stop].start : this.clip.last; }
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
    if (!painter.photos || painter.lost || this.busy || this.finger) return;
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
        if (all) { this.misses = 0; this.held.set(next, performance.now() - 500 * getComputedStyle(this.photo).opacity); }
        if (all || half.top >= next.naturalHeight) this.half = null;
      }
      piece.close?.();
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
    if (stop >= 0) this.begin(stop);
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

// A sketch file: how many frames, the length of each (32-bit, little-endian), then the frames themselves, as WebP.
function unpack(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), count = v.getUint32(0, true);
  let at = 4 + count * 4;
  return Array.from({ length: count }, (_, i) => { const n = v.getUint32(4 + i * 4, true); at += n; return new Blob([bytes.subarray(at - n, at)], { type: 'image/webp' }); });
}
