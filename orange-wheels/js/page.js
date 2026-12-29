import { menu } from './menu.js';
import { events } from './events.js';
import { places } from './places.js';
import { marketing } from './marketing.js';
import { parse, status, gulf } from './hours.js';
import { branch } from './rules.js';

menu();
marketing();
events();
if (document.getElementById('list')) places();
const here = document.querySelector('[data-branch]');
if (here) { // Is this branch open right now?
  const week = parse(branch(here.dataset.branch).hours), now = document.getElementById('now');
  const say = () => { const s = status(week, new Date()), { day } = gulf(new Date()); if (now.textContent !== s.text) now.textContent = s.text; now.classList.toggle('open', s.open); for (const r of here.querySelectorAll('[data-day]')) r.classList.toggle('today', Number(r.dataset.day) === day); };
  say(); setInterval(say, 60e3);
}
