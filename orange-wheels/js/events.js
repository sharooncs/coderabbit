// What is over goes from the page by itself: events, special opening hours, and the notice at the top. The server leaves
// them out as well, but a page may stay open for days.
import { t } from './say.js';

export function events() {
  const tidy = () => {
    for (const e of document.querySelectorAll('[data-until]')) if (!(Date.parse(e.dataset.until) > Date.now())) e.remove();
    for (const l of document.querySelectorAll('.quiet + dl:empty')) { l.previousElementSibling.remove(); l.remove(); } // "Different on", and nothing under it.
    const section = document.getElementById('whats-on');
    if (!section || section.querySelector('[data-until], .lead')) return;
    if (document.body.classList.contains('inner-page')) { const p = document.createElement('p'); p.className = 'lead'; p.textContent = t('Nothing special is planned right now. Playing is always on.'); section.append(p); return; }
    for (const a of document.querySelectorAll('a[href="#whats-on"]')) a.remove();
    section.remove();
  };
  tidy();
  setInterval(tidy, 60e3);
}
