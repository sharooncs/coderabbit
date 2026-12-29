// Digital marketing, built in. Three things:
// 1. where a visitor came from (campaign, advert, website), noted for this visit and sent along with a request or a pass;
// 2. what they do that matters, as events for Google Tag Manager and the advert platforms;
// 3. asking first. Nothing is loaded from anyone else before a visitor agrees, and nothing at all without a tag in config.js.
import { CONFIG } from './config.js';

const store = (kind, key, value) => { try { const s = window[kind]; if (value === undefined) return s.getItem(key); if (value === null) s.removeItem(key); else s.setItem(key, value); } catch { /* A browser may not allow it. */ } return null; };
const tags = Object.entries(CONFIG.tags).filter(([, id]) => id);

// ---- 1. where from. The first sight of this visit counts, and an advert always does.
const query = new URLSearchParams(location.search), keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'ttclid'];
const found = Object.fromEntries(keys.filter(k => query.get(k)).map(k => [k, query.get(k).slice(0, 200)]));
if (Object.keys(found).length || !store('sessionStorage', 'ow-source')) {
  let from = ''; try { const u = new URL(document.referrer); if (u.host !== location.host) from = u.host; } catch { /* typed in */ }
  store('sessionStorage', 'ow-source', JSON.stringify({ ...found, landing: location.pathname, ...(from && { referrer: from }) }));
}
export const source = () => { try { return JSON.parse(store('sessionStorage', 'ow-source')) ?? {}; } catch { return {}; } };

// ---- 2. events. Named as Google Analytics expects them, so that its reports work without more to set up.
window.dataLayer ??= [];
const waiting = [];
const META = { generate_lead: 'Lead', purchase: 'Purchase', begin_checkout: 'InitiateCheckout', contact: 'Contact', find_location: 'FindLocation' };
const TIKTOK = { generate_lead: 'SubmitForm', purchase: 'CompletePayment', begin_checkout: 'InitiateCheckout', contact: 'Contact' };
let agreed = false;
const pass = (name, more) => {
  if (CONFIG.tags.ga4 && !CONFIG.tags.gtm) window.gtag('event', name, more);
  if (window.fbq && META[name]) window.fbq('track', META[name], more.value ? { value: more.value, currency: 'AED' } : {});
  if (window.ttq?.track && TIKTOK[name]) window.ttq.track(TIKTOK[name], more.value ? { value: more.value, currency: 'AED' } : {});
};
export function track(name, more = {}) {
  window.dataLayer.push({ event: name, ...more });
  if (agreed) pass(name, more); else if (tags.length && waiting.length < 50) waiting.push([name, more]);
}
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href]');
  if (!a) return;
  const page = location.pathname;
  if (a.href.startsWith('tel:')) track('contact', { method: 'phone', page });
  else if (a.hostname === 'wa.me') track('contact', { method: 'whatsapp', page });
  else if (/google\.com$/.test(a.hostname) && a.pathname.startsWith('/maps')) track('find_location', { place: decodeURIComponent(new URL(a.href).searchParams.get('query') ?? ''), page });
}, true);

// ---- 3. the tags themselves
const add = src => { const s = document.createElement('script'); s.async = true; s.src = src; document.head.append(s); };
function load() {
  if (agreed) return;
  agreed = true;
  const { gtm, ga4, ads, meta, tiktok, snap } = CONFIG.tags;
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('consent', 'default', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
  window.gtag('js', new Date());
  if (gtm) { window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' }); add(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`); }
  else for (const id of [ga4, ads].filter(Boolean)) { if (!document.querySelector('[src*="gtag/js"]')) add(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`); window.gtag('config', id); }
  if (meta) { const f = window.fbq = function fbq(...a) { f.callMethod ? f.callMethod(...a) : f.queue.push(a); }; Object.assign(f, { push: f, loaded: true, version: '2.0', queue: [] }); window._fbq = f; add('https://connect.facebook.net/en_US/fbevents.js'); f('init', meta); f('track', 'PageView'); }
  if (tiktok) { const t = window.ttq = window.ttq ?? []; window.TiktokAnalyticsObject = 'ttq'; for (const m of ['page', 'track', 'identify']) t[m] = (...a) => t.push([m, ...a]); add(`https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(tiktok)}&lib=ttq`); t.page(); }
  if (snap) { const s = window.snaptr = (...a) => { s.handleRequest ? s.handleRequest(...a) : s.queue.push(a); }; s.queue = []; add('https://sc-static.net/scevent.min.js'); s('init', snap); s('track', 'PAGE_VIEW'); }
  for (const [name, more] of waiting.splice(0)) pass(name, more);
}
function ask() {
  document.querySelector('.consent')?.remove();
  const box = document.createElement('section');
  box.className = 'consent'; box.setAttribute('aria-label', 'Cookies');
  box.innerHTML = '<p>May we measure which pages and adverts work? The website is the same either way.</p><div><button type="button" class="btn plain" data-no>No</button><button type="button" class="btn plain" data-yes>Yes</button></div>';
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const yes = 'yes' in b.dataset, before = store('localStorage', 'ow-agreed');
    store('localStorage', 'ow-agreed', yes ? 'yes' : 'no'); box.remove();
    if (yes) load(); else if (before === 'yes') location.reload(); // What is running can only be stopped by starting again without it.
  });
  document.body.append(box);
}
export function marketing() {
  if (!tags.length) return;
  for (const b of document.querySelectorAll('[data-choices]')) { b.hidden = false; b.addEventListener('click', ask); }
  const said = store('localStorage', 'ow-agreed');
  if (said === 'yes') load(); else if (said !== 'no') ask();
}
