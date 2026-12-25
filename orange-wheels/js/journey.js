// Ties the scroll to the walk: the words at every stop, the small map, the tour, and the view from above at the end.
import { Film, clamp, smooth } from './film.js';
import { STRIDE, SPOTS, PATH } from './media.js';
import { Sound } from './sound.js';

const REST = 0.4;    // How long the page stays on the view from above before it moves on, in strides.
const BRISK = 0.4;   // A brisk walk, in strides a second. Most rooms are one stride apart.
const $ = id => document.getElementById(id);

export function journey() {
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // A phone-sized strip of a window, or a page zoomed in a long way: the words would not fit on one screen.
  const tiny = matchMedia('(min-height: 1px) and (max-height: 339px) and (max-width: 639px), (min-height: 1px) and (max-height: 319px) and (max-width: 699px), (min-height: 1px) and (max-height: 299px)'), width = innerWidth;
  calm.addEventListener('change', () => location.reload());
  tiny.addEventListener('change', () => { if (innerWidth !== width) location.reload(); }); // Not for an address bar sliding in and out.
  if (calm.matches || tiny.matches) { root.classList.remove('soon'); return; } // The rooms stay a plain page of photographs.

  const box = $('film'), screen = $('screen'), shade = $('shade'), top = $('top'), load = $('load');
  const rooms = [...screen.querySelectorAll('.room')], LAST = rooms.length - 1;
  const words = rooms.map(r => r.querySelector('.words')), heads = words.map(w => w.querySelector('h1, h2'));
  const after = [...document.querySelectorAll('main > section, footer')]; // Everything below the film.
  const tall = matchMedia('(max-aspect-ratio: 1/1)');
  const sound = new Sound();

  // Places are measured in strides from the entrance, so that a long stretch gets more scroll than a short one.
  // stops[i] is where room i is. The film counts in rooms: 2.5 is halfway from room 2 to room 3.
  const stops = STRIDE.reduce((list, s) => [...list, list.at(-1) + s], [0]), GOAL = stops[LAST], END = GOAL + REST;
  const stretch = s => clamp(stops.findLastIndex(x => x <= s), 0, LAST - 1);
  const inRooms = s => { const i = stretch(s); return i + clamp((s - stops[i]) / STRIDE[i]); };
  const roomAt = id => rooms.findIndex(r => r.id === id);
  const nearest = s => stops.reduce((best, x, i) => (Math.abs(x - s) < Math.abs(stops[best] - s) ? i : best), 0);

  root.classList.add('film-on');
  // The picture underfoot loads first, then the film. The other pictures wait until the walk can start.
  const start = roomAt(location.hash.slice(1));
  rooms.forEach((r, i) => r.classList.toggle('later', i !== Math.max(start, 0)));
  root.classList.remove('soon');
  const begin = () => rooms.forEach(r => { r.classList.remove('later'); r.querySelector('img').loading = 'eager'; });
  for (const h of heads) h.tabIndex = -1; // So that choosing a room can take the keyboard there too.

  let seg = 1, origin = 0, bar = 0, raf = 0, before = 0, shown = '';
  let target = 0, at = 0, speed = 0, crisp = 0; // target is where the page is scrolled to. at is where the camera is: it always walks there.
  let drive = null, put = 0;        // drive moves the page by itself (a walk or the tour); put is where it last left the scroll.
  let away = false;                 // Below the walk, where nobody can see the camera.
  let risen = false;                // Whether the view from above has been laid out for its end.
  let facing = 1, lastY = 0, idle = 0, touched = 0, finger = false; // What the reader's own scrolling was doing.
  let size = '', place = null;      // The size the page was last measured at, and the reader's place in it.
  const look = { x: 0, y: 0 }, aim = { x: 0, y: 0 };

  const film = new Film($('canvas'), rooms.map(r => r.querySelector('picture img')), { redraw: () => wake(), progress: () => wake(), begin });

  // ---- the names on the view from above, and the small map with its list
  $('spots').innerHTML = rooms.slice(0, LAST).map(r => `<li><a href="#${r.id}">${r.dataset.name}</a></li>`).join('');
  const tags = [...$('spots').children];
  const turn = $('turn'), list = $('rooms'), map = $('map'), dot = $('dot');
  list.innerHTML = rooms.map(r => `<li><a href="#${r.id}"><img alt="" width="96" height="60">${r.dataset.name}</a></li>`).join('');
  const openList = on => {
    list.hidden = !on; turn.setAttribute('aria-expanded', on);
    if (on) [...list.querySelectorAll('img')].forEach((img, i) => { img.src = i < LAST ? rooms[i].querySelector('img').currentSrc || `media/${film.set}/${i}.webp` : 'media/map.webp'; });
  };
  turn.addEventListener('click', () => openList(list.hidden));
  document.addEventListener('pointerdown', e => { if (!map.contains(e.target)) openList(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !list.hidden) { openList(false); turn.focus(); } });

  // ---- moving
  const pageY = s => origin + s * seg;
  const read = () => clamp((scrollY - origin) / seg, 0, END);
  const stop = () => {
    clearTimeout(idle);
    if (!drive) return;
    drive = null;
    const button = $('stop'), held = document.activeElement === button, keys = held && button.matches(':focus-visible');
    if (held) button.blur();
    button.hidden = true;
    // Someone on the keyboard is handed the nearest thing that can take focus. For everyone else the page has it back.
    if (keys) [turn, heads[nearest(at)], heads[LAST]].some(el => { el.focus({ preventScroll: true }); return document.activeElement === el; });
    wake();
  };

  // Walk to a room, through everything on the way. The further it is, the faster the walk.
  function walk(i) {
    const to = stops[i], top = clamp(Math.abs(to - read()) / 3.2, BRISK, 1.7);
    let p = read(), pace = clamp(speed, -top, top);
    drive = dt => {
      const left = to - p, want = Math.sign(left) * Math.min(top, Math.sqrt(Math.abs(left) * 0.7) + 0.02);
      pace += (want - pace) * Math.min(1, dt * 4);
      p += pace * dt;
      if (Math.abs(to - p) < 0.002 || (to - p) * left < 0) { stop(); return to; }
      return p;
    };
    put = scrollY;
    wake();
  }
  function go(i) {
    openList(false);
    stop();
    heads[i].focus({ preventScroll: true });
    if (away) scrollTo(0, pageY(stops[i])); // From further down the page there is nothing to walk past.
    else walk(i);
  }
  function tour() {
    let p = read(), pace = 0;
    if (p > stops[LAST - 1] + 0.5) p = 0;
    stop();
    $('stop').hidden = false; $('stop').focus({ preventScroll: true });
    drive = dt => {
      const off = Math.abs(p - stops[nearest(p)]);
      pace += (0.035 + 0.185 * smooth(0.06, 0.22, off) - pace) * Math.min(1, dt * 1.8); // Slower where there is something to read.
      p += pace * dt;
      if (p >= GOAL) { p = GOAL; stop(); }
      return p;
    };
    put = scrollY;
    wake();
  }
  $('play').addEventListener('click', tour);
  $('stop').addEventListener('click', () => { touched = 0; stop(); });

  // Let go of the scroll between two rooms and the walk carries on to the next one by itself.
  function carryOn() {
    const s = read(), i = stretch(s);
    if (drive || finger || performance.now() - touched > 2500 || s <= 0 || s >= GOAL || Math.abs(s - stops[nearest(s)]) < 0.03) return;
    walk(facing > 0 ? i + 1 : i);
  }
  const hand = () => { touched = performance.now(); stop(); };
  for (const e of ['wheel', 'touchmove']) addEventListener(e, hand, { passive: true });
  addEventListener('touchstart', e => { if (!e.target.closest?.('#stop')) { finger = true; hand(); } }, { passive: true });
  for (const e of ['touchend', 'touchcancel']) addEventListener(e, ev => { finger = ev.touches.length > 0; touched = performance.now(); later(); }, { passive: true });
  addEventListener('keydown', e => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key) && !(e.key === ' ' && e.target.closest?.('a, button, input'))) hand(); });
  const later = () => { clearTimeout(idle); idle = setTimeout(carryOn, 170); };
  addEventListener('scroll', () => {
    if (scrollY !== lastY && !drive) { facing = Math.sign(scrollY - lastY); later(); }
    lastY = scrollY;
    keep(); wake();
  }, { passive: true });

  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#"]');
    if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const id = link.getAttribute('href').slice(1), i = roomAt(id);
    stop();
    touched = 0; // The jump that follows is the browser's. The walk must not carry on from it.
    if (i < 0) return;
    e.preventDefault();
    mark(`#${id}`);
    go(i);
  });
  // A room typed into the address bar is walked to. Going Back is not: the browser returns to where the reader was.
  const mark = hash => { try { history.replaceState({ seen: true }, '', hash); } catch { /* A framed page may not be allowed to. */ } };
  addEventListener('hashchange', () => {
    if (history.state?.seen) return;
    mark();
    const i = roomAt(location.hash.slice(1));
    if (i >= 0) go(i);
  });
  // Tabbing to a button in a room that is out of sight walks to that room.
  screen.addEventListener('focusin', e => {
    const i = rooms.findIndex(r => r.contains(e.target));
    if (i < 0 || heads.includes(e.target) || !e.target.matches(':focus-visible') || Math.abs(read() - stops[i]) < 0.1) return;
    stop();
    walk(i);
  });

  // So does a word found by searching the page.
  document.addEventListener('selectionchange', () => {
    const words = getSelection(), i = words.isCollapsed ? -1 : rooms.findIndex(r => r.contains(words.anchorNode));
    if (i >= 0 && !drive && !rooms[i].classList.contains('here') && Math.abs(read() - stops[i]) > 0.1) walk(i);
  });

  // ---- one frame
  function render() {
    const p = inRooms(at), end = clamp((at - stops[LAST - 1]) / STRIDE[LAST - 1]); // end: how far up the camera has risen.
    film.look = look;
    const rising = end > 0.5, rest = rising || risen ? ending(smooth(0.62, 1, end)) : null;
    film.settle = rising ? rest : null;
    risen = rising;
    film.draw(p, speed / STRIDE[stretch(at)], crisp);

    let dim = 0;
    words.forEach((w, i) => {
      if (i === LAST) return;
      const o = 1 - smooth(0.1, 0.25, Math.abs(at - stops[i]));
      if (o > dim) { dim = o; shade.classList.toggle('right', rooms[i].classList.contains('right')); }
      w.style.opacity = o;
      w.style.transform = `translate3d(0, ${((at < stops[i] ? 1 : -1) * (1 - o) * 26).toFixed(1)}px, 0)`;
      rooms[i].classList.toggle('here', o > 0.5);
    });
    shade.style.opacity = dim;

    const step = p * (PATH.length - 1) / (LAST - 1), k = Math.min(Math.floor(step), PATH.length - 2), f = clamp(step - k);
    dot.style.left = `${PATH[k][0] + (PATH[k + 1][0] - PATH[k][0]) * f}%`;
    dot.style.top = `${PATH[k][1] + (PATH[k + 1][1] - PATH[k][1]) * f}%`;
    const name = rooms[Math.round(p)].dataset.name;
    if (name !== shown) $('here').textContent = shown = name;

    const past = scrollY > origin + END * seg + 1, sky = end > 0.42; // The camera has come out through the roof, and the top of the picture is cream.
    film.pause(past);
    map.classList.toggle('away', past || end > 0.3);
    top.classList.toggle('light', sky || past);
    screen.classList.toggle('sky', sky && end < 0.94); // At rest the shop stands clear of the menu.
    top.classList.toggle('solid', past);
    top.classList.toggle('sign', p < (tall.matches ? 0.22 : 0.16));

    const waiting = !past && held();
    load.hidden = !waiting;
    if (waiting) $('part').textContent = film.percent(p);
  }
  // The camera waits, for a moment, for a part of the walk that has not arrived yet.
  const ahead = () => inRooms(clamp(at + Math.sign(target - at) * 0.002, 0, GOAL));
  const held = () => Math.abs(target - at) > 0.01 && !film.canWalk(ahead());

  // Seen from above, the shop moves to where it has room beside the words (or, upright, above them), and gets its names.
  function ending(q) {
    const { w } = film, h = film.h - bar, head = top.offsetHeight, last = words[LAST], isTall = tall.matches;
    const room = isTall ? { x: 12, y: head + 4, w: w - 24, h: h - head - last.offsetHeight - 48 }
      : { x: w * 0.46, y: head + 6, w: w * 0.54 - Math.max(w * 0.04, 20), h: h - head - 32 };
    film.settle = { q: 1, room };
    const box = film.shop(), o = smooth(0.5, 1, q);
    last.style.opacity = o;
    last.style.transform = `translate3d(0, ${((1 - o) * 26).toFixed(1)}px, 0)`;
    last.style.top = isTall ? `${(box.y + box.h + 22).toFixed(0)}px` : '';
    last.style.maxWidth = isTall ? '' : `${box.x.toFixed(0)}px`;
    rooms[LAST].classList.toggle('here', o > 0.5);
    $('spots').hidden = box.w < 230; // Too small for the names. The small map's list has them.
    film.settle = { q, room };
    tags.forEach((tag, i) => {
      const s = film.spot(SPOTS[film.set][i]);
      tag.style.opacity = o;
      tag.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
    });
    return film.settle;
  }

  function tick(time) {
    raf = 0;
    const dt = clamp((time - before) / 1000, 0, 0.05), was = at;
    before = time;
    if (drive && Math.abs(scrollY - put) > 2) stop(); // Someone has moved the page: by scrollbar, by keyboard, by a link.
    const wait = held(), from = target;
    if (drive) {
      if (!wait) target = clamp(drive(dt), 0, END); // The page waits with the camera.
      scrollTo(0, pageY(target));
      put = scrollY;
    } else target = read();

    // The camera never cuts ahead: however far the page has jumped, it walks the whole way, faster the further it is behind.
    const gap = target - at, far = Math.abs(gap), pace = drive && dt ? Math.abs(target - from) / dt * 1.15 : 0;
    // Unless nobody can see it: below the walk, or coming back up from there by a link.
    const below = scrollY > origin + END * seg + innerHeight - 110;
    if (below || (away && target < GOAL)) at = target;
    else if (!wait) at += Math.sign(gap) * Math.min(far, Math.min(far * 8, Math.max(0.35 + far * 0.6, pace)) * dt);
    away = below;
    if (Math.abs(target - at) < 0.0004) at = target;
    speed = at === target && !drive ? 0 : dt ? (at - was) / dt : speed; // 0 at rest, so that the clip stops too.
    film.hurry(wait || far > 1.2);

    // At a stop, the film gives way to the full-size photograph it was made from.
    const still = Math.abs(at - stops[nearest(at)]) < 0.004 || at >= GOAL ? 1 : 0;
    crisp = clamp(crisp + (still && Math.abs(speed) < 0.02 ? dt / 0.35 : -dt / 0.12));

    let drifting = crisp > 0 && crisp < 1;
    for (const k of ['x', 'y']) {
      look[k] += (aim[k] - look[k]) * (1 - Math.exp(-dt * 4));
      if (Math.abs(aim[k] - look[k]) > 0.004) drifting = true; else look[k] = aim[k];
    }
    if (at < stops[LAST - 1] && Math.abs(at - was) < 0.5) sound.walk(Math.abs(at - was));
    render();
    if (drive || (at !== target && !wait) || drifting || (still && crisp < 1)) wake();
  }
  function wake() {
    if (raf) return;
    if (performance.now() - before > 100) before = performance.now() - 16;
    raf = requestAnimationFrame(tick);
  }

  // ---- the pointer leans the camera a touch
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('pointermove', e => {
      if (scrollY > origin + END * seg) return;
      aim.x = e.clientX / innerWidth * 2 - 1; aim.y = e.clientY / innerHeight * 2 - 1; wake();
    }, { passive: true });
  }

  // Remember the place, as a point in the walk or a fraction of a section, so that it survives a new window size.
  const sized = () => `${screen.offsetWidth} ${screen.offsetHeight}`;
  function keep() {
    if (sized() !== size) return; // Mid-resize: this scroll is the browser's, not the reader's.
    const p = read();
    if (p < END) { place = { p }; return; }
    const el = after.findLast(s => s.getBoundingClientRect().top <= 90) ?? after[0], r = el.getBoundingClientRect();
    place = { el, part: (90 - r.top) / r.height };
  }
  function measure() {
    const moved = size && sized() !== size;
    origin = box.getBoundingClientRect().top + scrollY;
    bar = parseFloat(getComputedStyle(screen).paddingBottom) || 0;
    const length = (box.offsetHeight - screen.offsetHeight) / END;
    if (!(length > 0)) { if (size) size = 'hidden'; return; } // Not on show, as in a hidden frame.
    seg = length;
    size = sized();
    if (moved && place?.el) { const r = place.el.getBoundingClientRect(); scrollTo(0, scrollY + r.top + place.part * r.height - 90); }
    else if (moved && place) scrollTo(0, pageY(place.p));
    if (moved) touched = 0;
    put = scrollY; // So that a walk carries on through a turn of the phone.
    film.use(tall.matches ? 'tall' : 'wide');
    film.resize();
    risen = true; // Lay out the ending for the new size.
  }

  const button = $('sound');
  button.addEventListener('click', async () => {
    try { button.setAttribute('aria-pressed', await sound.toggle()); } catch { button.hidden = true; }
  });
  document.addEventListener('visibilitychange', () => sound.hush(document.hidden));
  for (const e of ['touchend', 'click']) addEventListener(e, () => film.wake(), { passive: true });
  addEventListener('online', () => film.retry());
  new ResizeObserver(measure).observe(screen);
  box.style.setProperty('--length', END);
  film.at = Math.max(start, 0); // Load the walk around this room first.
  film.use(tall.matches ? 'tall' : 'wide');
  measure();
  if (start > 0) scrollTo(0, pageY(stops[start]));
  mark();
  target = at = read();
  wake();
}
