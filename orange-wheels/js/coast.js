// The map of the branches: a model of the country with a wheel for every branch, which turns while the branch is open. The camera
// flies between four pictures: the whole country, the coast, Abu Dhabi, and Dubai with Sharjah. All of them were made over the same
// outline, so a place on the globe has a place in each picture. That sum is camera(), below.
import { t, many } from './say.js';
import { status, hoursOn, today, sayOpen } from './hours.js';
import { el, myBranch } from './form.js';
import { lead, others } from './maps.js';

const ROOT = import.meta.url.replace(/js\/[^/]*$/, ''), F = 1 / Math.tan(13 * Math.PI / 180);
// at: what the camera looks at. wide: how many kilometres are in the picture there. pitch: how steeply it looks down, in degrees. Not to be changed without making new pictures.
const VIEWS = {
  wide: { ratio: 16 / 9, all: { ratio: 21 / 9, at: [24.16, 54.62], wide: 971.25, pitch: 60 }, coast: { at: [24.830, 55.02], wide: 215 }, 'abu-dhabi': { at: [24.452, 54.520], wide: 47 }, dubai: { at: [25.165, 55.320], wide: 62 } },
  tall: { ratio: 4 / 5, all: { at: [24.28, 53.98], wide: 555, pitch: 60 }, coast: { at: [24.850, 54.93], wide: 150 }, 'abu-dhabi': { at: [24.470, 54.475], wide: 38 }, dubai: { at: [25.175, 55.285], wide: 46 } },
};
const NEAR = { 'abu-dhabi': 'abu-dhabi', dubai: 'dubai', sharjah: 'dubai', ajman: 'dubai' }; // Which picture shows a city best.
const LAYERS = ['all', 'coast', 'abu-dhabi', 'dubai'];
// The country is a wider picture than the others (ratio), so that it is there from top to bottom on a low, wide screen as well.

// From far away Dubai and Sharjah are almost one place. So the big wheels stand on sticks. How far off the middle of the wheel is, as a
// part of the picture's height. They keep clear of the small islands, which have to stay in sight: ISLES.
const STICKS = { wide: { 'abu-dhabi': [-0.128, -0.055], dubai: [-0.174, -0.130], sharjah: [0.127, -0.057] }, tall: { 'abu-dhabi': [-0.119, -0.149], dubai: [-0.122, -0.172], sharjah: [0.064, -0.083] } };
const ISLES = [[25.87, 55.03], [26.255, 55.285], [26.235, 55.135], [25.232, 54.222], [25.15, 52.87], [24.875, 53.076], [24.51, 52.31]]; // Abu Musa, Greater Tunb, Lesser Tunb, Sir Abu Nu'ayr, Das, Zirku, Dalma.
// Names of areas, so that people see where a branch is. They step aside for the branches.
const AREAS = { dubai: [['Jumeirah', 25.187, 55.227], ['Downtown', 25.187, 55.270], ['Deira', 25.272, 55.332], ['Al Barsha', 25.106, 55.205], ['Dubailand', 25.043, 55.318], ['Mirdif', 25.222, 55.421], ['Al Quoz', 25.145, 55.240], ['Arabian Ranches', 25.047, 55.262], ['Al Majaz', 25.330, 55.390], ['Muwaileh', 25.283, 55.468], ['Dubai Marina', 25.086, 55.146], ['Al Qusais', 25.286, 55.382], ['Al Warqa', 25.172, 55.414], ['Jumeirah Village Circle', 25.044, 55.206]],
  'abu-dhabi': [['Saadiyat Island', 24.548, 54.436], ['Yas Island', 24.493, 54.602], ['Al Reem Island', 24.503, 54.418], ['Khalifa City', 24.412, 54.582], ['Corniche', 24.492, 54.350], ['Al Bateen', 24.447, 54.346], ['Mussafah', 24.360, 54.510], ['Masdar City', 24.428, 54.630], ['Al Khalidiyah', 24.461, 54.338], ['Al Raha Beach', 24.436, 54.562]] };
