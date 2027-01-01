// A row of cards that is swiped sideways. The browser does the moving. This adds arrows, and dots that say where one is,
// and takes them away when everything fits.
import { t } from './say.js';

const arrow = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

export function row() {
  for (const box of document.querySelectorAll('.show')) {
    const list = box.querySelector('.posters'), arrows = document.createElement('div'), dots = document.createElement('p');
    arrows.className = 'arrows'; dots.className = 'dots'; dots.setAttribute('aria-hidden', 'true');
    const [back, on] = [['Show the ones before', 'm15 5-7 7 7 7', -1], ['Show more', 'm9 5 7 7-7 7', 1]].map(([name, d, way]) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', t(name)); b.innerHTML = arrow(d);
      b.addEventListener('click', () => list.scrollBy({ left: way * step(), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
      arrows.append(b); return b;
    });
    box.querySelector('.show-head').append(arrows); list.after(dots);
    // From one card to the next. In Arabic that is to the left, and so are the numbers.
    const step = () => { const [a, b] = list.children; return b ? b.offsetLeft - a.offsetLeft : 0; };
    let asked = 0;
    const say = () => {
      asked = 0;
      const far = list.scrollWidth - list.clientWidth, more = far > 4 && step() !== 0, at = Math.abs(list.scrollLeft), n = more ? Math.ceil((far - 4) / Math.abs(step())) + 1 : 0;
      arrows.hidden = dots.hidden = !more; if (!more) return;
      back.disabled = at < 4; on.disabled = at > far - 4;
      if (dots.children.length !== n) dots.replaceChildren(...Array.from({ length: n }, () => document.createElement('i')));
      const here = at > far - 4 ? n - 1 : Math.min(n - 1, Math.round(at / Math.abs(step()))); [...dots.children].forEach((d, i) => d.classList.toggle('here', i === here));
    };
    const soon = () => { if (!asked) asked = requestAnimationFrame(say); };
    list.addEventListener('scroll', soon, { passive: true });
    new ResizeObserver(soon).observe(list); new MutationObserver(soon).observe(list, { childList: true }); // What is over leaves the row (events.js).
    say();
  }
}
