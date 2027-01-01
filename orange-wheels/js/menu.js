// The menu on small screens, and the mark that shows which part of the page you are reading.
export function menu() {
  const more = document.getElementById('more'), links = document.getElementById('links'), nav = more.closest('nav');
  const open = on => { links.classList.toggle('open', on); more.setAttribute('aria-expanded', on); };
  more.addEventListener('click', () => open(!links.classList.contains('open')));
  links.addEventListener('click', e => { if (e.target.closest('a')) open(false); });
  document.addEventListener('pointerdown', e => { if (!nav.contains(e.target)) open(false); });
  nav.addEventListener('focusout', e => { if (e.relatedTarget && !nav.contains(e.relatedTarget)) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && links.classList.contains('open')) { open(false); more.focus(); } });

  // Whoever changes the language keeps it. Until then it follows the phone.
  for (const a of document.querySelectorAll('[data-lang]')) a.addEventListener('click', () => { try { localStorage.setItem('ow-lang', a.dataset.lang); } catch { /* not allowed here */ } });

  // The part that crosses a line a little above the middle of the window is the one being read.
  const line = new IntersectionObserver(parts => {
    for (const { target, isIntersecting } of parts) for (const a of nav.querySelectorAll(`a[href="#${target.id}"]`)) if (isIntersecting) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  }, { rootMargin: '-40% 0px -59% 0px' });
  for (const a of nav.querySelectorAll('a[href^="#"]')) line.observe(document.querySelector(a.hash));
}