const km = ([lat, lon]) => [(lon - 54.9) * 100.9, (lat - 24.9) * 110.8];
const apart = (a, b) => { const [x, y] = km(a), [u, v] = km(b); return Math.hypot((x - u) * Math.cos((a[0] + b[0]) / 2 * Math.PI / 180) / Math.cos(24.9 * Math.PI / 180), y - v); };
function camera(shape, view) { // From a place to where it is in the picture: 0 to 1 from the left, and from the top.
  const V = VIEWS[shape], R = V[view].ratio ?? V.ratio, c = km(V[view].at), D = V[view].wide / 2 / R * F, PITCH = (V[view].pitch ?? 54) * Math.PI / 180;
  return spot => { const [x, y] = km(spot), deep = D + (y - c[1]) * Math.cos(PITCH); return [0.5 + (x - c[0]) / deep * F / R / 2, 0.5 - (y - c[1]) * Math.sin(PITCH) / deep * F / 2]; };
}
const mix = (a, b, u) => a + (b - a) * u, soft = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, hold = (x, a, b) => (a > b ? 0.5 : Math.min(b, Math.max(a, x)));
const SPOKES = 'M33.5 28.3L33.3 10.0A22 22 0 0 1 46.6 15.5ZM35.7 30.5L48.5 17.4A22 22 0 0 1 54.0 30.7ZM35.7 33.5L54.0 33.3A22 22 0 0 1 48.5 46.6ZM33.5 35.7L46.6 48.5A22 22 0 0 1 33.3 54.0ZM30.5 35.7L30.7 54.0A22 22 0 0 1 17.4 48.5ZM28.3 33.5L15.5 46.6A22 22 0 0 1 10.0 33.3ZM28.3 30.5L10.0 30.7A22 22 0 0 1 15.5 17.4ZM30.5 28.3L17.4 15.5A22 22 0 0 1 30.7 10.0Z';
const wheel = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 64 64'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<circle class="rim" cx="32" cy="32" r="31"/><circle class="face" cx="32" cy="32" r="25.5"/><path class="spokes" d="${SPOKES}"/>`; return s; };

