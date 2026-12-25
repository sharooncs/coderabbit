// Draws the walk to one canvas. The whole walk is a single number: 0 is outside the shop, 1 is O-Town, and so on;
// 2.5 is halfway along the path from stop 2 to stop 3.
// Every stretch comes twice. The sketch is a small file of low-resolution frames that arrives first and needs no decoder,
// so the walk is a walk from the start, on any browser. The clip is the full-quality film (reel.js decodes it).
import { SHOTS, SIZE } from './media.js';
import { Reel, contents } from './reel.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// How far through its film a stretch should be when the walk is t of the way along it, and the other way round. The curve
// is measured from the film itself, so that every scroll of the same size covers about the same ground.
const along = ({ curve: c }, t) => { const x = clamp(t) * (c.length - 1), i = Math.min(Math.floor(x), c.length - 2); return c[i] + (c[i + 1] - c[i]) * (x - i); };
const when = ({ curve: c }, y) => { const i = clamp(c.findLastIndex(v => v <= y), 0, c.length - 2); return (i + clamp((y - c[i]) / (c[i + 1] - c[i]))) / (c.length - 1); };

const KINDS = ['sketch', 'clip'];

export class Film {
  constructor({ canvas, photo }, stills, { redraw, progress, begin }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.over = document.createElement('canvas').getContext('2d', { alpha: false }); // Holds the frame that is melting in.
    this.photo = photo; // The full-size photograph of a stop, laid over the film while the camera rests there.
    this.stills = stills;
    this.redraw = redraw;
    this.progress = progress;
    this.begin = begin; // Called once the first sketch is in and the walk can start.
    this.set = null;
    this.paused = false;
    this.way = 1; this.pace = 0;
    this.light = Boolean(navigator.connection?.saveData); // Data saver on: the sketch only.
    for (const img of stills) img.addEventListener('load', redraw);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reel?.close(); else redraw(); });
  }

  // 'wide' or 'tall'. Changing it (a phone turned on its side) drops the old files and loads the other set.
  use(set) {
    if (set === this.set) return;
    this.stopLoading?.abort();
    this.reel?.close();
    this.shots?.forEach(s => this.fold(s));
    this.set = set;
    this.stopLoading = new AbortController();
    let start = 0;
    this.shots = SHOTS[set].map((info, i) => {
      const shot = { ...info, start, files: Object.fromEntries(KINDS.map(k => [k, { src: `media/${set}/${i}.${k === 'clip' ? 'mp4' : 'bin'}`, got: 0, state: 'idle' }])) };
      start += info.frames;
      return shot;
    });
    this.reel = new Reel(this.shots, this.redraw);
    for (const c of [this.canvas, this.over.canvas]) [c.width, c.height] = SIZE[set]; // The film's own size. The browser fits it to the screen.
    this.under = null;
    this.shown = this.pasted = this.hung = undefined;
    this.painted = false;
    this.active = 0;
    this.load();
  }

  // ---- loading: the sketch underfoot alone, then two files at a time, nearest first and sketches before clips.
  load() {
    if (this.paused) return;
    const rough = this.hurried && this.shots.some(s => ['idle', 'loading'].includes(s.files.sketch.state));
    while (this.active < (this.begun ? 2 : 1)) {
      const at = Math.floor(this.at ?? 0);
      const next = this.shots.flatMap((s, i) => KINDS.map(kind => ({ file: s.files[kind], kind, rank: this.rank(i, at) + (kind === 'clip' ? 1.6 : 0) })))
        .filter(({ file, kind }) => file.state === 'idle' && !((this.light || rough || this.reel.off) && kind === 'clip')).sort((a, b) => a.rank - b.rank)[0];
      if (!next) return;
      this.fetchFile(next.file, next.kind);
    }
  }
  // Once the reader is past the walk, no more of it is fetched unless they come back.
  pause(on) { if (on !== this.paused) { this.paused = on; this.load(); } }
  // While the walk is waiting, or has far to go, the clips wait too and every sketch comes first.
  hurry(on) { if (on !== this.hurried) { this.hurried = on; this.load(); } }
  retry() { for (const s of this.shots) for (const k of KINDS) if (s.files[k].state === 'failed') Object.assign(s.files[k], { state: 'idle', tries: 0 }); this.load(); }
  rank(i, at) { return i >= at ? i - at : (at - i) * 2 + 0.5; }

  async fetchFile(file, kind) {
    const { signal } = this.stopLoading;
    file.state = 'loading';
    this.active++;
    try {
      const res = await fetch(file.src, { signal });
      if (!res.ok) throw new Error(`${file.src}: ${res.status}`);
      file.size = Number(res.headers.get('content-length')) || 0;
      file.bytes = new Uint8Array(file.size || 4e6);
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (file.got + value.length > file.bytes.length) { const more = new Uint8Array((file.got + value.length) * 1.5); more.set(file.bytes); file.bytes = more; }
        file.bytes.set(value, file.got);
        file.got += value.length;
        if (kind === 'clip') file.map ??= contents(file.bytes, file.got); // From here on, what has arrived can be shown.
        this.progress();
      }
      if (signal.aborted) return;
      if (kind === 'sketch') { file.frames = unpack(file.bytes.subarray(0, file.got)); file.bytes = null; }
      else if (!file.map) throw new Error(`${file.src}: not a clip`);
      file.state = 'ready';
    } catch (err) {
      if (signal.aborted) return;
      file.tries = (file.tries ?? 0) + 1;
      file.got = 0;
      file.map = file.bytes = null;
      file.state = 'failed';
      if (file.tries < 3) setTimeout(() => { if (!signal.aborted && file.state === 'failed') { file.state = 'idle'; this.load(); } }, 2500 * file.tries);
      else console.warn(err);
    }
    this.active--;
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
    for (let k = 0; k <= 4; k++) {
      const j = n + k * this.way;
      if (!list[j] || made.has(j)) continue;
      made.set(j, null);
      createImageBitmap(list[j]).then(b => { if (shot.bitmaps === made && made.has(j)) { made.set(j, b); this.redraw(); } else b.close(); }, () => {});
    }
    let best;
    for (const [j, b] of made) {
      if (Math.abs(j - n) > 8) { b?.close(); made.delete(j); }
      else if (b && (best === undefined || Math.abs(j - x) < Math.abs(best - x))) best = j;
    }
    return best === undefined ? null : { a: made.get(best), mix: 0, x: shot.start + best / (list.length - 1) * (shot.frames - 1) };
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
  // rest: the stop the camera is standing still at, or -1.
  draw(at, rest) {
    const { i, shot, y, x } = this.stretch(at), now = performance.now(), dt = clamp((now - (this.time ?? now)) / 1000, 0.004, 0.1);
    if (this.at === undefined || Math.floor(this.at) !== i) { this.at = at; this.shots.forEach((s, k) => { if (Math.abs(k - i) > 1) this.fold(s); }); this.load(); }
    this.at = at; this.time = now;
    const moved = x - (this.x ?? x);
    this.x = x;
    if (Math.abs(moved) > 0.001) this.way = Math.sign(moved);
    // Standing still, or put somewhere else at once, there is no pace to decode ahead for.
    if (Math.abs(moved) < 0.001 || Math.abs(moved) > 150) this.pace = 0;
    else this.pace += (Math.abs(moved) / dt - this.pace) * 0.35;

    this.reel.aim(x, this.way, this.pace);
    const off = p => Math.abs(p.x - x), clip = this.reel.look(x);
    // The clip. If it has nothing for this place, what is on screen will do for a moment, and then the sketch.
    const pick = clip ?? (this.shown?.sharp && off(this.shown) < 10 && this.reel.can(x) ? null : this.rough(shot, y));
    // A frame further off than the one on screen would make the walk jump back.
    if (pick && (!this.shown || off(pick) <= off(this.shown) + 0.5 || (clip && !this.shown.sharp && off(pick) < 6))) this.paint(pick, pick === clip);
    const lost = !this.painted || (!pick && off(this.shown) > 60);
    this.hang(lost ? Math.round(at) : rest >= 0 ? rest : Math.abs(at - Math.round(at)) < 0.4 ? Math.round(at) : -1, lost || rest >= 0);
  }

  // Walking slowly, one frame melts into the next, so that the picture glides instead of ticking over.
  paint({ a, b, mix, x }, sharp) {
    const { ctx, canvas: { width, height } } = this, near = Math.round(mix), first = x - mix;
    mix = b ? near + (mix - near) * (1 - smooth(120, 200, this.pace)) : 0;
    this.shown = { x: b ? first + mix : x, sharp };
    if (mix > 0.98) { a = b; mix = 0; }
    if (mix < 0.02) mix = 0;
    const now = this.pasted;
    if (now && now.a === a && now.b === (mix ? b : null) && Math.abs(now.mix - mix) < 0.015) return;
    this.pasted = { a, b: mix ? b : null, mix };
    ctx.drawImage(a, 0, 0, width, height);
    if (mix) {
      // By way of a second canvas: WebKit takes no notice of what is underneath when a video frame is drawn half transparent.
      if (this.under !== b) { this.over.drawImage(b, 0, 0, width, height); this.under = b; }
      ctx.globalAlpha = mix; ctx.drawImage(this.over.canvas, 0, 0); ctx.globalAlpha = 1;
    }
    if (!this.painted) { this.painted = true; this.canvas.classList.add('painted'); }
  }

  // Get the photograph of a stop ready, unpacked, before the camera arrives. Then it can fade in without a hitch.
  hang(stop, on) {
    const { photo } = this, src = stop >= 0 ? this.stills[stop].currentSrc : '';
    if (src && src !== this.hung) {
      this.hung = src; this.fresh = false;
      photo.classList.remove('up');
      photo.src = src;
      photo.decode().then(() => { if (this.hung === src) { this.fresh = true; this.redraw(); } }, () => { if (this.hung === src) this.hung = undefined; });
    }
    photo.classList.toggle('up', on && this.fresh && src === this.hung);
  }
}

// A sketch file: how many frames, the length of each (32-bit, little-endian), then the frames themselves, as WebP.
function unpack(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), count = v.getUint32(0, true);
  let at = 4 + count * 4;
  return Array.from({ length: count }, (_, i) => { const n = v.getUint32(4 + i * 4, true); at += n; return new Blob([bytes.subarray(at - n, at)], { type: 'image/webp' }); });
}
