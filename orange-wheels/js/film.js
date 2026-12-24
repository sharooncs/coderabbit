// Draws the film to one canvas. The whole journey is a single number: 0 is the entrance, 1 the windmill, and so on;
// 2.5 is halfway through the shot that leads from room 2 to room 3.
import { SHOTS, FPS } from './media.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Each room is held still for a little of the scroll on either side of its stop.
export const HOLD = 0.17;
export const travel = u => clamp((u - HOLD) / (1 - 2 * HOLD));

const APPLE_TOUCH = navigator.maxTouchPoints > 1 && /iP(hone|ad|od)|Mac/.test(navigator.userAgent);

const along = (curve, t) => {
  const x = clamp(t) * (curve.length - 1), i = Math.min(Math.floor(x), curve.length - 2);
  return curve[i] + (curve[i + 1] - curve[i]) * (x - i);
};

export class Film {
  constructor(canvas, stills, { redraw, progress }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.stills = stills;
    this.redraw = redraw;
    this.progress = progress;
    this.look = { x: 0, y: 0 };
    this.set = null;
    this.paused = false;
    this.light = Boolean(navigator.connection?.saveData); // Data saver on: stills only.
    for (const img of stills) img.addEventListener('load', redraw);
  }

  // 'wide' or 'tall'. Changing it (a phone turned on its side) drops the old shots and loads the other set.
  use(set) {
    if (set === this.set) return;
    this.stopLoading?.abort();
    this.shots?.forEach((_, i) => this.release(i, true));
    this.set = set;
    this.stopLoading = new AbortController();
    this.shots = SHOTS[set].map((info, i) => ({ ...info, src: `media/${set}/${i}.mp4`, got: 0, state: 'idle' }));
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

  // ---- loading: the shot you are on, then the ones ahead, then the ones behind. Two at a time.
  load() {
    if (this.light || this.paused) return;
    while (this.active < 2) {
      const at = Math.floor(this.at ?? 0);
      const next = this.shots.map((s, i) => [s, i]).filter(([s]) => s.state === 'idle')
        .sort(([, a], [, b]) => this.rank(a, at) - this.rank(b, at))[0];
      if (!next) return;
      this.fetchShot(...next);
    }
  }
  // Once the reader is past the film, no more of it is fetched unless they come back.
  pause(on) { if (on !== this.paused) { this.paused = on; this.load(); } }
  retry() { for (const s of this.shots) if (s.state === 'failed') { s.state = 'idle'; s.tries = 0; } this.load(); }
  rank(i, at) { return i >= at ? i - at : (at - i) * 2 + 0.5; }

  async fetchShot(shot, i) {
    const { signal } = this.stopLoading;
    shot.state = 'loading';
    this.active++;
    try {
      const res = await fetch(shot.src, { signal });
      if (!res.ok) throw new Error(`${shot.src}: ${res.status}`);
      const parts = [], reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        shot.got += value.length;
        this.progress(i, shot);
      }
      if (signal.aborted) return;
      shot.url = URL.createObjectURL(new Blob(parts, { type: 'video/mp4' }));
      shot.state = 'ready';
    } catch (err) {
      if (signal.aborted) return;
      shot.tries = (shot.tries ?? 0) + 1;
      shot.got = 0;
      shot.state = 'failed'; // The stills stand in for it.
      if (shot.tries < 3) setTimeout(() => { if (!signal.aborted && shot.state === 'failed') { shot.state = 'idle'; this.load(); } }, 2500 * shot.tries);
      else console.warn(err);
    }
    this.active--;
    this.progress(i, shot);
    this.redraw();
    this.load();
  }

  // ---- video elements exist only for the shots around you, to stay light on phones.
  open(i) {
    const shot = this.shots[i];
    if (!shot || shot.state !== 'ready' || shot.video) return;
    const v = document.createElement('video');
    v.muted = v.playsInline = true;
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    v.preload = 'auto'; v.disableRemotePlayback = true;
    shot.video = v; shot.busy = false; shot.seen = false;
    const landed = () => {
      if (shot.video !== v) return;
      shot.busy = false; shot.seen = v.readyState >= 2;
      this.redraw();
    };
    v.addEventListener('seeked', landed);
    v.addEventListener('loadeddata', () => { this.nudge(shot); this.redraw(); });
    v.addEventListener('error', () => { shot.state = 'failed'; this.release(i); this.redraw(); });
    v.src = shot.url;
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

  release(i, forget) {
    const shot = this.shots[i];
    if (shot.video) { const v = shot.video; shot.video = null; shot.frame = null; shot.seen = false; shot.nudged = false; v.removeAttribute('src'); v.load(); }
    if (forget && shot.url) URL.revokeObjectURL(shot.url);
  }

  seek(shot, t) {
    const frame = Math.round(along(shot.curve, t) * (shot.frames - 1));
    if (shot.busy || shot.frame === frame || shot.video.readyState < 1) return;
    shot.frame = frame; shot.busy = true;
    shot.video.currentTime = (frame + 0.5) / FPS;
  }

  ready(i) { return Boolean(this.shots?.[i]?.seen); }

  // ---- drawing
  // Where a point of the picture (0 to 1 each way) lands on the screen, in CSS pixels, and how wide the picture is.
  place(at, pw, ph, push = 1) {
    const near = Math.abs(at - Math.round(at));
    const lean = 1.02 + 0.022 * (1 - smooth(0, HOLD, near)); // Leans in a little at every stop.
    const k = Math.max(this.w / pw, this.h / ph) * lean * push;
    const w = pw * k, h = ph * k;
    const room = [(w - this.w) / 2, (h - this.h) / 2];
    return { w, h, x: -room[0] - this.look.x * this.w * 0.008, y: -room[1] - this.look.y * this.h * 0.008 };
  }

  paint(img, at, alpha = 1, push = 1) {
    const pw = img.videoWidth || img.naturalWidth, ph = img.videoHeight || img.naturalHeight;
    if (!pw || alpha <= 0) return false;
    const { ctx, canvas } = this, k = canvas.width / this.w, p = this.place(at, pw, ph, push);
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, p.x * k, p.y * k, p.w * k, p.h * k);
    return true;
  }

  draw(at) {
    const last = this.shots.length;
    const i = Math.min(Math.floor(at), last - 1), t = travel(at - i), shot = this.shots[i];
    if (this.at === undefined || Math.floor(this.at) !== i) { this.at = at; this.load(); }
    this.at = at;
    for (let k = 0; k < last; k++) (Math.abs(k - i) <= 1 ? this.open(k) : this.shots[k].video && this.release(k));

    if (shot.video) this.seek(shot, t);
    const before = this.shots[i - 1], after = this.shots[i + 1];
    if (before?.video) this.seek(before, 1); // Neighbours wait at the frame you will meet first.
    if (after?.video) this.seek(after, 0);

    const from = this.stills[i], to = this.stills[i + 1];
    if (shot.seen && t > 0) {
      this.paint(shot.video, at);
      // The stills are sharper than the film, so they take over as each room comes to rest.
      if (from.complete) this.paint(from, at, 1 - smooth(0, 0.035, t));
      if (to?.complete) this.paint(to, at, smooth(0.965, 1, t));
    } else {
      // No film yet: push in on this room, then cut softly to the next as it settles.
      if (!this.paint(from, at, 1, 1 + 0.45 * t * t) && !this.painted) { this.ctx.fillStyle = '#1a120c'; this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); }
      if (to && t > 0) this.paint(to, at, smooth(0.42, 0.58, t), 1 + 0.2 * (1 - smooth(0.4, 1, t)));
    }
    this.painted = true;
  }
}
