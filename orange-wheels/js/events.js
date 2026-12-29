// "What's on" clears itself: each event goes when it ends, and the section and its links go with the last one.
export function events() {
  const section = document.getElementById('whats-on');
  if (!section) return;
  const tidy = () => {
    const over = [...section.querySelectorAll('[data-until]')].filter(e => !(Date.parse(e.dataset.until) > Date.now()));
    for (const e of over) e.remove();
    if (section.querySelector('[data-until]')) return;
    const nothing = section.querySelector('[data-empty]'); // On its own page it says so instead.
    if (nothing) { nothing.hidden = false; return; }
    for (const a of document.querySelectorAll('a[href="#whats-on"]')) a.remove();
    section.hidden = true;
  };
  tidy();
  setInterval(tidy, 60e3);
}
