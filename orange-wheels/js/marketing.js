// Digital marketing, built in. Three things:
// 1. where a visitor came from (campaign, advert, website), sent along with a birthday request or a pass;
// 2. what they do that matters, as events for Google and the advert platforms;
// 3. asking first. Nothing is loaded from anyone else before a visitor agrees, and nobody is asked without a tag. The tags
//    are filled in in the control room.
import { t } from './say.js';
import { TAGS } from '../live/data.js';

const store = (kind, key, value) => { try { const s = window[kind]; if (value === undefined) return s.getItem(key); if (value === null) s.removeItem(key); else s.setItem(key, value); } catch { /* A browser may not allow it. */ } return null; };
const json = t => { try { return JSON.parse(t); } catch { return null; } }, tags = Object.values(TAGS).filter(Boolean), [ads, label] = (TAGS.ads || '').split('/');
const said = () => store('localStorage', 'ow-agreed');

// ---- 1. where from. The first sight of this visit counts, and an advert always does. Whoever agreed to be measured is
// still counted for the advert when they come back within 90 days.
const query = new URLSearchParams(location.search), keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'ttclid', 'ScCid'];
const found = Object.fromEntries(keys.filter(k => query.get(k)).map(k => [k, query.get(k).slice(0, 200)]));
let from = json(store('sessionStorage', 'ow-source'));
if (Object.keys(found).length || !from) {
  let site = ''; try { const u = new URL(document.referrer); if (u.host !== location.host) site = u.host; } catch { /* typed in */ }
  const before = said() === 'yes' ? json(store('localStorage', 'ow-source')) : null;
  from = Object.keys(found).length || !(before?.at > Date.now() - 90 * 864e5) ? { ...found, landing: location.pathname, ...(site && { referrer: site }) } : before.from;
  store('sessionStorage', 'ow-source', JSON.stringify(from));
}
export const source = () => from;

// ---- 2. events. Named as Google Analytics expects them, so that its reports work without more to set up.
window.dataLayer ??= [];
const waiting = [], MAP = {
  meta: { generate_lead: 'Lead', purchase: 'Purchase', begin_checkout: 'InitiateCheckout', contact: 'Contact', find_location: 'FindLocation' },
  tiktok: { generate_lead: 'Lead', purchase: 'Purchase', begin_checkout: 'InitiateCheckout', contact: 'Contact', find_location: 'FindLocation' },
  snap: { generate_lead: 'SIGN_UP', purchase: 'PURCHASE', begin_checkout: 'START_CHECKOUT' },
};
let agreed = false;
function pass(name, more) {
  const sum = more.value ? { value: more.value, currency: 'AED' } : {}, shop = Boolean(more.items);
  if (shop) window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push(shop ? { event: name, ecommerce: more } : { event: name, ...more });
  if (!TAGS.gtm && TAGS.ga4) window.gtag('event', name, { ...more, send_to: TAGS.ga4 });
  if (label && /^(purchase|generate_lead)$/.test(name)) window.gtag('event', 'conversion', { send_to: `${ads}/${label}`, ...sum, transaction_id: more.transaction_id });
  if (TAGS.meta && MAP.meta[name]) window.fbq('track', MAP.meta[name], sum, more.transaction_id ? { eventID: more.transaction_id } : {});
  if (TAGS.tiktok && MAP.tiktok[name]) window.ttq.track(MAP.tiktok[name], sum, more.transaction_id ? { event_id: more.transaction_id } : {});
  if (TAGS.snap && MAP.snap[name]) window.snaptr('track', MAP.snap[name], { ...(sum.value && { price: sum.value, currency: 'AED' }), ...(more.transaction_id && { transaction_id: more.transaction_id }) });
}
// sent: called once nobody is waiting for it any more, so that a sale is neither lost nor counted twice.
export function track(name, more = {}, sent = () => {}) {
  if (!tags.length || said() === 'no') { window.dataLayer.push({ event: name, ...more }); sent(); } else if (agreed) { pass(name, more); sent(); } else if (waiting.length < 50) waiting.push([name, more, sent]);
}
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href]'), page = location.pathname;
  if (!a || a.id === 'wa' || a.closest('#sent')) return; // Those are counted as a request.
  if (a.href.startsWith('tel:')) track('contact', { method: 'phone', page });
  else if (a.hostname === 'wa.me') track('contact', { method: 'whatsapp', page });
  else if ((/google\.com$/.test(a.hostname) && a.pathname.startsWith('/maps')) || /^(maps\.apple|waze)\.com$/.test(a.hostname)) { const q = new URL(a.href).searchParams; track('find_location', { place: q.get('query') ?? q.get('destination') ?? q.get('daddr') ?? q.get('q') ?? '', page }); }
}, true);