// rows: [{ b, city }] as in the list. choose(city): the filter above the map was used, or should be. Gives back { filter, tick }, or
// nothing when there is nothing to show on a map.
export function coast(root, rows, choose) {
  const all = rows.filter(r => r.b.spot?.length === 2 && !r.b.closed); if (!root || !all.length) return null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), stage = root.querySelector('.stage'), land = el('div', { className: 'land' }), marks = el('div', { className: 'marks' });
  stage.setAttribute('role', 'group'); stage.setAttribute('aria-label', t('Map of the branches')); const out = el('button', { type: 'button', className: 'out', hidden: true, textContent: 'Whole country' }); out.addEventListener('click', () => { pick(null); choose('all'); fly('all'); goTo(towns[0].hub); }); stage.append(land, marks, out);
  let shape = '', pics = {}, W = 0, H = 0, w = 0, h = 0, at = null, flight = 0, want = 'all', chosen = null, seen = false, goal = null;

  // ---- the cards
  const side = root.querySelector('.side-card'), hint = el('p', { className: 'hint' }), near = el('button', { type: 'button', className: 'btn', textContent: 'Nearest to me' }), found = el('p', { className: 'found', role: 'status' }), cards = el('ul', { className: 'cards', tabIndex: -1 });
  const intro = el('div', { className: 'intro' }, hint, navigator.geolocation && near, found); side.append(intro, cards); cards.setAttribute('aria-label', t('Branches'));
  const sells = 'passes' in root.dataset;
  for (const r of all) {
    const link = document.querySelector(`#list [data-id="${r.b.id}"] a`), go = lead(el('a', { className: 'btn', textContent: 'Directions' }), r.b); go.addEventListener('click', () => myBranch(r.b.id));
    r.state = el('p', { className: 'now' }); r.hours = el('p', { className: 'times' }); r.far = el('p', { className: 'far', hidden: true });
    r.card = el('li', { className: 'card' }, el('fold' in root.dataset ? 'h3' : 'h2', {}, el('a', { href: link?.href ?? '#', textContent: r.b.name })), el('p', { className: 'where', textContent: r.b.where }), r.state, r.hours, r.far, el('p', { className: 'acts' }, go, sells && r.b.passes !== false && el('a', { className: 'btn plain', href: `${ROOT}${document.documentElement.lang === 'ar' ? 'ar/' : ''}passes/${/index\.html/.test(link?.href ?? '') ? 'index.html' : ''}#${r.b.id}`, textContent: 'Buy a play pass' })), others(r.b));
    r.card.dataset.e = 'BRANCHES/' + r.b.id;
    r.pin = el('button', { type: 'button', className: 'spot' }, wheel(), el('span', { className: 'tag', textContent: r.b.name })); r.pin.addEventListener('click', () => pick(r, true)); marks.append(r.pin); cards.append(r.card);
  }
  const towns = [...new Set(all.map(r => r.city))].map(city => { // From far away, one big wheel stands for a whole city.
    const of = all.filter(r => r.city === city), stick = el('i', { className: 'stick' }), hub = el('button', { type: 'button', className: 'hub' }, stick, wheel(), el('b', { textContent: String(of.length) }), el('span', { className: 'tag', textContent: of[0].b.city })); hub.addEventListener('click', () => { choose(city); fly(city); goTo((of.find(r => r.open) ?? of[0]).pin); if (of.length === 1) pick(of[0]); });
    marks.append(hub); return { city, of, hub, stick, spot: [0, 1].map(i => of.reduce((n, r) => n + r.b.spot[i], 0) / of.length) };
  });

  const names = Object.entries(AREAS).flatMap(([v, l]) => l.map(([name, ...spot]) => { const mark = el('span', { className: 'area', textContent: name }); mark.setAttribute('aria-hidden', 'true'); marks.prepend(mark); return { mark, v, spot }; }));

  // ---- the pictures
  function measure() {
    const box = stage.getBoundingClientRect(); if (!box.width) return false; const was = shape; W = box.width; H = box.height; shape = W / H < 1.1 ? 'tall' : 'wide';
    const ratio = VIEWS[shape].all.ratio ?? VIEWS[shape].ratio; w = Math.max(W, H * ratio); h = w / ratio;
    if (was !== shape) { land.replaceChildren(); pics = {}; for (const v of LAYERS) { const img = el('img', { alt: '', decoding: 'async', draggable: false }); pics[v] = { img, to: camera(shape, v), ratio: VIEWS[shape][v].ratio ?? VIEWS[shape].ratio, zoom: VIEWS[shape].all.wide / VIEWS[shape][v].wide, ready: false }; img.addEventListener('load', () => { pics[v]?.img === img && (pics[v].ready = true); draw(); }); land.append(img); } for (const v of LAYERS.slice(1)) pics[v].mid = pics.all.to(VIEWS[shape][v].at); if (seen) load(); }
    for (const v in pics) { const p = pics[v]; p.h = w / p.ratio; p.rest = p.zoom * Math.max(W, H * p.ratio) / w; Object.assign(p.img.style, { width: w + 'px', height: p.h + 'px' }); } // rest: how close the camera is when this picture just fills the stage.
    for (const c of towns) { const [x, y] = (STICKS[shape][c.city] ?? [0, -0.12]).map(n => n * h), r = c.hub.offsetWidth / 2, long = Math.hypot(x, y) - r; c.off = [x, y + r + 10]; c.stick.style.height = Math.max(0, long - 4) + 'px'; c.stick.style.rotate = Math.atan2(x, -y) + 'rad'; c.stick.style.transformOrigin = `50% ${-r - 4}px`; c.stick.style.top = r * 2 + 4 + 'px'; }
    sides(); return true;
  }
  const load = () => { const get = v => { if (!pics[v].img.src) pics[v].img.src = `${ROOT}media/coast/${shape}-${v}.webp`; }; get('all'); const more = () => LAYERS.slice(1).forEach(get); if (pics.all.ready || want !== 'all') more(); else { pics.all.img.addEventListener('load', more, { once: true }); pics.all.img.addEventListener('error', more, { once: true }); } };
  // Where the camera has to be: x and y in the picture of the whole coast, and how close.
  function aim(city, r) {
    const v = NEAR[city]; if (!v || !pics[v].mid) { const high = H / h / 2; return { x: 0.5, y: mix(high, 1 - high, 0.1), zoom: 1 }; } // If it does not all fit, the north stays: that is where the islands are.
    const p = pics[v], few = all.filter(q => q.city === city), spots = r ? [r.b.spot] : few.map(q => q.b.spot), k = r ? (shape === 'tall' ? 1.25 : 1.18) : few.length === 1 ? 1.5 : 1;
    const c = spots.map(p.to).reduce((a, q) => [a[0] + q[0] / spots.length, a[1] + q[1] / spots.length], [0, 0]), close = p.rest / p.zoom * k, wide = W / w / 2 / close, high = H / p.h / 2 / close, pull = r || few.length === 1 ? 1 : 0;
    const x = hold(mix(0.5, c[0] + (r && shape === 'wide' && W > 700 ? 0.13 * W / w / close : 0), pull), wide, 1 - wide), y = hold(mix(0.5, c[1], pull), high, 1 - high); return { x: p.mid[0] + (x - 0.5) / p.zoom, y: p.mid[1] + (y - 0.5) * p.h / h / p.zoom, zoom: p.rest * k };
  }
  const onAll = ([x, y]) => [W / 2 + (x - at.x) * w * at.zoom, H / 2 + (y - at.y) * h * at.zoom];
  function draw() {
    if (!at || !W) return; const show = {}; let under = '';
    for (const v in pics) {
      const p = pics[v], near = v === 'all' ? 1 : p.ready ? soft(p.rest * 0.36, p.rest * 0.78, at.zoom) * soft(0.62, 0.42, Math.max(Math.abs(p.mid[0] - at.x), Math.abs(p.mid[1] - at.y)) * p.zoom) : 0, size = at.zoom / p.zoom, c = onAll(v === 'all' ? [0.5, 0.5] : p.mid);
      if (near === 1 && c[0] - w * size / 2 <= 0 && c[0] + w * size / 2 >= W && c[1] - p.h * size / 2 <= 0 && c[1] + p.h * size / 2 >= H) under = v; // Whatever lies under a picture that fills the stage need not be drawn.
      show[v] = near; p.img.style.opacity = near; p.img.style.transform = `translate(${c[0] - w * size / 2}px, ${c[1] - p.h * size / 2}px) scale(${size})`;
    }
    let covered = Boolean(under); for (const v in pics) { if (v === under) covered = false; pics[v].img.style.visibility = show[v] && !covered ? 'visible' : 'hidden'; }
    const low = Math.min(pics['abu-dhabi'].rest, pics.dubai.rest), close = soft(low * 0.42, low * 0.85, at.zoom), far = 1 - soft(1.25, 2.4, at.zoom);
    const where = (spot, v) => { let [x, y] = onAll(pics.all.to(spot)); for (const k of ['coast', v]) if (show[k]) { const p = pics[k], c = onAll(p.mid), size = at.zoom / p.zoom, q = p.to(spot); x = mix(x, c[0] + (q[0] - 0.5) * w * size, show[k]); y = mix(y, c[1] + (q[1] - 0.5) * p.h * size, show[k]); } return [x, y]; }; // Between two pictures, a bit of both.
    for (const r of all) place(r.pin, ...where(r.b.spot, NEAR[r.city]), close, 0.4 + 0.6 * close);
    for (const a of names) place(a.mark, ...where(a.spot, a.v), show[a.v] * close, 1);
    for (const c of towns) { const [x, y] = onAll(pics.all.to(c.spot)); place(c.hub, x + c.off[0], y + c.off[1], far, 0.6 + 0.4 * far); }
  }
  function place(mark, x, y, on, size) { mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${size.toFixed(3)})`; mark.style.opacity = on; const off = on < 0.5 || x < 0 || x > W || y < 0 || y > H + 40; if (mark.inert !== off) mark.inert = off; if (mark === goal && !off) goTo(mark); }
  function goTo(mark) { goal = mark.inert ? mark : null; if (!goal) mark.focus({ preventScroll: true }); } // Whoever uses the keyboard lands on the wheel as soon as it is there.
  // The names stand where there is room: beside the wheel, above it or below it.
  function sides() {
    if (!W) return; const was = at, done = (list, target, few = null) => {
      at = target; const spots = list.map(([mark, spot, v, off]) => { let q = onAll(pics.all.to(spot)); if (off) q = [q[0] + off[0], q[1] + off[1]]; if (v) { const p = pics[v], c = onAll(p.mid), s = at.zoom / p.zoom, k = p.to(spot); q = [c[0] + (k[0] - 0.5) * w * s, c[1] + (k[1] - 0.5) * p.h * s]; } const tag = mark.querySelector('.tag'); return { mark, x: q[0], y: q[1], a: tag.offsetWidth, b: tag.offsetHeight, r: mark.offsetWidth / 2 + 3 }; }), taken = [...spots.map(s => [s.x - s.r, s.y - s.r * 2 - 4, s.x + s.r, s.y + 4]), ...(few?.() ?? [])];
      const SIDES = ['left', 'right', 'below', 'above'], box = (s, k) => { const m = s.y - s.r - 7; return { // m: the middle of the wheel, which stands 10 pixels above its place.
        left: [s.x - s.r - 6 - s.a, m - s.b / 2, s.x - s.r - 6, m + s.b / 2], right: [s.x + s.r + 6, m - s.b / 2, s.x + s.r + 6 + s.a, m + s.b / 2], above: [s.x - s.a / 2, s.y - s.r * 2 - 8 - s.b, s.x + s.a / 2, s.y - s.r * 2 - 8], below: [s.x - s.a / 2, s.y + 8, s.x + s.a / 2, s.y + 8 + s.b] }[k]; };
      const meet = (q, o) => q[0] < o[2] && o[0] < q[2] && q[1] < o[3] && o[1] < q[3], cost = (q, others) => others.reduce((n, o) => n + (meet(q, o) ? 10 : 0), 0) + (q[0] < 6 || q[2] > W - 6 || q[1] < 4 || q[3] > H - 4 ? 25 : 0);
      const set = (s, k, hide) => { s.mark.dataset.side = k; s.mark.classList.toggle('crowded', hide); if (!hide) taken.push(box(s, k)); };
      if (few) { // The big wheels: all ways to place the names are tried, and none is left out.
        let best = [Infinity, []]; const go = (n, sum, picked) => { if (sum >= best[0]) return; if (n === spots.length) { best = [sum, picked]; return; } SIDES.forEach((k, i) => { const q = box(spots[n], k); go(n + 1, sum + cost(q, [...taken, ...picked.map(o => o.q)]) + i * 0.1, [...picked, { k, q }]); }); };
        go(0, 0, []); best[1].forEach((o, n) => set(spots[n], o.k, false)); return taken;
      }
      for (const s of [...spots].sort((p, q) => p.x - q.x)) { const [dear, best] = SIDES.map((k, i) => [cost(box(s, k), taken) + i * 0.1, k]).sort((p, q) => p[0] - q[0])[0]; set(s, best, dear > 9); }
      return taken;
    };
    const near = (x, y, n) => [x - n, y - n, x + n, y + n]; // What the names have to leave free: the islands, the sticks and their feet.
    done(towns.map(c => [c.hub, c.spot, null, c.off]), aim('all'), () => [...ISLES.map(q => near(...onAll(pics.all.to(q)), 7)), ...towns.flatMap(c => { const [x, y] = onAll(pics.all.to(c.spot)), r = c.hub.offsetWidth / 2; return [0, 0.25, 0.5, 0.75].map(u => near(x + c.off[0] * u, y + (c.off[1] - r - 10) * u, u ? 4 : 8)); })]);
    for (const v of new Set(towns.map(c => NEAR[c.city]).filter(Boolean))) {
      const taken = done(all.filter(r => NEAR[r.city] === v).map(r => [r.pin, r.b.spot, v]), aim(v)), p = pics[v], c = onAll(p.mid), s = at.zoom / p.zoom; if (shape === 'wide') taken.push([W - 400, H - 330, W, H]); taken.push([0, 0, 190, 74]);
      for (const a of names.filter(n => n.v === v)) { const q = p.to(a.spot), x = c[0] + (q[0] - 0.5) * w * s, y = c[1] + (q[1] - 0.5) * p.h * s, m = [x - a.mark.offsetWidth / 2 - 4, y - a.mark.offsetHeight / 2 - 2, x + a.mark.offsetWidth / 2 + 4, y + a.mark.offsetHeight / 2 + 2], free = m[0] > 4 && m[2] < W - 4 && m[1] > 4 && m[3] < H - 4 && !taken.some(o => o[0] < m[2] && o[2] > m[0] && o[1] < m[3] && o[3] > m[1]); a.mark.classList.toggle('crowded', !free); if (free) taken.push(m); }
    }
    at = was;
  }

  // ---- flying
  function fly(city, r = null, quick = false) {
    want = city; out.hidden = !NEAR[city]; if (!W && !measure()) return; if (seen) load(); const from = at, to = aim(city, r); cancelAnimationFrame(flight);
    if (!from || quick || calm.matches || document.hidden) { at = to; draw(); return; }
    const way = Math.hypot(to.x - from.x, to.y - from.y), low = Math.min(from.zoom, to.zoom), dip = Math.max(0, Math.log(low) - Math.log(Math.max(1, 0.62 / Math.max(way, 0.01)))), long = 700 + 420 * Math.abs(Math.log(to.zoom / from.zoom)) + 520 * dip, start = performance.now();
    const step = now => { const n = Math.min(1, (now - start) / long), u = n < 0.5 ? 4 * n ** 3 : 1 - (2 - 2 * n) ** 3 / 2, zoom = Math.exp(mix(Math.log(from.zoom), Math.log(to.zoom), u) - dip * 4 * u * (1 - u)), s = Math.abs(to.zoom - from.zoom) > 0.01 && dip === 0 ? (1 / from.zoom - 1 / zoom) / (1 / from.zoom - 1 / to.zoom) : u; at = { x: mix(from.x, to.x, s), y: mix(from.y, to.y, s), zoom }; draw(); if (n < 1) flight = requestAnimationFrame(step); };
    flight = requestAnimationFrame(step);
  }
  function pick(r, tapped = false, slide = true) {
    chosen = r; for (const q of all) { const on = q === r; q.card.classList.toggle('chosen', on); q.pin.classList.toggle('chosen', on); if (on) q.pin.setAttribute('aria-pressed', 'true'); else q.pin.setAttribute('aria-pressed', 'false'); } root.classList.toggle('picked', Boolean(r)); if (!r) return;
    if (tapped || at?.zoom > 1.6) fly(r.city, r); if (slide && cards.scrollWidth > cards.clientWidth + 4) { hand = false; cards.scrollTo({ left: r.card.offsetLeft - (cards.clientWidth - r.card.offsetWidth) / 2, behavior: calm.matches ? 'auto' : 'smooth' }); }
  }
  // On a phone the cards lie next to each other. The one in the middle is the one on the map.
  let hand = false, still = 0; for (const k of ['pointerdown', 'touchstart', 'wheel', 'keydown']) cards.addEventListener(k, () => { hand = true; }, { passive: true }); // Moving by itself does not count.
  cards.addEventListener('scroll', () => { clearTimeout(still); still = setTimeout(() => { if (!hand || cards.scrollWidth <= cards.clientWidth + 4) return; const mid = cards.getBoundingClientRect().left + cards.clientWidth / 2, r = all.filter(q => !q.card.hidden).map(q => { const x = q.card.getBoundingClientRect(); return [Math.abs(x.left + x.width / 2 - mid), q]; }).sort((a, b) => a[0] - b[0])[0]?.[1]; if (r && r !== chosen) { pick(r, true, false); } }, 140); }, { passive: true });

  near.addEventListener('click', () => {
    if (near.disabled) return; near.disabled = true; found.textContent = t('One moment…');
    navigator.geolocation.getCurrentPosition(p => { // Worked out here. The place is not sent anywhere, and not kept.
      near.disabled = false; const me = [p.coords.latitude, p.coords.longitude], by = all.map(r => ({ r, far: apart(me, r.b.spot) })).sort((a, b) => a.far - b.far); for (const { r, far } of by) { r.far.hidden = false; r.far.textContent = t(`About ${far < 10 ? Math.max(1, Math.round(far)) : Math.round(far).toLocaleString('en-US')} km from you`); }
      const { r } = by[0]; found.textContent = t(`Nearest to you: ${r.b.name}`); choose('all'); cards.append(...by.map(x => x.r.card)); pick(r, true);
    }, () => { near.disabled = false; found.textContent = t('Your phone did not tell us where you are. Choose your city above.'); }, { timeout: 12000, maximumAge: 300000 });
  });

  // ---- open or not, every minute
  function tick(date = new Date()) {
    let open = 0; const day = today(date); for (const r of all) { const s = status(r.b, date), hours = hoursOn(r.b, day); r.open = s.open; open += s.open; r.pin.classList.toggle('open', s.open); r.pin.setAttribute('aria-label', `${r.b.name}, ${s.text}`); r.state.textContent = s.text; r.state.classList.toggle('open', s.open); r.hours.textContent = t(`Today: ${sayOpen(hours).toLowerCase()}`); }
    for (const c of towns) { const n = c.of.filter(r => r.open).length; c.hub.classList.toggle('open', n > 0); c.hub.setAttribute('aria-label', `${t(c.of[0].b.city)}, ${t(many(c.of.length, 'branch'))}, ${t(`${n} open now`)}`); }
    const words = `${t(many(all.length, 'branch'))}. ${t(`${open} open now`)}.`; if (hint.textContent !== words) hint.textContent = words;
  }
  function filter(city) { // "all", "open" or a city
    const shown = r => (city === 'all' ? true : city === 'open' ? r.open : r.city === city); hand = false; cards.scrollLeft = 0; for (const r of all) { r.card.hidden = !shown(r); r.pin.classList.toggle('dim', city === 'open' && !r.open); }
    for (const c of towns) c.hub.querySelector('b').textContent = c.of.filter(r => city !== 'open' || r.open).length; const of = all.filter(shown); if (chosen && !shown(chosen)) pick(null);
    fly(NEAR[city] ? city : 'all'); if (of.length === 1) pick(of[0]);
  }

  root.hidden = false; tick(); const mine = all.find(r => r.b.id === myBranch());
  const watch = new IntersectionObserver(on => { if (on.some(x => x.isIntersecting)) { seen = true; load(); watch.disconnect(); } }, { rootMargin: '900px 0px' }); measure(); at = aim('all'); watch.observe(stage); draw(); if (mine) pick(mine);
  const arrive = new IntersectionObserver(on => { if (on.some(x => x.isIntersecting)) { arrive.disconnect(); root.classList.add('here'); if (want === 'all' && !calm.matches) { at = { ...aim('all'), zoom: 1.22 }; draw(); fly('all'); } } }, { threshold: 0.35 }); arrive.observe(stage);
  new ResizeObserver(() => { const old = [W, H]; if (measure() && (old[0] !== W || old[1] !== H)) { cancelAnimationFrame(flight); at = aim(want, chosen && want !== 'all' ? chosen : null); draw(); } }).observe(stage); document.fonts?.ready.then(sides);
  return { filter, tick };
}
