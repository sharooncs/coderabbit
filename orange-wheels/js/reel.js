// The film, decoded frame by frame, so that the picture on screen is the exact one for where the camera is.
// A <video> cannot do that: a brisk walk needs up to 200 frames a second, and a phone will not play or seek that fast.
// The clips are cut, sized and encoded alike, so all seven are one long film here, numbered from 0.

const BUSY = 8;       // Frames given to the decoder at a time.
const SPARE = 2;      // Frames kept behind the camera.
const REST = [6, 8];  // Frames ready behind and ahead of a camera at rest. It may leave either way.
// The film is meant to look the same as the photographs. Left to themselves, some browsers brighten its shadows.
const COLOUR = { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'bt709', fullRange: false };
const LEAD = 0.1;     // How far ahead of the camera to decode, in seconds.

// Where every frame lies in an MP4 file, which ones stand alone, and the decoder's settings. null until the header is in.
export function contents(bytes, got) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, got);
  const box = (from, to, want) => {
    while (from + 8 <= to) {
      const size = v.getUint32(from);
      if (String.fromCharCode(...bytes.subarray(from + 4, from + 8)) === want) return [from + 8, from + size];
      if (size < 8) return null;
      from += size;
    }
    return null;
  };
  const moov = box(0, got, 'moov');
  if (!moov || moov[1] > got) return null;
  const table = ['trak', 'mdia', 'minf', 'stbl'].reduce((b, name) => box(...b, name), moov);
  const start = name => box(...table, name)[0], u32 = at => v.getUint32(at);
  const entry = start('stsd') + 8, sz = start('stsz'), sc = start('stsc'), co = start('stco'), ss = start('stss');
  const sizes = Array.from({ length: u32(sz + 8) }, (_, i) => u32(sz + 12 + i * 4));
  const runs = Array.from({ length: u32(sc + 4) }, (_, i) => [u32(sc + 8 + i * 12), u32(sc + 12 + i * 12)]);
  const at = [], key = [];
  for (let c = 1; at.length < sizes.length; c++) {
    let place = u32(co + 4 + c * 4);
    for (let left = runs.findLast(r => r[0] <= c)[1]; left > 0 && at.length < sizes.length; left--) { at.push(place); place += sizes[at.length - 1]; }
  }
  for (let i = 0; i < u32(ss + 4); i++) key[u32(ss + 8 + i * 4) - 1] = u32(ss + 8 + i * 4) - 1;
  for (let j = 0; j < sizes.length; j++) key[j] ??= key[j - 1]; // The frame each one has to be decoded from.
  const setup = bytes.slice(...box(entry + 86, entry + u32(entry), 'avcC'));
  const group = key.findIndex((k, j) => j && k === j); // How far apart the key frames are.
  return { at, sizes, key, group, setup, codec: 'avc1.' + [...setup.subarray(1, 4)].map(n => n.toString(16).padStart(2, '0')).join('') };
}

export class Reel {
  // parts: the stretches, each with the number its film starts at, how many frames it has, and its files as they come in.
  // kind: which of the files to decode, the film itself or its light version.
  constructor(parts, kind, redraw) {
    this.parts = parts;
    this.kind = kind;
    this.redraw = redraw;
    this.last = parts.at(-1).start + parts.at(-1).frames - 1;
    this.frames = new Map(); // Decoded: number in the film -> frame.
    this.jobs = new Map();   // With the decoder: job number -> number in the film.
    this.order = [];         // Wanted, most urgent first.
    this.from = this.to = this.x = 0;
    this.busy = BUSY;
    this.next = -1;          // The frame the decoder can take without starting from a key frame again.
    this.job = this.good = this.breaks = this.rest = 0;
    this.cost = 3;           // Milliseconds to decode a frame, measured as it goes.
    this.off = typeof VideoDecoder === 'undefined';
  }

  part(n) { return this.parts.findLast(p => p.start <= n) ?? this.parts[0]; }
  key(n) { const p = this.part(n), { map } = p.files[this.kind]; return map ? p.start + map.key[n - p.start] : n; }
  has(n) { const p = this.part(n), { map, got } = p.files[this.kind], j = n - p.start; return Boolean(map) && map.at[j] + map.sizes[j] <= got; }
  can(n) { return !this.off && this.has(Math.max(0, Math.min(this.last, Math.round(n)))); }

  // The camera is at x, going forward (1) or back (-1) at so many film frames a second. Decode what it is about to meet.
  aim(x, way, pace) {
    if (this.off || document.hidden) return;
    this.x = x;
    this.still = pace === 0;
    const within = j => Math.max(0, Math.min(this.last, j)), n = within(Math.floor(x));
    // Faster than this device can decode: leave out the end of every group of frames, and start with one that can still be
    // ready when the camera gets there, rather than chase it.
    const group = this.part(n).files[this.kind].map?.group ?? 1, share = Math.max(1, Math.ceil(group * Math.min(1, 800 / this.cost / Math.max(pace, 1))));
    const late = this.late = share < group, skip = late ? Math.round(pace * this.cost * 3 / 1000) : 0;
    this.busy = late ? 3 : BUSY;
    const first = within(way > 0 ? n + skip : n + 1 - skip), far = within(n + way * (skip + Math.min(way > 0 ? 16 : 8, 3 + Math.ceil(pace * LEAD))));
    const spare = SPARE + (late ? Math.min(14, Math.ceil(pace * 0.05)) : 0);
    this.from = way > 0 ? within(n - spare) : this.key(far);
    this.to = way > 0 ? far : within(n + spare);
    this.order = [];
    for (let j = first; way > 0 ? j <= far : j >= far; j += way) if (!late || j - this.key(j) < share) this.order.push(j);
    if (this.still) {
      this.from = within(n - REST[0]); this.to = within(n + REST[1]);
      for (let j = n - 1; j >= this.from; j--) this.order.push(j);
      for (let j = far + 1; j <= this.to; j++) this.order.push(j);
    }
    for (const [j, frame] of this.frames) if (j < this.from || j > this.to) { frame.close(); this.frames.delete(j); }
    this.feed();
  }

