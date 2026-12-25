// Draws the walk to one canvas. The whole walk is a single number: 0 is outside the shop, 1 is O-Town, and so on;
// 2.5 is halfway along the path from stop 2 to stop 3.
// Every stretch comes twice. The sketch is a small file of low-resolution frames that arrives first and needs no video
// player at all, so the walk is a walk from the start, on any browser. The clip is the full-quality film.
import { SHOTS, FPS, SHOP, GROUND } from './media.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// How far through its film a stretch should be when the walk is t of the way along it. The curve is measured from the
// film itself, so that every scroll of the same size covers about the same ground.
const along = (shot, t) => { const c = shot.curve, x = clamp(t) * (c.length - 1), i = Math.min(Math.floor(x), c.length - 2); return c[i] + (c[i + 1] - c[i]) * (x - i); };

const APPLE_TOUCH = navigator.maxTouchPoints > 1 && /iP(hone|ad|od)|Mac/.test(navigator.userAgent);
const KINDS = ['sketch', 'clip'];

export class Film {
  constructor(canvas, stills, { redraw, progress, begin }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.stills = stills;
    this.redraw = redraw;
    this.progress = progress;
    this.begin = begin; // Called once the first sketch is in and the walk can start.
    this.look = { x: 0, y: 0 };
    this.set = null;
    this.paused = false;
    this.light = Boolean(navigator.connection?.saveData); // Data saver on: the sketch only.
    for (const img of stills) img.addEventListener('load', redraw);
  }

  // 'wide' or 'tall'. Changing it (a phone turned on its side) drops the old files and loads the other set.
  use(set) {
    if (set === this.set) return;
    this.stopLoading?.abort();
    this.shots?.forEach((_, i) => { this.close(i, true); this.forget(this.shots[i]); });
    this.set = set;
    this.stopLoading = new AbortController();
    this.shots = SHOTS[set].map((info, i) => ({ ...info, files: Object.fromEntries(KINDS.map(k => [k, { src: `media/${set}/${i}.${k === 'clip' ? 'mp4' : 'bin'}`, got: 0, state: 'idle' }])) }));
    this.active = 0;
    this.load();
  }

