// The menu on small screens, and the mark that shows which part of the page you are reading.
export function menu() {
  const more = document.getElementById('more'), links = document.getElementById('links'), nav = more.closest('nav');
  const open = on => { links.classList.toggle('open', on); more.setAttribute('aria-expanded', on); };
  more.addEventListener('click', () => open(!links.classList.contains('open')));
  links.addEventListener('click', e => { if (e.target.closest('a')) open(false); });
  document.addEventListener('pointerdown', e => { if (!nav.contains(e.target)) open(false); });
  nav.addEventListener('focusout', e => { if (e.relatedTarget && !nav.contains(e.relatedTarget)) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && links.classList.contains('open')) { open(false); more.focus(); } });

  const parts = [...nav.querySelectorAll('a[href^="#"]')].map(a => ({ a, part: document.querySelector(a.hash) }));
  const mark = () => {
    const here = parts.filter(({ part }) => { const r = part.getBoundingClientRect(); return r.top < innerHeight * 0.4 && r.bottom > 90; }).pop();
    for (const p of parts) if (p === here) p.a.setAttribute('aria-current', 'true'); else p.a.removeAttribute('aria-current');
  };
  let due = 0;
  addEventListener('scroll', () => { due ||= requestAnimationFrame(() => { due = 0; mark(); }); }, { passive: true });
  mark();
}