// ---- 3. the tags themselves
const add = src => { const s = document.createElement('script'); s.async = true; s.src = src; document.head.append(s); };
function load() {
  if (agreed) return;
  agreed = true; store('localStorage', 'ow-source', JSON.stringify({ at: Date.now(), from }));
  const { gtm, ga4, meta, tiktok, snap } = TAGS, four = v => ({ ad_storage: v, ad_user_data: v, ad_personalization: v, analytics_storage: v });
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('consent', 'default', four('denied')); window.gtag('consent', 'update', four('granted')); window.gtag('js', new Date());
  if (gtm) { window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' }); add(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`); }
  const direct = [!gtm && ga4, ads].filter(Boolean); if (direct.length) add(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(direct[0])}`);
  for (const id of direct) window.gtag('config', id);
  if (meta) { const f = window.fbq = function fbq(...a) { f.callMethod ? f.callMethod(...a) : f.queue.push(a); }; Object.assign(f, { push: f, loaded: true, version: '2.0', queue: [] }); window._fbq = f; add('https://connect.facebook.net/en_US/fbevents.js'); f('init', meta); f('track', 'PageView'); }
  if (tiktok) { // As in TikTok's own start code.
    window.TiktokAnalyticsObject = 'ttq'; const t = window.ttq = window.ttq || [];
    t.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent', 'revokeConsent', 'grantConsent'];
    t.setAndDefer = (o, m) => { o[m] = (...a) => { o.push([m, ...a]); }; }; for (const m of t.methods) t.setAndDefer(t, m);
    t.instance = id => { const o = t._i[id] || []; for (const m of t.methods) t.setAndDefer(o, m); return o; };
    t.load = (id, o) => { const u = 'https://analytics.tiktok.com/i18n/pixel/events.js'; t._i = t._i || {}; t._i[id] = []; t._i[id]._u = u; t._t = t._t || {}; t._t[id] = Date.now(); t._o = t._o || {}; t._o[id] = o || {}; add(`${u}?sdkid=${encodeURIComponent(id)}&lib=ttq`); };
    t.load(tiktok); t.page();
  }
  if (snap) { const s = window.snaptr = (...a) => { s.handleRequest ? s.handleRequest(...a) : s.queue.push(a); }; s.queue = []; add('https://sc-static.net/scevent.min.js'); s('init', snap); s('track', 'PAGE_VIEW'); }
  for (const [name, more, sent] of waiting.splice(0)) { pass(name, more); sent(); }
}
const forget = () => { // What the tags have left behind. They set it for this website and for everything above it.
  const host = location.hostname.split('.'), above = host.map((_, i) => host.slice(i).join('.')).filter(h => h.includes('.'));
  for (const c of document.cookie.split(/;\s*/).map(c => c.split('=')[0]).filter(n => /^(_ga|_gcl|_gid|_gat|_fbp|_fbc|_ttp|_tt_|_scid|_sctr)/.test(n))) for (const d of ['', ...above]) document.cookie = `${c}=; Max-Age=0; Path=/${d && `; Domain=${d}`}`;
  store('localStorage', 'ow-source', null);
};
function ask(again) {
  document.querySelector('.consent')?.remove();
  const box = document.createElement('section');
  box.className = 'consent'; box.setAttribute('aria-label', t('Cookies'));
  box.innerHTML = `<p>${t('May we measure which pages and adverts work?')}</p><div><button type="button" class="btn line" data-no>${t('No')}</button><button type="button" class="btn line" data-yes>${t('Yes')}</button></div>`;
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const yes = 'yes' in b.dataset, before = said();
    store('localStorage', 'ow-agreed', yes ? 'yes' : 'no'); const had = box.contains(document.activeElement); box.remove(); if (had) { const to = again ? document.querySelector('[data-choices]') : document.querySelector('main'); if (!again) to.tabIndex = -1; to?.focus({ preventScroll: true }); }
    if (yes) load(); else { for (const [, , sent] of waiting.splice(0)) sent(); forget(); if (before === 'yes') location.reload(); } // What is running can only be stopped by starting again without it.
  });
  if (document.body.matches('.tool')) document.querySelector('main').prepend(box); else (document.querySelector('.skip') ?? document.body.firstElementChild).after(box); // In a form it takes a place of its own, and covers nothing.
  if (again) box.querySelector('button').focus();
}
export function marketing() {
  if (!tags.length) return;
  for (const b of document.querySelectorAll('[data-choices]')) { b.hidden = false; b.addEventListener('click', () => ask(true)); }
  if (said() === 'yes') load(); else if (said() !== 'no') ask();
}