  resize() {
    const box = this.canvas.getBoundingClientRect();
    this.w = box.width; this.h = box.height;
    const dpr = Math.min(devicePixelRatio || 1, 2, 2720 / box.width);
    const w = Math.round(this.w * dpr), h = Math.round(this.h * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.ctx.imageSmoothingQuality = 'high';
    this.redraw();
  }

  // ---- loading: the sketch underfoot alone, then two files at a time, nearest first and sketches before clips.
  load() {
    if (this.paused) return;
    const rough = this.hurried && this.shots.some(s => ['idle', 'loading'].includes(s.files.sketch.state));
    while (this.active < (this.begun ? 2 : 1)) {
      const at = Math.floor(this.at ?? 0);
      const next = this.shots.flatMap((s, i) => KINDS.map(kind => ({ file: s.files[kind], kind, rank: this.rank(i, at) + (kind === 'clip' ? 1.6 : 0) })))
        .filter(({ file, kind }) => file.state === 'idle' && !((this.light || rough) && kind === 'clip')).sort((a, b) => a.rank - b.rank)[0];
      if (!next) return;
      this.fetchFile(next.file, next.kind);
    }
  }
  // Once the reader is past the walk, no more of it is fetched unless they come back.
  pause(on) { if (on !== this.paused) { this.paused = on; this.load(); } }
  // While the walk is waiting, or has far to go, the clips wait too and every sketch comes first.
  hurry(on) { if (on !== this.hurried) { this.hurried = on; this.load(); } }
  each(f) { for (const s of this.shots) for (const k of KINDS) f(s.files[k]); }
  retry() { this.each(f => { if (f.state === 'failed') { f.state = 'idle'; f.tries = 0; } }); this.load(); }
  rank(i, at) { return i >= at ? i - at : (at - i) * 2 + 0.5; }

  async fetchFile(file, kind) {
    const { signal } = this.stopLoading;
    file.state = 'loading';
    this.active++;
    try {
      const res = await fetch(file.src, { signal });
      if (!res.ok) throw new Error(`${file.src}: ${res.status}`);
      file.size = Number(res.headers.get('content-length')) || 0;
      const parts = [], reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        file.got += value.length;
        this.progress();
      }
      if (signal.aborted) return;
      if (kind === 'clip') file.url = URL.createObjectURL(new Blob(parts, { type: 'video/mp4' }));
      else file.frames = await unpack(new Blob(parts));
      file.state = 'ready';
    } catch (err) {
      if (signal.aborted) return;
      file.tries = (file.tries ?? 0) + 1;
      file.got = 0;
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
  forget(shot) { if (shot.files.clip.url) URL.revokeObjectURL(shot.files.clip.url); }

  // ---- video players and decoded frames exist only for the stretches around you, to stay light on phones.
  open(i) {
    const shot = this.shots[i], clip = shot.files.clip;
    if (clip.state !== 'ready' || shot.video || performance.now() < (shot.rest ?? 0)) return;
    const v = document.createElement('video');
    v.muted = v.playsInline = true;
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    v.preload = 'auto'; v.disableRemotePlayback = true;
    shot.video = v; shot.busy = false; shot.seen = false; shot.frame = null;
    v.addEventListener('seeked', () => {
      if (shot.video !== v) return;
      shot.busy = false; shot.seen = v.readyState >= 2;
      this.redraw();
    });
    v.addEventListener('loadeddata', () => { this.nudge(shot); this.redraw(); });
    v.addEventListener('error', () => { // A pause, another try, and after a few of those the sketch carries on alone.
      if (shot.video !== v) return;
      const wait = 700 * (shot.breaks = (shot.breaks ?? 0) + 1);
      if (shot.breaks > 4) clip.state = 'broken';
      shot.rest = performance.now() + wait;
      setTimeout(() => this.redraw(), wait + 20);
      this.close(i); this.redraw();
    });
    v.src = clip.url;
    v.load();
    this.nudge(shot);
  }
  // iPhones only decode a video once it has been asked to play.
  nudge(shot) {
    const v = shot.video;
    if (!v || shot.nudged || !APPLE_TOUCH) return;
    v.play().then(() => { shot.nudged = true; v.pause(); shot.frame = null; this.redraw(); }).catch(() => {});
  }
  wake() { this.shots?.forEach(s => this.nudge(s)); }

  close(i, all) {
    const shot = this.shots[i];
    if (shot.video) { const v = shot.video; shot.video = null; shot.seen = false; shot.nudged = false; v.pause(); v.removeAttribute('src'); v.load(); }
    if (all || !shot.near) { shot.bitmaps?.forEach(b => b?.close?.()); shot.bitmaps = null; }
  }

  // Bring the clip to a moment. Walking forward it simply plays, at the speed of the walk; anything else is a seek.
  follow(shot, t, speed) {
    const v = shot.video, long = (shot.frames - 1) / FPS, want = along(shot, t) * long;
    if (v.readyState < 1) return;
    const gap = want - v.currentTime, pace = (along(shot, t + 0.02) - along(shot, t - 0.02)) / 0.04 * speed * long, rate = pace + gap * 4;
    if (speed > 0.02 && t < 1 && gap > -0.12 && gap < 0.6 && v.readyState >= 2 && !shot.busy && !shot.noPlay) {
      v.playbackRate = clamp(rate, 0.1, 4);
      if (v.paused) v.play().catch(e => { if (e.name === 'NotAllowedError') shot.noPlay = true; });
      shot.seen = true; shot.frame = null;
      return;
    }
    if (!v.paused) v.pause();
    if (Math.abs(pace) > 5 && shot.files.sketch.frames) return; // Too fast for a video player. The sketch shows this part.
    const frame = Math.round(want * FPS);
    if (shot.busy || shot.frame === frame) return;
    shot.frame = frame;
    if (v.readyState >= 2 && Math.floor(v.currentTime * FPS + 0.01) === frame) { shot.seen = true; return; } // Already there. Some players fail on being sent where they are.
    shot.busy = true;
    v.currentTime = Math.min((frame + 0.5) / FPS, v.duration - 0.001);
  }

  // The nearest sketch frame that is decoded, and its time in the film. The right one and those just ahead get decoded meanwhile.
  sketch(shot, t, ahead) {
    const list = shot.files.sketch.frames;
    if (!list) return null;
    const n = Math.round(along(shot, t) * (list.length - 1)), made = shot.bitmaps ??= [];
    for (let k = 0; k <= 4; k++) {
      const j = n + k * ahead;
      if (j < 0 || j >= list.length || made[j] !== undefined) continue;
      made[j] = null;
      createImageBitmap(list[j]).then(b => { if (shot.bitmaps === made) { made[j] = b; this.redraw(); } else b.close(); }, () => {});
    }
    for (let j = 0; j < made.length; j++) if (made[j] && Math.abs(j - n) > 12) { made[j].close(); made[j] = undefined; }
    for (let d = 0; d <= 12; d++) for (const j of [n - d * ahead, n + d * ahead]) if (made[j]) return { frame: made[j], time: j / (list.length - 1) * (shot.frames - 1) / FPS };
    return null;
  }

  // How much has arrived of what the walk is waiting for: the sketch or, if that cannot be had, the clip. '' if unknown.
  percent(at) {
    const shot = this.shots[Math.min(Math.floor(at), this.shots.length - 1)], { sketch, clip } = shot.files;
    const [got, size] = sketch.tries ? [clip.got, clip.size] : [sketch.got, shot.sketch];
    return size ? `${Math.min(99, Math.round(100 * got / size))}%` : '';
  }

  // Whether the stretch being walked can be shown moving. The walk waits for it, for a moment, rather than skip ahead.
  canWalk(at) {
    const shot = this.shots[Math.min(Math.floor(at), this.shots.length - 1)], { sketch, clip } = shot.files;
    return Boolean(sketch.frames || shot.video) || (sketch.state === 'failed' && clip.state !== 'loading');
  }

  // ---- drawing
  // Where the picture lies, in CSS pixels. It covers the screen until the very end. There, seen from above, the shop
  // stands on a plain surface, and settle moves the picture to where the shop has room next to the words.
  place(pw, ph) {
    const k = Math.max(this.w / pw, this.h / ph) * 1.02, w = pw * k, h = ph * k;
    const p = { w, h, x: (this.w - w) / 2 - this.look.x * this.w * 0.008, y: (this.h - h) / 2 - this.look.y * this.h * 0.008 };
    const { q = 0, room } = this.settle ?? {}, [l, t, r, b] = SHOP[this.set];
    if (!q) return p;
    const rw = Math.min(room.w / (r - l), room.h / (b - t) * pw / ph), rh = rw * ph / pw;
    const rest = { w: rw, h: rh, x: room.x + room.w / 2 - rw * (l + r) / 2, y: room.y + room.h / 2 - rh * (t + b) / 2 };
    for (const key in p) p[key] += (rest[key] - p[key]) * q;
    return p;
  }
  // The same for one point of the picture, given as 0 to 1 each way, and for the shop in the last one.
  spot([x, y]) { const p = this.place(...(this.set === 'tall' ? [9, 16] : [16, 9])); return { x: p.x + p.w * x, y: p.y + p.h * y }; }
  shop() { const [l, t, r, b] = SHOP[this.set], a = this.spot([l, t]), z = this.spot([r, b]); return { ...a, w: z.x - a.x, h: z.y - a.y }; }
  paint(img, zoom = 1) {
    const pw = img.videoWidth || img.naturalWidth || img.width, ph = img.videoHeight || img.naturalHeight || img.height;
    if (!pw) return false;
    const { ctx, canvas } = this, k = canvas.width / this.w, p = this.place(pw, ph);
    const w = p.w * zoom, h = p.h * zoom;
    if (this.settle?.q) { ctx.fillStyle = GROUND[this.set]; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(img, (p.x - (w - p.w) / 2) * k, (p.y - (h - p.h) / 2) * k, w * k, h * k);
    return true;
  }

  // speed: stops walked in a second, forward or (below zero) back.
  // crisp: at a stop, how far the film has given way to the photograph it was made from (0 to 1).
  draw(at, speed, crisp) {
    const last = this.shots.length, i = Math.min(Math.floor(at), last - 1), t = at - i, shot = this.shots[i];
    if (this.at === undefined || Math.floor(this.at) !== i) { this.at = at; this.load(); }
    this.at = at;
    this.shots.forEach((s, k) => { s.near = Math.abs(k - i) <= 1; if (s.near) this.open(k); else this.close(k); });

    if (shot.video) this.follow(shot, t, speed);
    const before = this.shots[i - 1], after = this.shots[i + 1];
    if (before?.video) this.follow(before, 1, 0); // The neighbours wait at the frame you will meet first.
    if (after?.video) this.follow(after, 0, 0);
    if (after && t > 0.6 && !after.video) this.sketch(after, 0, 1);

    const still = (t < 0.5 || !this.stills[i + 1] ? this.stills[i] : this.stills[i + 1]);
    // The clip, unless it has fallen behind. Then the sketch, until the clip has caught up for good.
    const want = along(shot, t) * (shot.frames - 1) / FPS, off = time => Math.abs(time - want);
    const lag = shot.video && shot.seen ? off(shot.video.currentTime) : Infinity;
    shot.soft = lag > (!shot.files.sketch.frames ? 0.8 : shot.soft ? 0.07 : 0.3);
    const show = (img, time, zoom) => { if (this.paint(img, zoom)) { this.painted = true; this.shown = { shot, time }; } };
    if (!shot.soft) show(shot.video, shot.video.currentTime);
    else {
      const near = this.sketch(shot, t, speed < 0 ? -1 : 1);
      // A frame further off than the one on screen would make the walk jump back.
      if (near) { if (this.shown?.shot !== shot || off(near.time) <= off(this.shown.time) + 0.05) show(near.frame, near.time); }
      else if (at === i || !this.painted || !shot.files.sketch.frames) show(still, still === this.stills[i] ? 0 : (shot.frames - 1) / FPS, still === this.stills[i] ? 1 + t * 0.5 : 1);
    }
    if (crisp > 0 && Math.abs(at - Math.round(at)) < 0.02) {
      this.ctx.globalAlpha = crisp;
      this.painted = this.paint(this.stills[Math.round(at)]) || this.painted;
      this.ctx.globalAlpha = 1;
    }
    if (this.painted) this.canvas.classList.add('painted');
  }
}

// A sketch file: how many frames, the length of each (32-bit, little-endian), then the frames themselves, as WebP.
async function unpack(blob) {
  const count = new DataView(await blob.slice(0, 4).arrayBuffer()).getUint32(0, true);
  const sizes = new DataView(await blob.slice(4, 4 + count * 4).arrayBuffer());
  let at = 4 + count * 4;
  return Array.from({ length: count }, (_, i) => { const n = sizes.getUint32(i * 4, true); at += n; return blob.slice(at - n, at, 'image/webp'); });
}
