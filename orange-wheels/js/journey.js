// Ties the scroll to the walk: the words at every stop, the quick-select bar and the tour.
import { Film, clamp, smooth } from './film.js';
import { STRIDE } from './media.js';
import { ICONS } from './icons.js';
import { Sound } from './sound.js';

const REST = 0.4;    // How long the page stays at the last stop before it moves on, in strides. Not on a touch screen.
const BRISK = 0.46;  // A brisk walk, in strides a second. Most rooms are one stride apart.
const OFF = 0.55, HALT = 0.75; // How long the camera takes to get up to speed, and to come to a halt, in seconds.
const PATIENCE = 1200, SAY = 350, LEAD = 40; // How long to wait for a part of the film, and when to say so, in ms. How many frames to have before going on.
const $ = id => document.getElementById(id);

export function journey() {
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // A phone-sized strip of a window, or a page zoomed in a long way: the words would not fit on one screen.
  const tiny = matchMedia('(min-height: 1px) and (max-height: 339px) and (max-width: 639px), (min-height: 1px) and (max-height: 319px) and (max-width: 699px), (min-height: 1px) and (max-height: 259px)');
  let width = innerWidth;
  // While the camera walks by itself, the page scrolls along. Not on a touch screen: phones scroll the page on their own
  // and stutter when a script does it too. There a swipe moves the camera and not the page, one room at a time, and the page
  // is put in its place when the walk ends. The film stands still meanwhile.
  const touch = matchMedia('(hover: none)').matches;
  calm.addEventListener('change', () => location.reload());
  // Only if it stays that way, and not for an address bar sliding in and out.
  const small = tiny.matches;
  tiny.addEventListener('change', () => {
    const before = width; // measure() will have noted the new one by then.
    setTimeout(() => { if (!calm.matches && tiny.matches !== small && (!touch || innerWidth !== before || self !== top)) location.reload(); }, 250);
  });
  if (calm.matches || tiny.matches) { root.classList.remove('soon'); return; } // The rooms stay a plain page of photographs.

  const box = $('film'), screen = $('screen'), shade = $('shade'), menu = $('top'), load = $('load');
  const rooms = [...screen.querySelectorAll('.room')], LAST = rooms.length - 1;
  const words = rooms.map(r => r.querySelector('.words')), heads = words.map(w => w.querySelector('h1, h2'));
  const after = [...document.querySelectorAll('main > section, footer')]; // Everything below the film.
  const tall = matchMedia('(max-aspect-ratio: 1/1)');
  const sound = new Sound();

  // Places are measured in strides from the entrance, so that a long stretch gets more scroll than a short one.
  // stops[i] is where room i is. The film counts in rooms: 2.5 is halfway from room 2 to room 3.
  const stops = STRIDE.reduce((list, s) => [...list, list.at(-1) + s], [0]), GOAL = stops[LAST], END = GOAL + (touch ? 0 : REST);
  const stretch = s => clamp(stops.findLastIndex(x => x <= s), 0, LAST - 1);
  const inRooms = s => { const i = stretch(s); return i + clamp((s - stops[i]) / STRIDE[i]); };
  const roomAt = id => rooms.findIndex(r => r.id === id);
  const nearest = s => stops.reduce((best, x, i) => (Math.abs(x - s) < Math.abs(stops[best] - s) ? i : best), 0);

  root.classList.add('film-on');
  // The picture underfoot loads first, then the film. The other pictures wait until the walk can start.
  const start = roomAt(location.hash.slice(1));
  rooms.forEach((r, i) => r.classList.toggle('later', i !== Math.max(start, 0)));
  root.classList.remove('soon');
  const begin = i => { if (rooms[i]?.classList.contains('later')) { rooms[i].classList.remove('later'); rooms[i].querySelector('img').loading = 'eager'; } };
  for (const h of heads) h.tabIndex = -1; // So that choosing a room can take the keyboard there too.

  let seg = 1, origin = 0, raf = 0, before = 0;
  let target = 0, at = 0, speed = 0; // target is where the page is scrolled to. at is where the camera is: it always walks there.
  let drive = null, put = 0;        // drive moves the page by itself (a walk or the tour); put is where it last left the scroll.
  let rush = false, bound = 0;      // Whether there is far to go or something to wait for, and the room a drive is heading for.
  let grip = null;                  // The finger that is moving the camera (see below).
  let pinch = false, pinned = false; // Whether there are two of them, or were just now, and whether the camera stayed put for it.
  let flung = false, hold = false;  // Whether a finger last moved the page itself, and whether that brought it back into the walk.
  let arrived = 0, joined = true;   // When a drive got there, and whether the camera is where the drive is.
  let waited = false, stuck;        // For a part of the film, in the last frame, and since when.
  let away = false;                 // Below the walk, where nobody can see the camera.
  let facing = 1, lastY = 0, idle = 0, touched = 0, finger = false; // What the reader's own scrolling was doing.
  let turned = -1e4, pushed = -1e4; // When the window last changed size, and when a glide last moved the page during a walk.
  let screenH = innerHeight, step = 44; // The height of the window and of one sign on the bar, in px.
  let size = '', place = null;      // The size the page was last measured at, and the reader's place in it.
  const look = { x: 0, y: 0 }, aim = { x: 0, y: 0 };

  const film = new Film({ canvas: $('canvas'), photo: $('photo') }, rooms.map(r => r.querySelector('picture img')), { redraw: () => wake(), progress: () => wake(), begin });

  // ---- the quick-select bar
  const list = $('rooms'), map = $('map'), dot = $('dot'), view = $('view');
  // A stop inside a room, such as the windmill in O-Town, belongs with that room.
  list.innerHTML = rooms.map((r, i) => {
    const { name, spot } = r.dataset;
    return `<li${rooms[i + 1]?.dataset.spot ? ' class="pair"' : ''}><a href="#${r.id}">${ICONS[r.id]}<span class="name">${spot ? `${name} ${spot.toLowerCase()}` : name}</span></a></li>`;
  }).join('');
  const links = [...list.querySelectorAll('a')], names = links.map(a => a.textContent), leave = $('past');
  map.style.setProperty('--n', rooms.length);

  // ---- moving
  const pageY = s => origin + s * seg;
  const read = () => clamp((scrollY - origin) / seg, 0, END);
  const zoomed = () => touch && (pinch || visualViewport?.scale > 1.01) && scrollY <= pageY(END) + 1; // The page shifts a little then. The camera does not.
  const here = () => (drive || grip?.ours || hold || zoomed() ? target : read());
  // moved: the reader has put the page somewhere else already.
  const stop = moved => {
    clearTimeout(idle);
    if (!drive) return;
    drive = null;
    if (touch && !moved) { scrollTo(0, pageY(target)); lastY = scrollY; }
    const button = $('stop'), held = document.activeElement === button, keys = held && button.matches(':focus-visible');
    if (held) button.blur();
    button.hidden = true;
    // Someone on the keyboard is handed the nearest thing that can take focus. For everyone else the page has it back.
    if (keys) [links[nearest(at)], heads[nearest(at)], heads[LAST]].some(el => { el.focus({ preventScroll: true }); return document.activeElement === el; });
    wake();
  };

  // Walk to a room, through everything on the way. The further it is, the faster the walk. It takes over whatever speed the
  // camera has, and gets to full speed and to a halt smoothly: no jolt at either end, and no dawdling over the last bit.
  // haste: the reader has asked again.
  function walk(i, haste = 1) {
    const from = at, way = Math.sign(stops[i] - from) || 1, far = Math.abs(stops[i] - from), now = clamp(speed * way, -1.7, 1.7);
    let top = clamp(far / 3.2 * haste, BRISK * haste, 1.7), up = OFF, down = HALT, level = (far - (now + top) / 2 * up - top / 2 * down) / top;
    if (level < 0) { // Too short to reach full speed.
      level = 0; top = (far - now * up / 2) / ((up + down) / 2);
      if (top < now) { up = 0; top = Math.max(now, 0.02); down = 2 * far / top; } // Nearly there: only slow down.
    }
    const ease = (v, w, T, t) => v * t + (w - v) * T * ((t / T) ** 3 - (t / T) ** 4 / 2); // The way covered while going from speed v to w.
    let t = 0;
    drive = dt => {
      t += dt;
      const a = Math.min(t, up), b = clamp(t - up, 0, level), c = clamp(t - up - level, 0, down);
      const p = (up && ease(now, top, up, a)) + top * b + ease(top, 0, down, c);
      return t >= up + level + down ? { p: stops[i], done: true } : { p: from + way * Math.min(p, far) };
    };
    drive.again = () => walk(i, haste);
    rush = Math.abs(i - inRooms(from)) > 1.2; bound = i; arrived = 0; joined = true;
    if (touch && scrollY > pageY(END)) scrollTo(0, pageY(END)); // The page stays put meanwhile, so all of the film must be in view.
    put = scrollY;
    wake();
  }
  function go(i) {
    stop();
    hold = flung = false; // A tap below the walk is no fling: the jump that follows is ours.
    heads[i].focus({ preventScroll: true });
    if (away) scrollTo(0, pageY(stops[i])); // From further down the page there is nothing to walk past.
    else walk(i);
  }
  function tour() {
    stop();
    let p = at, pace = speed;
    bound = LAST; arrived = 0;
    if (p > stops[LAST - 1] + 0.5) p = 0;
    joined = p === at;
    $('stop').hidden = false; $('stop').focus({ preventScroll: true });
    drive = dt => {
      const off = Math.abs(p - stops[nearest(p)]);
      pace += (0.042 + 0.3 * smooth(0.06, 0.22, off) - pace) * Math.min(1, dt * 1.8); // Slower where there is something to read.
      p += pace * dt;
      return p >= GOAL ? { p: GOAL, done: true } : { p };
    };
    put = scrollY;
    wake();
  }
  $('play').addEventListener('click', tour);
  $('stop').addEventListener('click', () => { touched = 0; stop(); });

  // Let go of the scroll between two rooms and the walk carries on to the next one by itself.
  // hand: it was a finger that let go. A key or a wheel may only be pausing.
  function carryOn(hand) {
    const s = read(), i = stretch(s);
    if (drive || finger || performance.now() - touched > 2500 || s <= 0 || s >= GOAL) { wake(); return; }
    const close = nearest(s), off = Math.abs(s - stops[close]), next = facing > 0 ? i + 1 : i;
    if (off <= 0.0005) return;
    if (off < 0.03 && Math.abs(speed) < 0.1) { if (hand) walk(close); else wake(); }
    else if (speed * facing > 0.2 && Math.abs(stops[next] - at) < 0.05 && rooms[next + facing]) walk(next + facing); // No room to halt there.
    else walk(next);
  }
  const hand = () => { touched = performance.now(); stop(); };
  addEventListener('wheel', hand, { passive: true });
  addEventListener('keydown', e => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key) && !(e.key === ' ' && e.target.closest?.('a, button, input'))) hand(); });
  const later = () => { clearTimeout(idle); idle = setTimeout(settled, touch ? 100 : 170); };
  // The page has come to rest.
  const settled = () => {
    if (finger) return;
    const finished = flung || pinch;
    flung = pinch = false;
    if (zoomed()) return;
    const home = hold ? END : pinned && !drive && scrollY <= pageY(END) + 1 ? target : null;
    hold = pinned = false;
    if (home !== null) { scrollTo(0, pageY(home)); lastY = scrollY; wake(); }
    carryOn(finished); // Two fingers may have ended the tour between two rooms.
  };
  addEventListener('touchstart', e => {
    finger = film.finger = true;
    pinch ||= e.touches.length > 1;
    if (!touch) hand();
    else if (scrollY > pageY(END) + 1) flung = true;
    else if (!e.target.closest?.('#stop, #links')) grasp(e);
  }, { passive: true });
  addEventListener('touchmove', e => { if (!touch) hand(); else if (!grip) flung = true; }, { passive: true });
  for (const type of ['touchend', 'touchcancel']) addEventListener(type, e => {
    finger = film.finger = e.touches.length > 0;
    if (finger) return;
    touched = performance.now();
    if (grip) release(e.timeStamp, type === 'touchcancel'); else later();
  }, { passive: true });

  // On a touch screen a swipe never scrolls the page during the walk. It moves the camera, which cannot fall behind it, and
  // letting go sends it on to the next room. However hard or often the swipes come, the walk is at most one room ahead of
  // the one the camera is about to reach, so that nothing is ever left to run off with it afterwards.
  function grasp(e) {
    if (e.touches.length !== 1 || visualViewport?.scale > 1.01) { if (grip?.ours) release(e.timeStamp, true); grip = null; return; } // The page is being zoomed.
    // Coming back from below, or as good as there: the page takes its place at the last room now, so that it can go on from it.
    if (hold || (drive && bound === LAST && at > GOAL - 0.04)) { hold = false; at = target = END; speed = 0; stop(); scrollTo(0, pageY(END)); lastY = scrollY; }
    const { clientX: x, clientY: y } = e.touches[0], walking = Boolean(drive) && $('stop').hidden;
    grip = { x, y, last: y, time: e.timeStamp, pace: 0, ours: false, walking, bound, way: Math.sign(stops[bound] - at) };
    if (drive && !walking) { stop(); grip.ended = true; } // The tour ends at a touch.
  }
  const drag = e => {
    if (!grip) return;
    const { clientX: x, clientY: y } = e.touches[0], up = grip.y - y;
    if (!grip.ours) {
      if (up === 0 && x === grip.x) return;
      // Sideways, or on from the last room or out of the first: that is for the page.
      if (Math.abs(x - grip.x) > Math.abs(up) || (up > 0 ? !drive && scrollY > pageY(END) - 2 : at <= 0.02) || !e.cancelable) { if (grip.ended) later(); flung = true; grip = null; return; }
      const pace = speed;
      stop(true);
      speed = pace;
      Object.assign(grip, { ours: true, from: at, y, edge: y, dir: Math.sign(up) || 1 });
      target = at;
    }
    e.preventDefault();
    const gone = Math.max(1, e.timeStamp - grip.time);
    grip.pace += ((grip.last - y) / seg / gone * 1000 - grip.pace) * Math.min(1, gone / 40);
    grip.last = y; grip.time = e.timeStamp;
    // Which way it is going: it has turned round once it is a little way back from the furthest it went, however slowly.
    if ((grip.edge - y) * grip.dir > 0) grip.edge = y; else if (Math.abs(grip.edge - y) > 12) { grip.dir *= -1; grip.edge = y; }
    target = clamp(grip.from + (grip.y - y) / seg, 0, GOAL);
    wake();
  };
  if (touch) for (const el of [screen, map, menu]) el.addEventListener('touchmove', drag, { passive: false });
  // off: the swipe was broken off, by a second finger or by the phone. That is no wish to go anywhere.
  function release(time, off) {
    const { ours, from, walking, bound: heading, way, ended, dir } = grip, pace = time - grip.time > 90 ? 0 : grip.pace; // Held still before letting go.
    grip = null;
    if (!ours) { if (ended) carryOn(true); return; } // A tap.
    if (off || (Math.abs(target - from) < 0.04 && Math.abs(pace) < 0.3)) { // Or hardly a swipe.
      const i = walking ? heading : nearest(from);
      if (walking || Math.abs(at - stops[i]) > 0.002) walk(i); else { target = at; wake(); }
      return;
    }
    const next = dir > 0 ? stops.findIndex(s => s > at + 0.02) : stops.findLastIndex(s => s < at - 0.02);
    if (next < 0) { walk(dir > 0 ? LAST : 0); return; }
    // Already on the way: a swipe asks for the room after the next one, or for more speed if the walk goes further anyway.
    // The finger may have pushed the camera past the room it was on its way to. That one is behind it now.
    const beyond = (heading - next) * dir;
    if (walking && dir === way) walk(clamp(beyond === 0 ? next + dir : beyond > 0 ? heading : next, 0, LAST), 1.7);
    else walk(next);
  }

  let seen = 0; // When the page last moved.
  addEventListener('scroll', () => {
    if (scrollY !== lastY && !drive) {
      facing = Math.sign(scrollY - lastY);
      // Coming back up from the sections below, a glide would run on through the walk. It ends at the last room.
      if (touch && flung && lastY >= pageY(END) - 1 && scrollY < pageY(END) - 1) hold = true;
      later();
    }
    seen = performance.now();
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
    if (i < 0 || heads.includes(e.target) || !e.target.matches(':focus-visible') || Math.abs(here() - stops[i]) < 0.1) return;
    stop();
    walk(i, 2.5); // Briskly: whoever tabs is waiting to see where they are.
  });

  // So does a word found by searching the page.
  document.addEventListener('selectionchange', () => {
    const words = getSelection(), i = words.isCollapsed ? -1 : rooms.findIndex(r => r.contains(words.anchorNode));
    if (i >= 0 && !rooms[i].classList.contains('here') && Math.abs((drive ? at : read()) - stops[i]) > 0.1) { stop(); walk(i); }
  });

  // ---- one frame
  // The page is read once, first, and only what has changed is written, so that the browser never has to lay it out twice.
  const written = new Map();
  const write = (key, value, put) => { if (written.get(key) !== value) { written.set(key, value); put(value); } };
  const flag = (el, name, on) => write(`${el.id} ${name}`, on, () => el.classList.toggle(name, on));

  function render(y, rest) {
    const p = inRooms(at);
    film.draw(p, rest, !speed);
    write('view', `translate3d(${(-look.x * 0.8).toFixed(3)}%, ${(-look.y * 0.8).toFixed(3)}%, 0) scale(1.02)`, v => { view.style.transform = v; });

    let dim = 0, room = null;
    words.forEach((w, i) => {
      const o = 1 - smooth(0.1, 0.25, Math.abs(Math.min(at, GOAL) - stops[i]));
      if (o > dim) { dim = o; room = rooms[i]; }
      write(`words ${i}`, o && `${o.toFixed(3)} ${((at < stops[i] ? 1 : -1) * (1 - o) * 26).toFixed(1)}`, v => { const [opacity, shift] = String(v).split(' '); w.style.opacity = opacity; w.style.transform = `translate3d(0, ${shift ?? 0}px, 0)`; });
      flag(rooms[i], 'here', o > 0.5);
    });
    if (room) { flag(shade, 'right', room.classList.contains('right')); write('shade room', room.id, id => { shade.dataset.room = id; }); }
    write('shade', dim.toFixed(3), v => { shade.style.opacity = v; });

    write('dot', `translate3d(0, ${(p * step).toFixed(1)}px, 0)`, v => { dot.style.transform = v; });
    write('name', Math.round(p), n => { $('here').textContent = names[n]; links.forEach((a, i) => (i === n ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'))); });
    write('to', drive && $('stop').hidden ? bound : -1, n => links.forEach((a, i) => a.classList.toggle('to', i === n)));

    const past = y > origin + END * seg + 1;
    film.pause(past && at === target); // Not while the camera still has some way to go.
    flag(map, 'away', past); flag(leave, 'away', past || at > GOAL - 0.5); // At the last stop the way on is there anyway.
    flag(menu, 'light', past);
    flag(menu, 'solid', past);
    flag(menu, 'sign', p < (tall.matches ? 0.22 : 0.16));

    const waiting = held() && performance.now() - stuck > SAY;
    write('load', !waiting, v => { load.hidden = v; });
    if (waiting) write('part', film.percent(p), v => { $('part').textContent = v; });
  }
  // The camera waits, for a moment, for a part of the walk that has not arrived yet, and then until there is enough of it to
  // go on for a while. If it takes too long, the walk goes on without: one photograph gives way to the next.
  const ahead = () => inRooms(clamp(at + Math.sign((drive ? stops[bound] : target) - at) * 0.002, 0, GOAL));
  let wished = -1e9; // When somebody last wanted to go on.
  const held = () => {
    const moving = drive ? at !== stops[bound] : Math.abs(target - at) > 0.01, way = Math.sign((drive ? stops[bound] : target) - at);
    if (!moving) return false; // Between two swipes. The patience goes on where it was, or swiping would make it slower.
    if (film.canWalk(ahead(), stuck && way > 0 ? LEAD : 0)) { stuck = undefined; return false; }
    const now = performance.now(); if (now - wished > 1500) stuck = undefined; wished = now;
    if (!stuck) { stuck = now; setTimeout(wake, SAY + 20); setTimeout(wake, PATIENCE + 20); }
    return performance.now() - stuck < PATIENCE;
  };
  // At rest, the camera stands where the film has a whole frame.
  const settle = s => { const i = stretch(s); return s >= GOAL ? s : stops[i] + (film.settle(inRooms(s)) - i) * STRIDE[i]; };

  function tick(time) {
    raf = 0;
    const dt = clamp((time - before) / 1000, 0, 0.05), was = at;
    let y = scrollY;
    before = time;
    // Has someone moved the page: by scrollbar, by keyboard, by a link? On a phone it may just as well be the end of a
    // glide, or the page settling after the phone was turned. Then the walk goes on.
    const nudge = y - put, harmless = touch ? Math.abs(nudge) <= 14 || time - turned < 1200 || (nudge > 0 && y < pageY(END)) : Math.abs(nudge) <= 2;
    if (drive && nudge) { if (harmless) { put = y; pushed = time; } else stop(true); }
    const wait = held();
    if (drive && waited && !wait) drive.again?.(); // From a standstill.
    waited = wait;
    if (drive) {
      if (!wait) { // The page waits with the camera.
        const { p, done } = drive(dt);
        target = clamp(p, 0, END);
        if (!touch) { scrollTo(0, pageY(target)); put = y = scrollY; }
        else place = { p: target };
        if (done) arrived ||= time;
        // On a phone the page catches up once the picture has come to rest, and once a glide that outlasts the walk is over:
        // it would carry the page on past the stop.
        if (done && joined && (!touch || (!finger && time - Math.max(arrived, pushed) > 120))) { touched = 0; at = target; stop(); y = scrollY; }
      }
    } else if (hold) target = END;
    else if (zoomed()) pinned = true;
    else if (!grip?.ours) {
      target = clamp((y - origin) / seg, 0, END);
      const stop = stops[nearest(target)]; // The page can only be put to whole pixels. The stop is meant exactly.
      if (Math.abs(target - stop) * seg < 1) target = stop;
      if (time - seen > 90 && !finger) target = settle(target);
    }

    // The camera never cuts ahead: however far the page has jumped, it walks the whole way, faster the further it is behind.
    const gap = target - at, far = Math.abs(gap);
    // Unless nobody can see it: below the walk, or coming back up from there by a link.
    const below = y > origin + END * seg + screenH - 110;
    if (below || (away && target < GOAL && !grip)) { at = target; joined = true; }
    else if (!wait && dt) {
      if (drive && joined) at = target;
      else { // It follows as if on a soft spring, so that it never starts or stops with a jolt.
        const give = 0.13, k = 2 * dt / give, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k), most = (0.5 + far * 0.8) * give;
        const d = clamp(-gap, -most, most), step = (d + (speed + 2 / give * d) * dt) * e - d;
        at = Math.abs(step) >= far && step * gap > 0 ? target : at + step;
        if (drive && Math.abs(target - at) < 0.0006 && Math.abs(speed) < 0.05) joined = true;
      }
    }
    if (Math.abs(target - at) < 0.0004 && Math.abs(speed) < 0.05) at = target;
    away = below || (at === target && y > origin + END * seg + 1);
    speed = at === target && !drive ? 0 : dt ? (at - was) / dt : speed;
    rush = Boolean(drive || at !== target) && (rush || wait || far > 1.2);
    film.hurry(!rush ? null : drive ? bound : gap > 0 ? Math.ceil(inRooms(target)) : Math.floor(inRooms(target)));

    let drifting = false;
    for (const k of ['x', 'y']) {
      look[k] += (aim[k] - look[k]) * (1 - Math.exp(-dt * 4));
      if (Math.abs(aim[k] - look[k]) > 0.004) drifting = true; else look[k] = aim[k];
    }
    if (Math.abs(at - was) < 0.5) sound.walk(Math.abs(at - was));
    // Standing at a stop, the film gives way to the full-size photograph it was made from.
    const stopAt = nearest(Math.min(at, GOAL)), still = Math.abs(at - stops[stopAt]) < 0.004 || at >= GOAL;
    render(y, still && Math.abs(speed) < 0.02 ? stopAt : -1);
    if (((drive || at !== target) && !wait) || drifting || speed) wake(); // Waiting, the next bit of the download wakes it.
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
    const p = here();
    if (p < END) { place = { p }; return; }
    const el = after.findLast(s => s.getBoundingClientRect().top <= 90) ?? after[0], r = el.getBoundingClientRect();
    place = { el, part: (90 - r.top) / r.height };
  }
  function measure() {
    const moved = size && sized() !== size;
    origin = box.getBoundingClientRect().top + scrollY;
    const length = (box.offsetHeight - screen.offsetHeight) / END;
    if (!(length > 0)) { if (size) size = 'hidden'; return; } // Not on show, as in a hidden frame.
    seg = length;
    size = sized();
    width = innerWidth; screenH = innerHeight;
    step = links[0].offsetHeight || step;
    if (moved && place?.el) { const r = place.el.getBoundingClientRect(); scrollTo(0, scrollY + r.top + place.part * r.height - 90); }
    else if (moved && place) scrollTo(0, pageY(place.p));
    if (moved) touched = 0;
    put = scrollY; // So that a walk carries on through a turn of the phone.
    film.use(tall.matches ? 'tall' : 'wide');
    film.fit(screen.offsetWidth, screen.offsetHeight);
    wake();
  }

  const button = $('sound');
  button.addEventListener('click', async () => {
    try { button.setAttribute('aria-pressed', await sound.toggle()); } catch { button.hidden = true; }
  });
  document.addEventListener('visibilitychange', () => sound.hush(document.hidden).then(on => button.setAttribute('aria-pressed', on)));
  addEventListener('online', () => film.retry());
  // Back from another page: whoever left in the middle of the tour finds themselves between two rooms.
  addEventListener('pageshow', () => setTimeout(() => { if (!drive && !finger && !away) { touched = performance.now(); carryOn(true); } }, 500));
  new ResizeObserver(measure).observe(screen);
  addEventListener('resize', () => { turned = performance.now(); });
  box.style.setProperty('--length', END);
  film.at = Math.max(start, 0); // Load the walk around this room first.
  film.use(tall.matches ? 'tall' : 'wide');
  measure();
  if (start > 0) scrollTo(0, pageY(stops[start]));
  mark();
  target = at = read();
  wake();
}
