// A photo that moves a little: a short film without sound, laid over the photo it starts from. It plays only while it is in
// view, and it can be paused. Where people have switched animations off, or save data, the photo stays until they press play.
import { t } from './say.js';

const PAUSE = '<path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>', PLAY = '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>';

export function moving() {
  for (const box of document.querySelectorAll('.moving')) {
    const film = box.querySelector('video'), button = document.createElement('button');
    if (!film || !('IntersectionObserver' in window)) continue;
    let wanted = !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData, seen = false, came = null;
    const say = () => { button.setAttribute('aria-label', t(wanted ? 'Pause the moving picture' : 'Play the moving picture')); button.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${wanted ? PAUSE : PLAY}</svg>`; };
    // As a whole, and not piece by piece: Safari plays nothing from a server that cannot send pieces. It is about 0.2 MB.
    const fetched = () => (came = came ?? fetch(film.getAttribute('src')).then(r => (r.ok ? r.blob() : Promise.reject(new Error(r.status)))).then(b => { film.src = URL.createObjectURL(b); }));
    const run = async () => {
      if (!wanted || !seen || document.hidden) return film.pause();
      try { await fetched(); if (wanted && seen) await film.play(); } catch (err) { if (err.name === 'NotAllowedError') { wanted = false; say(); } else if (err.name !== 'AbortError') { came = null; button.remove(); } } // A phone that saves its battery waits for a tap.
    };
    button.type = 'button'; say(); box.append(button);
    button.addEventListener('click', () => { wanted = !wanted; say(); run(); });
    film.addEventListener('playing', () => box.classList.add('plays'));
    document.addEventListener('visibilitychange', run);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }, { threshold: 0.25 }).observe(box);
  }
}
