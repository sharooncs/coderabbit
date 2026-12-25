// The locations list is plain HTML. This adds today's status, directions and the filter.
import { parse, status } from './hours.js';

export function places() {
  const list = document.getElementById('list'), groups = [...list.querySelectorAll('.emirate')], filter = document.getElementById('filter');
  const none = document.getElementById('none'), count = document.getElementById('count');
  const rows = [...list.querySelectorAll('li')].map(li => {
    const name = li.querySelector('h4').textContent, emirate = li.closest('.emirate').querySelector('h3').textContent;
    const now = document.createElement('p');
    now.className = 'now';
    const go = document.createElement('a');
    go.className = 'go';
    go.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`Orange Wheels ${name} ${emirate}`);
    go.textContent = 'Directions';
    go.setAttribute('aria-label', `Directions to ${name}`);
    li.append(now, go);
    return { li, now, city: li.dataset.city, week: parse(li.dataset.hours), times: li.querySelector('details') };
  });

  let asked = false;
  const update = () => {
    const pick = filter.querySelector('input:checked').value, date = new Date();
    let shown = 0, open = 0;
    for (const r of rows) {
      const s = status(r.week, date);
      r.now.textContent = s.text;
      r.now.classList.toggle('open', s.open);
      open += s.open;
      const show = pick === 'all' || (pick === 'open' ? s.open : r.city === pick);
      r.li.hidden = !show;
      shown += show;
    }
    for (const g of groups) g.hidden = !g.querySelector('li:not([hidden])');
    document.getElementById('open-count').textContent = open;
    none.hidden = shown > 0;
    const said = `${shown} ${shown === 1 ? 'location' : 'locations'} shown`;
    if (asked && count.textContent !== said) count.textContent = said; // Read out, so only once someone has used the filter.
  };
  filter.hidden = false;
  const refilter = () => { asked = true; update(); };
  filter.addEventListener('change', refilter);
  document.getElementById('show-all').addEventListener('click', () => {
    const all = document.getElementById('f-all');
    all.checked = true; refilter(); all.focus();
  });
  // On a phone the week's hours fold away under today's.
  const phone = matchMedia('(max-width: 600px)'), fold = () => rows.forEach(r => { r.times.open = !phone.matches; });
  phone.addEventListener('change', fold);
  fold();
  update();
  setInterval(update, 60e3);
}
