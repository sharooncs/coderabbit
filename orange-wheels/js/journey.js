// Ties the scroll to the film: the words at every stop, the little wheel, the tour, and the big wheel at the end.
import { Film, clamp, smooth, travel, HOLD } from './film.js';
import { Sound } from './sound.js';

const ROLL = 0.62;  // After the last room, the scroll it takes the wheel to roll aside...
const REST = 0.2;   // ...and to stay there before the page moves on.
const $ = id => document.getElementById(id);

export function journey() {
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  calm.addEventListener('change', () => location.reload());
  if (calm.matches) return; // The rooms stay a plain page of photographs.

  const box = $('film'), screen = $('screen'), shade = $('shade'), top = $('top'), load = $('load');
  const rooms = [...screen.querySelectorAll('.room')], wheel = $('wheel'), disc = $('disc');
  const words = rooms.map(r => r.querySelector('.words')), heads = words.map(w => w.querySelector('h1, h2'));
  const after = [...document.querySelectorAll('main > section, footer')]; // Everything below the film.
  const LAST = rooms.length - 1, END = LAST + ROLL + REST;
  const tall = matchMedia('(max-aspect-ratio: 1/1)');
  const sound = new Sound();

  root.classList.add('film-on');
  for (const img of screen.querySelectorAll('img')) img.loading = 'eager';
  for (const h of heads) h.tabIndex = -1; // So that choosing a room can take the keyboard there too.

  let seg = 1, origin = 0, bar = 0, target = 0, at = 0, raf = 0, before = 0, shown = '';
  let drive = null, put = 0; // drive moves the page by itself (a flight or the tour); put is where it last left the scroll.
  let size = '', place = null; // The size the page was last measured at, and the reader's place in it.
  const look = { x: 0, y: 0 };

  const film = new Film($('canvas'), rooms.slice(0, LAST).map(r => r.querySelector('img')), { redraw: () => wake(), progress: () => wake() });

  // ---- the big wheel: eight wedges to click, eight names to read
  const middle = i => (i - 1) * 45; // Degrees clockwise from the top. The windmill is at the top.
  const point = (deg, r) => [r * Math.sin(deg * Math.PI / 180), -r * Math.cos(deg * Math.PI / 180)].map(n => n.toFixed(2));
  $('wedges').innerHTML = rooms.slice(0, LAST).map((_, i) => {
    const a = middle(i) - 22, b = middle(i) + 22;
    return `<path data-i="${i}" d="M${point(a, 35)}L${point(a, 92.5)}A92.5 92.5 0 0 1 ${point(b, 92.5)}L${point(b, 35)}A35 35 0 0 0 ${point(a, 35)}Z"/>`;
  }).join('');
  $('slices').innerHTML = rooms.slice(0, LAST).map((r, i) => `<li data-i="${i}"><a href="#${r.id}">${r.dataset.name}</a></li>`).join('');
  const tags = [...$('slices').children], wedges = [...$('wedges').children];
  const glow = (i, on) => { wedges[i].classList.toggle('lit', on); tags[i].classList.toggle('lit', on); };
  [...tags, ...wedges].forEach(el => {
    const i = Number(el.dataset.i);
    for (const e of ['pointerenter', 'focusin']) el.addEventListener(e, () => glow(i, true));
    for (const e of ['pointerleave', 'focusout']) el.addEventListener(e, () => glow(i, false));
  });
  wedges.forEach((el, i) => el.addEventListener('click', () => go(i)));

  // ---- the little wheel and its list
  const turn = $('turn'), list = $('rooms'), dial = $('dial');
  list.innerHTML = rooms.map(r => `<li><a href="#${r.id}"><img alt="" width="96" height="60">${r.dataset.name}</a></li>`).join('');
  const openList = on => {
    list.hidden = !on; turn.setAttribute('aria-expanded', on);
    if (on) [...list.querySelectorAll('img')].forEach((img, i) => { img.src = i < LAST ? rooms[i].querySelector('img').currentSrc : 'media/dial.webp'; });
  };
  turn.addEventListener('click', () => openList(list.hidden));
  document.addEventListener('pointerdown', e => { if (!dial.contains(e.target)) openList(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !list.hidden) { openList(false); turn.focus(); } });

  // ---- moving
  const pageY = p => origin + p * seg;
  const read = () => clamp((scrollY - origin) / seg, 0, END);
  const roomAt = id => rooms.findIndex(r => r.id === id), park = i => (i === LAST ? LAST + ROLL : i);
  const stop = () => {
    if (!drive) return;
    drive = null;
    const button = $('stop'), held = document.activeElement === button, keys = held && button.matches(':focus-visible');
    if (held) button.blur();
    button.hidden = true;
    // Someone on the keyboard is handed the nearest thing that can take focus. For everyone else the page has it back.
    if (keys) (at > LAST - 0.35 ? [heads[LAST], heads[LAST - 1]] : [turn, heads[Math.round(at)]]).some(el => { el.focus({ preventScroll: true }); return document.activeElement === el; });
    wake();
  };

  function go(i) {
    openList(false);
    stop();
    heads[i].focus({ preventScroll: true });
    const from = read(), to = park(i), ms = clamp(700 + Math.abs(to - from) * 1300, 900, 7000);
    let t = 0;
    drive = dt => { t += dt * 1000 / ms; const e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2; if (t >= 1) { stop(); if (document.activeElement === document.body) heads[i].focus({ preventScroll: true }); return to; } return from + (to - from) * e; };
    put = scrollY;
    wake();
  }
  function tour() {
    let p = read(), pace = 0;
    if (p > LAST - 0.5) p = 0;
    $('stop').hidden = false; $('stop').focus({ preventScroll: true });
    put = scrollY;
    drive = dt => {
      const near = Math.abs(p - Math.round(p));
      const want = p >= LAST ? 1 / 5 : 1 / (6.5 + 9.5 * (1 - smooth(HOLD - 0.03, HOLD + 0.05, near))); // Slower where there is something to read.
      pace += (want - pace) * Math.min(1, dt * 1.6);
      p += pace * dt;
      if (p >= END - REST * 0.5) stop();
      return p;
    };
    wake();
  }
  $('play').addEventListener('click', tour);
  $('stop').addEventListener('click', stop);
  for (const e of ['wheel', 'touchmove']) addEventListener(e, stop, { passive: true });
  addEventListener('keydown', e => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key) && !(e.key === ' ' && e.target.closest?.('a, button, input'))) stop(); });

  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#"]');
    if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const id = link.getAttribute('href').slice(1), i = roomAt(id);
    stop();
    if (i < 0) return;
    e.preventDefault();
    mark(`#${id}`);
    go(i);
  });
  // A room typed into the address bar is flown to. Going Back is not: the browser returns to where the reader was.
  const mark = hash => { try { history.replaceState({ seen: true }, '', hash); } catch { /* A framed page may not be allowed to. */ } };
  addEventListener('hashchange', () => {
    if (history.state?.seen) return;
    mark();
    const i = roomAt(location.hash.slice(1));
    if (i >= 0) go(i);
  });
  // Tabbing to a button in a room that is out of sight brings that room into view.
  screen.addEventListener('focusin', e => {
    const i = rooms.findIndex(r => r.contains(e.target));
    if (i < 0 || heads.includes(e.target) || !e.target.matches(':focus-visible') || Math.abs(read() - park(i)) < HOLD) return;
    stop();
    scrollTo(0, pageY(park(i)));
  });

  // ---- one frame
  function render() {
    const p = Math.min(at, LAST), lastTrip = travel(p - (LAST - 1));
    film.look = look;
    film.draw(p);

    let dim = 0;
    words.forEach((w, i) => {
      if (i === LAST) return;
      const o = 1 - smooth(HOLD * 0.6, HOLD * 1.45, Math.abs(at - i));
      if (o > dim) { dim = o; shade.classList.toggle('right', rooms[i].classList.contains('right')); }
      w.style.opacity = o;
      w.style.transform = `translate3d(0, ${((at < i ? 1 : -1) * (1 - o) * 26).toFixed(1)}px, 0)`;
      rooms[i].classList.toggle('here', o > 0.5);
    });
    shade.style.opacity = dim;

    const cream = film.ready(LAST - 1) ? smooth(0.955, 1, lastTrip) : smooth(0.35, 0.85, lastTrip);
    wheel.style.opacity = cream;
    wheel.style.visibility = cream > 0 ? 'visible' : 'hidden';
    if (cream > 0) rollWheel(smooth(0, 1, (at - LAST) / ROLL));
    wheel.classList.toggle('here', at > LAST + ROLL * 0.6);

    $('face').style.transform = `rotate(${((1 - Math.min(at, LAST - 1)) * 45).toFixed(2)}deg)`;
    const name = rooms[Math.min(Math.round(at), LAST)].dataset.name;
    if (name !== shown) $('here').textContent = shown = name;

    const past = scrollY > origin + END * seg + 1;
    film.pause(past);
    dial.classList.toggle('away', past || (at > LAST - 0.35 && !drive));
    const sky = at > LAST - 0.64; // The camera has come out through the roof and the top of the picture is cream.
    top.classList.toggle('light', sky);
    screen.classList.toggle('sky', sky);
    top.classList.toggle('solid', past);
    top.classList.toggle('sign', at < (tall.matches ? 0.44 : 0.3));

    const i = Math.min(Math.floor(at + 0.5 * HOLD), LAST - 1), shot = film.shots[i];
    const waiting = !past && dim < 0.02 && shot.state === 'loading' && at < LAST; // Never on top of the words.
    load.hidden = !waiting;
    if (waiting) $('part').textContent = `${Math.min(99, Math.round(100 * shot.got / shot.bytes))}%`;
  }

  // The film ends on the wheel in the middle of the screen. From exactly there, it rolls to its resting place.
  function rollWheel(q) {
    const { w } = film, h = film.h - bar, isTall = tall.matches;
    const [pw, ph, cy, r] = isTall ? [1530, 2720, 0.44, 712.1] : [2720, 1530, 0.5, 678.2];
    const f = film.place(Math.min(at, LAST), pw, ph);
    const start = { x: f.x + f.w * 0.5, y: f.y + f.h * cy, r: r * f.w / pw };
    const head = top.offsetHeight, text = words[LAST].offsetHeight + 26, rest = {};
    if (isTall) { // The wheel above, the words below, and the pair of them set a little above the middle.
      rest.r = Math.min(w * 0.42, (h - head - text - 24) / 2);
      rest.x = w / 2;
      rest.y = head + rest.r + (h - head - text - rest.r * 2) * 0.4;
    } else {
      rest.r = Math.min(h * 0.41, w * 0.265, (h - head - 18) / 2);
      rest.x = w - rest.r - Math.max(w * 0.055, 24);
      rest.y = Math.max(h * 0.53, head + rest.r + 4);
    }
    const spin = isTall ? 90 : (rest.x - start.x) / rest.r * 180 / Math.PI;
    const mix = k => start[k] + (rest[k] - start[k]) * q;
    const now = { x: mix('x'), y: mix('y'), r: mix('r') };
    disc.style.transform = `translate(${(now.x - now.r).toFixed(2)}px, ${(now.y - now.r).toFixed(2)}px)`;
    disc.style.width = disc.style.height = `${(now.r * 2).toFixed(2)}px`;
    disc.style.setProperty('--spin', `${(spin * q).toFixed(3)}deg`);
    const o = smooth(0.55, 1, q);
    words[LAST].style.opacity = o;
    words[LAST].style.transform = `translate3d(0, ${((1 - o) * 26).toFixed(1)}px, 0)`;
    words[LAST].style.top = isTall ? `${(rest.y + rest.r + 26).toFixed(0)}px` : '';
    words[LAST].style.maxWidth = isTall ? '' : `${(rest.x - rest.r).toFixed(0)}px`;
    const names = smooth(0.8, 1, q);
    $('slices').hidden = rest.r < 126; // Too small for eight names. The little wheel's list has them.
    tags.forEach((tag, i) => {
      const a = (middle(i) + spin * q) * Math.PI / 180, d = now.r * (isTall && i % 4 === 3 ? 0.77 : 0.67); // Upright, the top and bottom names sit further out.
      tag.style.opacity = names;
      tag.style.transform = `translate(${(now.x + d * Math.sin(a)).toFixed(1)}px, ${(now.y - d * Math.cos(a)).toFixed(1)}px) translate(-50%, -50%)`;
    });
  }

  function tick(time) {
    raf = 0;
    const dt = clamp((time - before) / 1000, 0, 0.05), was = at;
    before = time;
    if (drive && Math.abs(scrollY - put) > 2) stop(); // Someone has moved the page: by scrollbar, by keyboard, by a link.
    if (drive) {
      target = at = clamp(drive(dt), 0, END);
      scrollTo(0, pageY(at));
      put = scrollY;
    } else {
      target = read();
      const gap = target - at;
      if (Math.abs(gap) > 2) at = target - Math.sign(gap) * 0.5; // After a jump, only the last stretch is played.
      at += (target - at) * (1 - Math.exp(-dt * 9));
      if (Math.abs(target - at) < 0.0004) at = target;
    }
    let drifting = false;
    for (const k of ['x', 'y']) {
      look[k] += (aim[k] - look[k]) * (1 - Math.exp(-dt * 4));
      if (Math.abs(aim[k] - look[k]) > 0.004) drifting = true; else look[k] = aim[k];
    }
    sound.turn(at - was);
    render();
    if (drive || at !== target || drifting) wake();
  }
  function wake() {
    if (raf) return;
    if (performance.now() - before > 100) before = performance.now() - 16;
    raf = requestAnimationFrame(tick);
  }

  // ---- the pointer leans the camera a touch
  const aim = { x: 0, y: 0 };
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    addEventListener('pointermove', e => {
      if (scrollY > origin + END * seg) return;
      aim.x = e.clientX / innerWidth * 2 - 1; aim.y = e.clientY / innerHeight * 2 - 1; wake();
    }, { passive: true });
  }

  // Remember the place, as a point in the film or a fraction of a section, so that it survives a new window size.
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
    put = scrollY; // So that a flight carries on through a turn of the phone.
    film.use(tall.matches ? 'tall' : 'wide');
    film.resize();
  }

  const button = $('sound');
  button.addEventListener('click', async () => {
    try { button.setAttribute('aria-pressed', await sound.toggle()); } catch { button.hidden = true; }
  });
  document.addEventListener('visibilitychange', () => sound.hush(document.hidden));
  for (const e of ['touchend', 'click']) addEventListener(e, () => film.wake(), { passive: true });
  addEventListener('scroll', () => { keep(); wake(); }, { passive: true });
  addEventListener('online', () => film.retry());
  new ResizeObserver(measure).observe(screen);
  box.style.setProperty('--length', END);
  const start = roomAt(location.hash.slice(1));
  film.at = Math.max(start, 0); // Load the clips around this room first.
  film.use(tall.matches ? 'tall' : 'wide');
  measure();
  if (start > 0) scrollTo(0, pageY(park(start)));
  mark();
  target = at = read();
  wake();
}
