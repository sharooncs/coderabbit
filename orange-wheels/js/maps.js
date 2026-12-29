// The way to a branch. On a phone the link opens the maps app itself: Apple Maps on an iPhone, Google Maps on others, with the
// other apps next to it. On a computer it is Google Maps in the browser.
import { t } from './say.js';

const agent = globalThis.navigator?.userAgent ?? '', apple = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
export const onPhone = apple || /Android/.test(agent);

// [{ app, href }], the best one first. The branch's own link from the control room, if it has one, comes before everything.
export function ways(b) {
  const find = b.find ?? `${b.name}, ${b.city}`, own = b.map && !b.map.includes('/maps/search/?api=1&query=Orange') ? b.map : null, q = encodeURIComponent;
  if (!onPhone) return [{ app: 'Google Maps', href: b.map || 'https://www.google.com/maps/search/?api=1&query=' + q('Orange Wheels ' + find.replace(',', '')) }];
  const google = { app: 'Google Maps', href: own ?? 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + q('Orange Wheels ' + find) };
  const others = [...(apple ? [{ app: 'Apple Maps', href: 'https://maps.apple.com/?dirflg=d&daddr=' + q(find) }] : []), { app: 'Waze', href: 'https://waze.com/ul?navigate=yes&q=' + q(find) }];
  return apple && !own ? [others[0], google, others[1]] : [google, ...others];
}
// Turns a link that is already on the page into the way to this branch. Says the app's name to those who cannot see it.
export function lead(a, b, name = b.name) {
  const [first] = ways(b); a.href = first.href; a.setAttribute('aria-label', t(`Directions to ${name}`) + (onPhone ? `, ${first.app}` : '')); return a;
}
// "or in Google Maps, Waze", for phones only.
export function others(b) {
  const p = document.createElement('p'); p.className = 'apps'; if (!onPhone) { p.hidden = true; return p; }
  p.append(t('Or open in'), ' ', ...ways(b).slice(1).flatMap((w, i) => { const a = Object.assign(document.createElement('a'), { href: w.href, textContent: w.app, lang: 'en', dir: 'ltr' }); return i ? [' ', a] : [a]; })); return p;
}