  // Not needed for now.
  idle() {
    if (!this.order.length && !this.frames.size) return;
    this.order = [];
    this.from = 0; this.to = -1;
    for (const frame of this.frames.values()) frame.close();
    this.frames.clear();
  }

  feed() {
    if (this.off || performance.now() < this.rest) return;
    const coming = new Set(this.jobs.values());
    while (this.jobs.size < this.busy) {
      const want = this.order.find(j => !this.frames.has(j) && !coming.has(j) && this.has(j));
      if (want === undefined) return;
      const key = this.key(want), j = this.next >= key && this.next <= want ? this.next : key;
      if (!this.send(j)) return;
      coming.add(j);
    }
  }

  send(j) {
    const part = this.part(j), { map, bytes } = part.files[this.kind], k = j - part.start;
    if (!this.open(map)) return false;
    try {
      this.decoder.decode(new EncodedVideoChunk({ type: map.key[k] === k ? 'key' : 'delta', timestamp: ++this.job, data: bytes.subarray(map.at[k], map.at[k] + map.sizes[k]) }));
    } catch { this.broke(); return false; }
    this.jobs.set(this.job, j);
    this.next = j + 1;
    this.heard ??= performance.now();
    this.watch ??= setTimeout(() => this.check(), 160);
    return true;
  }

  open(map) {
    if (this.decoder) return true;
    if (this.asking) return false;
    const setup = { codec: map.codec, description: map.setup, optimizeForLatency: true, colorSpace: COLOUR, ...(this.breaks > 2 && { hardwareAcceleration: 'prefer-software' }) };
    if (!this.known) {
      this.asking = true;
      VideoDecoder.isConfigSupported(setup).then(r => r.supported, () => false).then(yes => { this.asking = false; this.known = true; if (!yes) this.quit(); this.redraw(); });
      return false;
    }
    const decoder = new VideoDecoder({ output: frame => this.take(decoder, frame), error: () => { if (decoder === this.decoder) this.broke(); } });
    try { decoder.configure(setup); } catch { this.quit(); this.redraw(); return false; }
    this.decoder = decoder;
    return true;
  }

  take(decoder, frame) {
    const j = decoder === this.decoder ? this.jobs.get(frame.timestamp) : undefined, now = performance.now();
    if (j === undefined) { frame.close(); return; }
    this.jobs.delete(frame.timestamp);
    this.cost += (Math.min(now - this.heard, 40) - this.cost) * 0.08;
    this.heard = this.jobs.size ? now : undefined;
    if (++this.good > 30) this.breaks = 0;
    if (j < this.from || j > this.to || this.frames.has(j)) frame.close();
    else {
      this.frames.set(j, frame);
      if (Math.abs(j - this.x) < 2 || this.frames.size === 1) this.redraw();
    }
    this.feed();
  }

  // Some decoders sit on the last frames until they are asked for them, and one may stop answering altogether.
  check() {
    this.watch = undefined;
    if (!this.jobs.size || !this.decoder) return;
    const quiet = performance.now() - this.heard;
    if (quiet > 1500) { this.broke(); return; }
    if (quiet > 150 && !this.flushing) { this.flushing = true; this.next = -1; this.decoder.flush().catch(() => {}).then(() => { this.flushing = false; }); }
    this.watch = setTimeout(() => this.check(), 160);
  }

  // A pause and another try. After a few of those it gives up.
  broke() {
    this.stop();
    this.good = 0;
    if (++this.breaks > 5) { this.quit(); this.tired = true; }
    this.rest = performance.now() + 250 * this.breaks;
    setTimeout(this.redraw, 250 * this.breaks + 20);
  }
  // From here on, something else has to do. Frames left behind would keep it from taking over.
  quit() { this.off = true; this.close(); }
  // The page is back in sight. If the phone had only taken the decoder away for a while, it can have it back.
  again() { if (this.tired) { this.off = this.tired = false; this.breaks = 0; } }
  stop() {
    const { decoder } = this;
    this.decoder = this.heard = undefined;
    this.jobs.clear(); this.next = -1; this.flushing = false;
    if (decoder && decoder.state !== 'closed') decoder.close();
  }
  // Let go of everything: another set of clips is coming, or the page is out of sight, when phones take the decoder back.
  close() {
    this.stop();
    for (const frame of this.frames.values()) frame.close();
    this.frames.clear();
  }

  // What there is to show at x: the frames on either side of it, a and b, one of them if that is all, or else the nearest.
  look(x) {
    const n = Math.floor(x), one = j => (this.frames.has(j) ? { picture: this.frames.get(j), at: j } : undefined), a = one(n), b = one(n + 1);
    if (a || b) return { a, b };
    let best;
    for (const j of this.frames.keys()) if (best === undefined || Math.abs(j - x) < Math.abs(best - x)) best = j;
    return best === undefined ? null : { a: one(best) };
  }
}
