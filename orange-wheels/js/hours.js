// Opening hours. Every location keeps Gulf Standard Time (UTC+4, no summer time), whatever the visitor's own clock says.

// "9-21 9-21 ..." Monday to Sunday. 24 is midnight and 25 is 1am the next day.
export const parse = text => {
  const week = text.trim().split(/\s+/).map(d => d.split('-').map(Number));
  if (week.length !== 7 || week.some(([a, b]) => !(a >= 0 && b > a && b <= 30))) throw new Error(`Bad hours: ${text}`);
  return week;
};

export const clock = h => {
  const x = h % 24, whole = Math.floor(x), min = Math.round((x - whole) * 60);
  if (x === 0) return 'midnight';
  if (x === 12) return 'noon';
  return `${whole % 12 || 12}${min ? ':' + String(min).padStart(2, '0') : ''}${x < 12 ? 'am' : 'pm'}`;
};

export const gulf = date => {
  const g = new Date(date.getTime() + 4 * 3600e3);
  return { day: (g.getUTCDay() + 6) % 7, hour: g.getUTCHours() + g.getUTCMinutes() / 60 };
};

export const status = (week, date) => {
  const { day, hour } = gulf(date), yesterday = week[(day + 6) % 7], today = week[day];
  if (yesterday[1] > 24 && hour < yesterday[1] - 24) return { open: true, text: `Open until ${clock(yesterday[1])}` };
  if (hour >= today[0] && hour < today[1]) return { open: true, text: `Open until ${clock(today[1])}` };
  if (hour < today[0]) return { open: false, text: `Opens today at ${clock(today[0])}` };
  const next = (day + 1) % 7;
  return { open: false, text: `Opens tomorrow at ${clock(week[next][0])}` };
};
