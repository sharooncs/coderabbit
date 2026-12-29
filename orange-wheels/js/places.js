// The locations list is plain HTML. This adds today's status, directions and the filter, and puts the branch somebody
// chose before at the top.
import { t, many } from './say.js';
import { status, hoursOn, today, sayOpen } from './hours.js';
import { branch } from './rules.js';
import { myBranch } from './form.js';

export function places() {
  const list = document.getElementById('list'), groups = [...list.querySelectorAll('.emirate')], filter = document.getElementById('filter');
  const none = document.getElementById('none'), count = document.getElementById('count'), add = (tag, props) => Object.assign(document.createElement(tag), props);
  const rows = [...list.querySelectorAll('li')].map(li => {
    const b = branch(li.dataset.id), emirate = b.city, now = add('p', { className: 'now' }), special = add('span', { hidden: true });
    const go = add('a', { className: 'go', href: b.map || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`Orange Wheels ${b.name} ${emirate}`), textContent: t('Directions') });
    go.setAttribute('aria-label', t(`Directions to ${b.name}`)); go.addEventListener('click', () => myBranch(b.id));
    li.append(now, go);
    li.querySelector('.hours').prepend(special);
    return { li, special, now, b, city: li.dataset.city, times: li.querySelector('details') };
  });
  const mine = rows.find(r => r.b.id === myBranch());
  if (mine) { mine.li.classList.add('mine-first'); mine.li.closest('ul').prepend(mine.li); const g = mine.li.closest('.emirate'); g.parentNode.prepend(g); }

  let asked = false, drawn = '';
  const update = () => {
    const pick = filter.querySelector('input:checked').value, date = new Date();
    const day = today(date); let shown = 0, open = 0;
    for (const r of rows) {
      const s = status(r.b, date), other = r.b.special?.[day]; if (day !== drawn) { r.special.hidden = !other; r.special.replaceChildren(...(other ? [t(`Today: ${sayOpen(hoursOn(r.b, day)).toLowerCase()}`), add('br', {})] : [])); } // A page may be open past midnight.
      r.now.textContent = s.text;
      r.now.classList.toggle('open', s.open);
      open += s.open;
      const show = pick === 'all' || (pick === 'open' ? s.open : r.city === pick);
      r.li.hidden = !show;
      shown += show;
    }
    drawn = day;
    for (const g of groups) g.hidden = !g.querySelector('li:not([hidden])');
    document.getElementById('open-count').textContent = open;
    none.hidden = shown > 0;
    if (!shown && !none.firstChild) {
      const all = add('button', { type: 'button', className: 'link', textContent: t('Show all of them') });
      all.addEventListener('click', () => { const f = document.getElementById('f-all'); f.checked = true; refilter(); f.focus(); });
      none.append(t('Nothing is open right now.'), ' ', all);
    }
    const said = t(`${many(shown, 'branch')} shown`);
    if (asked && count.textContent !== said) count.textContent = said; // Read out, so only once someone has used the filter.
  };
  const refilter = () => { asked = true; update(); };
  filter.hidden = false;
  filter.addEventListener('change', refilter);
  // On a phone the week's hours fold away under today's.
  const phone = matchMedia('(max-width: 600px)'), fold = () => rows.forEach(r => { r.times.open = !phone.matches; });
  phone.addEventListener('change', fold);
  fold();
  update();
  setInterval(update, 60e3);
}
