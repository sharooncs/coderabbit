// Days and opening hours. Every branch keeps Gulf Standard Time (UTC+4, no summer time), whatever the visitor's own clock says.
// A day is "2026-12-31". A branch has hours "9-21 9-21 ..." from Monday to Sunday (24 is midnight, 25 is 1am the next day),
// and may have special days: { "2027-01-01": "10-18", "2027-03-10": "closed" }. closed: true shuts it until further notice.

import { lang, t, day as sayDay, list } from './say.js';
export { sayDay };

// Late at night still counts as the day before, if you say how late.
export const today = (now = new Date(), late = 0) => new Date(now.getTime() + (4 - late) * 3600e3).toISOString().slice(0, 10);
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const weekday = day => (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7;
export const real = day => /^\d{4}-\d\d-\d\d$/.test(day ?? '') && !Number.isNaN(Date.parse(day + 'T00:00:00Z')) && new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) === day;
export const hourNow = now => (now.getTime() / 3600e3 + 4) % 24;

const span = text => { const [a, b] = String(text).split('-').map(Number); return a >= 0 && b > a && b <= 30 ? [a, b] : null; };
export const parse = text => {
  const week = text.trim().split(/\s+/).map(span);
  if (week.length !== 7 || week.includes(null)) throw new Error(`Bad hours: ${text}`);
  return week;
};
// [opens, closes] on a day, or null when it stays closed.
export const hoursOn = (b, day) => (b.closed ? null : b.special?.[day] ? span(b.special[day]) : parse(b.hours)[weekday(day)]);

export const clock = h => {
  const x = h % 24, whole = Math.floor(x), min = Math.round((x - whole) * 60);
  if (x === 0) return t('midnight');
  if (x === 12) return t('noon');
  return `${whole % 12 || 12}${min ? ':' + String(min).padStart(2, '0') : ''}${lang === 'ar' ? (x < 12 ? ' ص' : ' م') : x < 12 ? 'am' : 'pm'}`;
};
export const sayOpen = h => (h ? (lang === 'ar' ? `من ${clock(h[0])} إلى ${clock(h[1])}` : `${clock(h[0])} to ${clock(h[1])}`) : t('Closed'));

export const status = (b, now) => {
  const day = today(now), hour = hourNow(now), last = hoursOn(b, addDays(day, -1)), here = hoursOn(b, day);
  if (last && hour < last[1] - 24) return { open: true, text: t(`Open until ${clock(last[1])}`) };
  if (here && hour >= here[0] && hour < here[1]) return { open: true, text: t(`Open until ${clock(here[1])}`) };
  if (here && hour < here[0]) return { open: false, text: t(`Opens today at ${clock(here[0])}`) };
  for (let n = 1; n < 15; n++) {
    const next = hoursOn(b, addDays(day, n));
    if (next) return { open: false, text: `${here ? '' : t('Closed today.') + ' '}${t(`Opens ${n === 1 ? 'tomorrow' : 'on ' + sayDay(addDays(day, n), n < 7 ? { day: undefined, month: undefined, year: undefined } : { year: undefined })} at ${clock(next[0])}`)}` };
  }
  return { open: false, text: t('Closed for now') };
};

// In words: ["Mon to Thu 9am to 9pm", "Fri and Sat 9am to 11pm", ...]
const DAYS = { en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], ar: ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'] };
export function sayHours(hours) {
  const week = hours.trim().split(/\s+/), say = d => sayOpen(span(d)), D = DAYS[lang];
  if (new Set(week).size === 1) return [t(`Every day ${say(week[0])}`)];
  // Weeks are read from Monday, unless Sunday goes with the days after it.
  const order = week[6] === week[0] ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6], runs = [];
  for (const d of order) { const last = runs.at(-1); if (last && week[last[0]] === week[d]) last.push(d); else runs.push([d]); }
  if (lang === 'ar') return runs.map(r => `${r.length < 3 ? list(r.map(d => D[d])) : `من ${D[r[0]]} إلى ${D[r.at(-1)]}`}: ${say(week[r[0]])}`);
  return runs.map(r => `${r.length < 3 ? list(r.map(d => D[d])) : `${D[r[0]]} to ${D[r.at(-1)]}`} ${say(week[r[0]])}`);
}
