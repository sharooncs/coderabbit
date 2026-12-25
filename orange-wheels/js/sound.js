// A small music box in waltz time and the soft steps of the walk, both made in the browser. Silent until asked for.
const N = { D3: 146.83, E3: 164.81, 'F#3': 185, G3: 196, A3: 220, B3: 246.94, C3: 130.81, G2: 98, B2: 123.47, D4: 293.66, 'F#4': 369.99, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, 'F#5': 739.99, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E4: 329.63, C4: 261.63 };
// [bass, two chord notes, melody on beats 1 2 3]
const TUNE = [
  ['G2', 'B3', 'D4', 'B4', 'D5', 'G5'], ['D3', 'A3', 'F#4', 'F#5', '', 'D5'], ['E3', 'G3', 'B3', 'E5', 'G5', 'B5'], ['C3', 'G3', 'E4', 'A5', 'G5', 'E5'],
  ['G2', 'B3', 'D4', 'D5', 'G5', 'B5'], ['C3', 'G3', 'E4', 'C6', 'B5', 'G5'], ['A3', 'C4', 'E4', 'A5', '', 'E5'], ['D3', 'A3', 'F#4', 'F#5', '', ''],
  ['E3', 'G3', 'B3', 'G5', 'B5', 'D6'], ['B2', 'F#3', 'D4', 'B5', '', 'F#5'], ['C3', 'G3', 'E4', 'G5', 'A5', 'E5'], ['G2', 'B3', 'D4', 'D5', '', 'B4'],
  ['C3', 'G3', 'E4', 'E5', 'G5', 'C6'], ['B2', 'G3', 'D4', 'B5', '', 'D5'], ['A3', 'C4', 'E4', 'C5', 'E5', 'F#5'], ['G2', 'B3', 'D4', 'G5', '', ''],
];
const BEAT = 0.46;

export class Sound {
  on = false;
  #walked = 0;
  #foot = false;
  #last = 0;

  async toggle() {
    if (!this.ctx) this.#build();
    this.on = !this.on;
    if (this.on) {
      await this.ctx.resume();
      if (!this.on) return false; // Clicked again while it was starting.
      clearInterval(this.timer);
      this.beat = this.beat ?? 0;
      this.next = this.ctx.currentTime + 0.15;
      this.timer = setInterval(() => this.#plan(), 120);
    } else clearInterval(this.timer);
    this.out.gain.setTargetAtTime(this.on ? 0.55 : 0, this.ctx.currentTime, 0.15);
    return this.on;
  }
  // Quiet while the page is out of sight. Says whether the sound is still on: a phone may not give it back.
  async hush(hidden) {
    if (!this.ctx || !this.on) return false;
    try { await (hidden ? this.ctx.suspend() : this.ctx.resume()); } catch { if (!hidden) { this.on = false; clearInterval(this.timer); } }
    return this.on;
  }

  #build() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.out = ctx.createGain(); this.out.gain.value = 0;
    const press = ctx.createDynamicsCompressor(); press.threshold.value = -16;
    // A short room, so the box sits in a hall and not inside your head.
    const len = ctx.sampleRate * 1.6, room = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
    this.hall = ctx.createConvolver(); this.hall.buffer = room;
    const wet = ctx.createGain(); wet.gain.value = 0.22;
    this.out.connect(press); this.out.connect(this.hall).connect(wet).connect(press); press.connect(ctx.destination);
    const n = ctx.sampleRate * 0.09; this.noise = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 6;
  }
  #plan() {
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.1; // After a stall, carry on from now.
    while (this.next < this.ctx.currentTime + 0.4) {
      const bar = TUNE[Math.floor(this.beat / 3) % TUNE.length], b = this.beat % 3, t = this.next;
      if (b === 0) this.#tine(N[bar[0]] * 2, t, 0.10, 1.6);
      else this.#tine(N[bar[b]] * 2, t, 0.05, 1);
      if (bar[3 + b]) this.#tine(N[bar[3 + b]] * 2, t + 0.008, 0.13, 2.2);
      this.beat++; this.next += BEAT;
    }
  }
  #tine(f, t, level, ring) {
    for (const [mult, vol, len] of [[1, 1, 1], [2.99, 0.22, 0.35], [6.2, 0.09, 0.12]]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.value = f * mult;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * vol, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + ring * len);
      o.connect(g).connect(this.out); o.start(t); o.stop(t + ring * len + 0.05);
    }
  }
  // Called with how far the camera has walked, in strides from room to room: a soft step every so often.
  walk(distance) {
    if (!this.on) return;
    this.#walked += distance * 11;
    const t = this.ctx.currentTime;
    if (this.#walked < 1 || t - this.#last < 0.21) return;
    this.#walked %= 1; this.#last = t; this.#foot = !this.#foot;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = (this.#foot ? 310 : 260) + Math.random() * 40; f.Q.value = 1.2;
    g.gain.value = 0.55; s.connect(f).connect(g).connect(this.out); s.start(t);
  }
}
