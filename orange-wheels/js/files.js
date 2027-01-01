// Brings in the files of the film, two at a time and the most urgent first. A file can be used while it is still arriving.
import { contents } from './reel.js';

export class Files {
  // rank: how urgent a file is, the lower the more, or null if it is not wanted now. Those below 0 cannot wait: they come one
  // by one, and whatever else is on its way is broken off for them, and picked up later from where it was.
  constructor(list, rank, changed) {
    this.list = list.map(f => ({ ...f, got: 0, state: 'idle', tries: 0 }));
    this.rank = rank;
    this.changed = changed;
  }

  load() {
    if (this.closed) return;
    const queue = [];
    for (const file of this.list) { file.rank = this.rank(file); if (file.state === 'idle' && file.rank !== null) queue.push(file); }
    queue.sort((a, b) => a.rank - b.rank);
    const busy = () => this.list.filter(f => f.state === 'loading'), pressing = [...queue, ...busy()].some(f => f.rank !== null && f.rank < 0);
    if (pressing) for (const f of busy()) if (!(f.rank < 0) && f.got < f.size) { f.state = 'idle'; f.stop.abort(); }
    for (let free = (pressing ? 1 : 2) - busy().length; free > 0 && queue.length; free--) this.fetch(queue.shift());
  }
  retry() { for (const f of this.list) if (f.state === 'failed') { f.state = 'idle'; f.tries = 0; } this.load(); }
  close() { this.closed = true; for (const f of this.list) f.stop?.abort(); }

  async fetch(file) {
    const { signal } = file.stop = new AbortController(), again = file.tries > 0;
    // The browser may have kept a file from before the film was changed. The next try gets past that, and then has the say.
    const fits = size => { if (size !== file.size && !again) throw new Error(`${file.src}: ${size} bytes instead of ${file.size}`); };
    file.state = 'loading';
    try {
      const res = await fetch(file.src, { signal, cache: again ? 'reload' : 'default', headers: file.got ? { range: `bytes=${file.got}-` } : {} });
      if (!res.ok) throw new Error(`${file.src}: ${res.status}`);
      if (signal.aborted) return;
      if (res.status !== 206 || !res.headers.get('content-range')?.startsWith(`bytes ${file.got}-`)) { // From the start.
        const size = Number(res.headers.get('content-length')) || 0;
        if (size && !res.headers.get('content-encoding')) fits(size);
        file.got = 0;
        file.bytes = new Uint8Array(Math.max(file.size, 1024));
      }
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (signal.aborted) return;
        if (done) break;
        if (file.got + value.length > file.bytes.length) { const more = new Uint8Array((file.got + value.length) * 1.5); more.set(file.bytes); file.bytes = more; }
        file.bytes.set(value, file.got);
        file.got += value.length;
        if (file.frames && !file.map) {
          const map = contents(file.bytes, file.got);
          if (map && map.sizes.length !== file.frames) throw new Error(`${file.src}: ${map.sizes.length} frames instead of ${file.frames}`);
          file.map = map; // From here on, what has arrived can be shown.
        }
        this.changed(file);
      }
      fits(file.got);
      if (file.frames && !file.map) throw new Error(`${file.src}: not a film`);
      file.state = 'ready';
      file.done?.(file.bytes.subarray(0, file.got));
    } catch (err) {
      if (signal.aborted) return;
      file.tries++;
      file.got = 0;
      file.map = file.bytes = null;
      file.state = 'failed';
      if (file.tries < 14) setTimeout(() => { if (!signal.aborted && file.state === 'failed') { file.state = 'idle'; this.load(); } }, file.tries < 4 ? 2500 * (file.tries - 1) : 12e3); // Not every phone says when its signal is back.
      else console.warn(err);
    }
    this.changed(file);
    this.load();
  }
}
