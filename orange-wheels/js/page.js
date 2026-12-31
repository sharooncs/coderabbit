import { menu } from './menu.js';
import { events } from './events.js';
import { row } from './row.js';
import { moving } from './moving.js';
import { places } from './places.js';
import { marketing } from './marketing.js';
import { status, today, weekday } from './hours.js';
import { branch } from './rules.js';
import { myBranch } from './form.js';
import { lead, others } from './maps.js';

menu();
marketing();
events();
row();
moving();
if (document.getElementById('list')) places();
const here = document.querySelector('[data-branch]');
if (here) { // Is this branch open right now? And whoever looks at its page is likely to mean this one in the forms, too.
  const b = branch(here.dataset.branch), now = document.getElementById('now');
  const say = () => { const s = status(b, new Date()); if (now.textContent !== s.text) now.textContent = s.text; now.classList.toggle('open', s.open); for (const r of here.querySelectorAll('[data-day]')) r.classList.toggle('today', Number(r.dataset.day) === weekday(today()) && !b.special?.[today()]); };
  const go = [...document.querySelectorAll('.acts a')].find(a => /google\.com\/maps|goo\.gl/.test(a.href)); if (go) { lead(go, b); go.closest('.acts').after(others(b)); }
  say(); setInterval(say, 60e3); if (!myBranch()) myBranch(b.id);
}
