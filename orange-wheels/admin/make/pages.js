// The words and the layout of every page. Facts come from the content (content.js, or what the control room published).
// Links between pages start with "/"; files.js makes them relative where that is needed.
// data-e="..." says which piece of the content a part of the page shows. The control room uses it: click there, change it.
import { sayOpen, sayHours, sayDay, clock, hoursOn, today, addDays } from '../../js/hours.js';
import { lang, t as said, many, list as join, aed as money } from '../../js/say.js';

const esc = t => String(t ?? '').replace(/&(?!#?\w+;)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const cityId = c => c.toLowerCase().replace(/ /g, '-'), WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], say = n => (lang === 'en' && NUMBERS[n]) || String(n), big = t => t[0].toUpperCase() + t.slice(1);
const span = h => h.split('-').map(Number), hour = t => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60;

// What can be filled into a text: {play-2h} is the price of two hours, and so on. A text then never disagrees with a price.
export const tokens = d => {
  const all = [...d.PLAY, ...d.DROP, ...d.WORKSHOP, ...d.PARTY.extras.map(x => ({ ...x, id: 'extra-' + x.id }))], cities = [...new Set(d.BRANCHES.map(b => b.city))], count = d.BRANCHES.length, areas = lang === 'en' ? `${say(count)} play ${count === 1 ? 'area' : 'areas'}` : many(count, 'area'), n = c => d.BRANCHES.filter(b => b.city === c).length;
  return { ...Object.fromEntries(all.map(x => [x.id, money(x.price)])), member: money(d.MEMBERSHIP.price), 'party-from': String(d.PARTY.from), branches: lang === 'en' ? `${say(count)} ${count === 1 ? 'location' : 'locations'}` : many(count, 'branch'), areas, Areas: big(areas), places: join(cities.map(said)), Places: join([...cities].sort((a, b) => n(b) - n(a)).map(said)), where: join(cities.map(c => (lang === 'en' ? `${say(n(c))} in ${c}` : `${n(c)} في ${said(c)}`))), count: say(d.BRANCHES.length), Count: big(say(d.BRANCHES.length)), 'in-abu-dhabi': say(n('Abu Dhabi')), 'in-dubai': say(n('Dubai')), 'in-sharjah': say(n('Sharjah')) };
};
// As plain text, for search engines and AI assistants.
export const plain = (d, t) => { const f = tokens(d); return String(t ?? '').replace(/\{([\w-]+)\}/g, (all, k) => (Object.hasOwn(f, k) ? f[k] : all)).replace(/\[([^[\]]+)\]\([^()]+\)/g, '$1').replace(/&nbsp;/g, ' ').replace(/<\/?[a-z][^>]*>/gi, ''); };

// ---- events: when, in words, and until when they are shown
export const ends = e => Date.parse(`${e.to}T${e.ends}:00+04:00`);
export const when = e => {
  if (lang === 'ar') return [e.from === e.to ? sayDay(e.from) : e.days ? `<bdi>${e.days}</bdi>` : 'كل يوم', sayOpen([hour(e.starts), hour(e.ends)]), e.from !== e.to && `من ${sayDay(e.from, { weekday: undefined, year: undefined })} إلى ${sayDay(e.to, { weekday: undefined })}`, e.price && `${e.price}&nbsp;درهم لكل طفل`].filter(Boolean).join('، ');
  const time = `${clock(hour(e.starts))} to ${clock(hour(e.ends))}`, cost = e.price ? `, AED&nbsp;${e.price} per child` : '';
  return e.from === e.to ? `${sayDay(e.from)}, ${time}${cost}` : `${e.days ? `<bdi>${e.days}</bdi>` : 'Every day'}, ${time}, ${sayDay(e.from, { weekday: undefined, year: undefined })} to ${sayDay(e.to, { weekday: undefined })}${cost}`;
};
// In a word or two, for the picture: until when, or on which day.
const short = e => { const day = (x, more) => sayDay(x, { year: undefined, ...more }); return e.from === e.to ? `${day(e.from, { weekday: undefined })}, ${lang === 'en' ? `${clock(hour(e.starts))} to ${clock(hour(e.ends))}` : sayOpen([hour(e.starts), hour(e.ends)])}` : lang === 'en' ? `Until ${day(e.to, { weekday: undefined })}` : `حتى ${day(e.to, { weekday: undefined })}`; };
const names = (d, at) => { const n = at.map(id => d.BRANCHES.find(b => b.id === id)?.name).filter(Boolean); return join(n); };
export const places = (d, at) => { const every = at.length === d.BRANCHES.length; return !at.length ? '' : lang === 'en' ? `At ${every ? 'every branch' : names(d, at)}.` : `الفروع المشاركة: ${every ? 'جميع الفروع' : names(d, at)}.`; };
export const eventText = (d, e) => `${e.text} ${places(d, e.at)}`.trim();

const tools = d => {
  const S = d.SITE, f = tokens(d), aed = n => (lang === 'en' ? `AED&nbsp;${n}` : `${n}&nbsp;درهم`), call = `<a href="tel:${S.dial}">${S.phoneShown}</a>`;
  // A text: its price tags filled in, [links](/prices/) made, and the phone number made to dial.
  const rich = t => esc(t).replace(/\{([\w-]+)\}/g, (all, k) => (Object.hasOwn(f, k) ? f[k].replace(/^AED | (?=درهم$)/, m => m.trim() + '&nbsp;') : all)).replace(/\[([^[\]]+)\]\((\/[^)\s]*|https:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/<a [^>]*>[^]*?<\/a>|800 ORANGE/g, m => (m[0] === '<' ? m : call));
  const e = path => ` data-e="${path}"`;
  // A headline or a line that can be changed in the control room. key is its name, and stays.
  const w = (key, text, tag = 'p', more = '') => `<${tag}${more}${e('WORDS/' + key)}>${rich(d.WORDS[key] ?? text)}</${tag}>`;
  const price = (path, n) => `<span${e(path)}>${aed(n)}</span>`;
  const mine = slot => d.PICTURES[slot]?.src, pic = (slot, small) => (mine(slot) ? `/${mine(slot)}${small ? '-s' : ''}.webp` : `/media/pages/${slot}${small ? '-s' : ''}.webp`), alt = (slot, text) => esc(d.PICTURES[slot]?.alt || text);
  const detail = (slot, text) => `<img${e('PICTURES/' + slot)} src="${mine(slot) ? `/${mine(slot)}.webp` : `/media/detail/${slot}.webp`}" alt="${alt(slot, text)}" width="1600" height="1200" loading="lazy">`;
  const prices = (rows, group) => `<dl class="prices">${rows.map(r => `<div><dt>${esc(r.name)}</dt><dd>${price(`${group}/${r.id}`, r.price)}</dd></div>`).join('')}</dl>`;
  const faq = (items, open) => items.map((q, i) => `<details${open && !i ? ' open' : ''}${e('FAQ/' + q.id)}><summary>${esc(q.q)}</summary><p>${rich(q.a)}</p></details>`).join('\n    ');
  const ticks = (path, list) => `<ul class="ticks"${e(path)}>${list.map(t => `<li>${rich(t)}</li>`).join('')}</ul>`;
  const rooms = list => list.map(x => `<div${e('ROOMS/' + x.id)}><dt>${ZONES.some(z => z.room === x.id) ? `<a href="/zones/${ZONES.find(z => z.room === x.id).at}/">${esc(x.name)}</a>` : esc(x.name)}</dt><dd>${rich(x.text)}</dd></div>`).join('');
  // A card: a picture, when it is, and what it is. The first of the row are the clubs, which are there every week.
  const card = (id, picture, when, h, inside, more = '') => `<li class="poster"${id ? ` id="${id}"` : ''}${more}><div class="poster-top">${picture}${when}</div><div class="poster-in">${h}${inside}</div></li>`;
  const photo = (slot, text, more = '') => `<img${more} src="${pic(slot, true)}" srcset="${pic(slot, true)} 800w, ${pic(slot)} 1600w" sizes="(max-width: 600px) 80vw, 440px" alt="${text}" width="800" height="600" loading="lazy">`;
  const club = (c, h, all) => card(c.id, photo(c.picture, alt(c.picture, c.alt), e('PICTURES/' + c.picture)), w(`club-${c.id}-when`, c.when, 'span', ' class="poster-when"'), w(`club-${c.id}-name`, c.name, `h${h}`), `${w(`club-${c.id}-text`, c.text)}${all ? `<p>${esc(places(d, CLUBS_AT))}</p>` : ''}${w('club-free', FREE, 'p', ' class="free"')}<p>Not a member? Call ${call}.</p><p class="acts"><a class="more" href="/membership/">Join the Orange Club</a>${all ? '' : `<a class="more" href="/whats-on/#${c.id}">All about it</a>`}</p>`);
  // On the home page only the first sentence. The rest is on the page What’s on.
  const event = (x, h, all) => { const text = eventText(d, x), own = x.picture ? `<img src="/${x.picture}-s.webp" alt="" width="800" height="450" loading="lazy">` : photo(STOCK[x.id] ?? 'hall', ''); return card(x.id, own, `<span class="poster-when">${short(x)}</span>`, `<h${h}>${esc(x.name)}</h${h}>`, `${all ? `<p class="fact">${when(x)}</p><p>${rich(text)}</p>` : `<p>${rich(/^[^]*?[.!?؟](?=\s|$)/.exec(x.text)?.[0] ?? x.text)}</p>`}<p class="acts"><a class="more" href="tel:${S.dial}">${esc(x.act || 'Call 800 ORANGE')}</a>${all ? '' : `<a class="more" href="/whats-on/#${x.id}">All about it</a>`}</p>`, ` data-until="${new Date(ends(x)).toISOString()}"${e('EVENTS/' + x.id)}`); };
  return { S, aed, call, rich, e, w, price, mine, pic, alt, detail, prices, faq, ticks, rooms, club, event };
};
// The play zones that have a page of their own: what there is to do, and what it helps a child with. room: which of ROOMS it is.
const ZONES = [
  { at: 'treehouse', room: 'treehouse', picture: 'treehouse', name: 'Wheely’s Treehouse', h1: 'Up where Wheely lives', line: 'A tall timber house, a little one and a big tree, joined by bridges of net. Climb up, look out, and slide back down.',
    alt: 'Wheely’s Treehouse: a tall timber house on tree-trunk legs, joined by a round net bridge to a big tree and a second little house. Children look out of the window, cross the bridge and climb the net.',
    film: 'A child waves from the window of the tall house, and a Playmate below waves back. Two children play on the net bridge.',
    about: 'Wheely’s Treehouse at Orange Wheels: lookouts, tunnels, nets and a slide for children, and what climbing it helps them learn.',
    todo: ['Look out over the whole play hall from the windows of the tall house', 'Cross the round net bridge around the big tree', 'Climb the net up to the little house', 'Find the way through the tunnels, and take the slide down'],
    gives: [['Balance and strength', 'Nets and bridges give way a little under every step. Arms, legs and middle learn to work together.'], ['Courage', 'Every child decides how high to go today. Next time it is often one step higher.'], ['Planning', 'Which way up, and which way down? They work out a route, try it and remember it.']] },
  { at: 'playground', room: 'playground', picture: 'playground', name: 'The Playground', h1: 'Room to run, jump and balance', line: 'The open green in the middle of it all: a hill with a tunnel through it, stepping pods and a rope bridge.',
    alt: 'The Playground: a wide green with a grass hill, stepping pods and a rope bridge. A child crawls out of the orange tunnel, another stands on a pod with both arms in the air.',
    film: 'A small child laughs in the orange tunnel. Another keeps balance on a stepping pod, with a Playmate beside.',
    about: 'The Playground at Orange Wheels: a green hill with a tunnel, stepping pods and a rope bridge for children, and what playing there helps them learn.',
    todo: ['Crawl through the tunnel in the hill, or run over the top', 'Hop from one stepping pod to the next', 'Cross the rope bridge, one careful step at a time', 'Sit down on the round bench under the big tree'],
    gives: [['Balance', 'Pods, planks and a bridge that swings: each asks for a different kind of steady feet.'], ['Confidence', 'There is space to run, stop and turn. Children learn how fast they can go and still be in charge.'], ['Taking turns', 'Everyone wants to go through the tunnel. Waiting, asking and cheering for the others is part of the game.']] },
  { at: 'activity-corner', room: 'crafts', picture: 'crafts', name: 'Activity Corner', h1: 'Little hands, big ideas', line: 'Paint, slime, beads and crafts at big tables, with the Playmates to help.',
    alt: 'The Activity Corner: children at long white tables paint, stretch green slime and thread wooden beads. A Playmate in an orange shirt helps, and the treehouse stands behind them.',
    film: 'Children paint, pull green slime and thread beads at the white tables, and a Playmate helps.',
    about: 'The Activity Corner at Orange Wheels: painting, slime, beads and crafts for children, and what making things helps them learn.',
    todo: ['Paint a picture', 'Stretch, squeeze and fold slime', 'Thread beads on a string', 'Colour in an activity sheet, or make something with the Playmates'],
    gives: [['Clever fingers', 'Holding a brush and threading a bead train the same small muscles that will hold a pencil.'], ['Patience', 'A string of beads takes a while. Finishing it is worth a lot.'], ['Ideas of their own', 'Nobody has to paint the sky blue. They choose, try, and show you the result.']] },
];
// The clubs that are on every weekday. Their words and pictures can be changed on the page, in the control room.
export const FREE = 'Members free, every weekday', CLUBS_AT = ['al-raha-mall', 'al-wahda-mall', 'reem-mall', 'al-ain-tower', 'circle-mall', 'palm-jumeirah-mall', 'town-centre-jumeirah', 'nad-al-sheba-mall', 'dubai-mall-zabeel'], CLUBS = [
  { id: 'tinker-tots', picture: 'tots', name: 'Tinker Tots AM', when: 'Monday to Friday, 11am to 12pm', text: 'An hour together for toddlers from 6 months to 3 years and a parent, guided by our Playmates.', alt: 'A morning session: toddlers and their parents sit in a half circle on the soft floor, shake maracas and clap, around a laughing Playmate in an orange shirt.' },
  { id: 'five-pm-club', picture: 'five', name: 'The 5PM Club', when: 'Monday to Friday, 5pm to 6pm', text: 'Our after-school club for curious young minds from 3 years, guided by our Playmates.', alt: 'An after-school game: children, parents and a Playmate in an orange shirt lift a big colourful parachute with balls bouncing on it.' },
];
const STOCK = { 'winter-camp': 'camp', 'lil-chef': 'pizza' }; // Pictures for events that were given none of their own.
const CAKE = 'A three-tier birthday cake in pale orange buttercream, decorated with orange slices, with its candles lit.', BALLS = 'A yellow ball that has rolled out of the ball pit onto the grass, with the climbing frame behind.';
const ADULTS = 'One adult comes in with each child. The additional price is for anyone else.';
const running = (d, now) => d.EVENTS.filter(x => !x.hidden && ends(x) > now.getTime()).sort((a, b) => a.from.localeCompare(b.from));

export function pages(d, { demo = false, now = new Date() } = {}) {
  const { SITE: S, BRANCHES, PLAY, DROP, WORKSHOP, MEMBERSHIP, PARTY, ROOMS, FAQ } = d, on = d.PASSES.on || demo, EVENTS = running(d, now), AGES = S.ages;
  const { aed, call, rich, e, w, price, mine, pic, alt, detail, prices, faq, ticks, rooms, club, event } = tools(d), all = tokens(d), one = id => [...PLAY, ...DROP, ...WORKSHOP].find(x => x.id === id).price;
  const wa = text => `https://wa.me/${S.whatsapp}${text ? '?text=' + encodeURIComponent(text) : ''}`, map = b => esc(mapLink(b));
  const list = [];

  const page = ({ file, name, title, about, body, picture, crumbs = [], json = [], script = 'page', listed = true, tool = false, cls = '' }) => {
    const at = file.replace(/index\.html$/, ''), address = S.url + HERE() + at, trail = [['Home', '/'], ...crumbs, [name, '/' + at]];
    const graph = [{ '@type': 'WebPage', '@id': address, url: address, name: title, description: about, inLanguage: 'en', isPartOf: { '@id': S.url + '/#website' }, about: { '@id': S.url + '/#org' }, dateModified: S.updated },
      { '@type': 'BreadcrumbList', itemListElement: trail.map(([n, to], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: S.url + HERE() + to.slice(1) })) }, ...(json.some(j => j['@id']?.endsWith('/#org')) ? [] : [org(S)]), ...json];
    const html = `<!DOCTYPE html>
<html lang="en"${BOTH(file) ? ` data-ar="/ar/${at}"` : ''}>
<head>
${head({ S, title, about, address, at, listed, picture: picture ?? 'hall' })}
${BOTH(file) ? TURN : ''}
<link rel="stylesheet" href="/css/site.css">
<link rel="stylesheet" href="/css/pages.css">
${listed ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>\n` : ''}<noscript><style>.inner-page { padding-top: 0 !important; } #more { display: none !important; } .links { display: contents !important; } .top { position: static !important; flex-wrap: wrap; } .top nav, .links { flex-wrap: wrap; }</style></noscript>
<script>addEventListener('error', e => { if ((e.target.src ?? '').includes('/js/')) for (const n of document.querySelectorAll('noscript')) n.outerHTML = n.textContent; }, true); // Something did not load: the page as it is without scripts.</script>
</head>
<body class="${['inner-page', tool ? 'tool' : '', cls].filter(Boolean).join(' ')}">
<a class="skip" href="#main">Skip to the content</a>
${demo ? demoNote + '\n' : ''}${header(d, '/' + at, on, BOTH(file))}
<main id="main" tabindex="-1">
${cls === 'desk' ? '' : notice(d, now)}${crumbs.length ? `<nav class="crumbs" aria-label="You are here"><a href="/">Home</a>${crumbs.map(([n, to]) => ` <span aria-hidden="true">/</span> <a href="${to}">${n}</a>`).join('')}</nav>\n` : ''}${body}
</main>
${footer(d, on)}${tool ? '' : '\n' + dock(d, on)}
<script type="module" src="/js/${script}.js"></script>
</body>
</html>
`;
    list.push({ file, name, about, html, list: listed, tool: tool && BOTH(file) });
  };
  const btn = (to, text, cls = '') => `<a class="btn${cls ? ' ' + cls : ''}" href="${to}">${text}</a>`;
  const hero = (slot, text, h1, line, acts = '', key, own = slot) => `<header class="hero"${e('PICTURES/' + own)}>
  <img src="${pic(slot)}" srcset="${pic(slot, true)} 800w, ${pic(slot)} 1600w" sizes="100vw" width="1600" height="900" alt="${alt(slot, text)}" fetchpriority="high">
  <div class="hero-words">${key ? w(key + '-title', h1, 'h1') + w(key + '-line', line) : `<h1>${h1}</h1>${line}`}${acts ? `<p class="acts">${acts}</p>` : ''}</div>
</header>`;
  const faqJson = items => ({ '@type': 'FAQPage', mainEntity: items.map(({ q, a }) => ({ '@type': 'Question', name: plain(d, q), acceptedAnswer: { '@type': 'Answer', text: plain(d, a) } })) });
  const about = k => FAQ.filter(f => f.about === k), partyFaq = about('party'), visitFaq = about('visit'), passFaq = on ? about('pass') : [];
  const promo = `<section class="strip">${w('promo-title', 'Birthday coming up?', 'h2')}${w('promo-line', 'A private party room, a host and an hour in all the play zones.')}<p class="acts">${btn('/birthdays/book/', 'Plan a party')} <a class="more" href="/birthdays/">See the packages</a></p></section>`;
  const ask = 'Hello Orange Wheels, I have a question about a birthday party.', join = 'Hello Orange Wheels, I would like to join the Orange Club.';

  // ---------------------------------------------------------------- birthdays
  page({
    file: 'birthdays/index.html', name: 'Birthdays', title: `Children’s birthday parties in ${all.Places}`, picture: 'party',
    about: `Birthday parties at Orange Wheels: a private party room, a host, a meal for each child and an hour in all the play zones. ${big(say(PARTY.packages.length))} packages from ${PARTY.from} children and ${say(PARTY.themes.length)} themes.`,
    json: [{ '@type': 'Service', name: 'Children’s birthday party at Orange Wheels', serviceType: 'Birthday party', provider: { '@id': S.url + '/#org' }, areaServed: ['Dubai', 'Abu Dhabi', 'Sharjah'], description: PARTY.includes.map(t => plain(d, t)).join('. '), hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Birthday packages', itemListElement: PARTY.packages.map(p => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: p.name, description: plain(d, p.line) } })) } }],
    body: `${hero('party', 'A children’s birthday party in a private room: a balloon arch, a tall cake with candles, a host in an orange shirt and children at long tables.', 'Their birthday, all looked after', 'A private room, a host and an hour in all the play zones. You bring the birthday child.', `${btn('/birthdays/book/', 'Plan a party')} ${btn(wa(ask), 'Ask on WhatsApp', 'plain')}`, 'birthdays')}
<section class="band split">
  <div><h2>In every party</h2>
    ${ticks('PARTY/includes', PARTY.includes)}
    ${w('tabby-line', 'You can pay in instalments with Tabby.', 'p', ' class="note"')}</div>
  ${detail('cake', CAKE)}
</section>
<section class="band deep packs"><h2>${big(say(PARTY.packages.length))} packages</h2><p class="lead">They start at ${PARTY.from} children. ${PARTY.packages.some(p => p.price?.weekday) ? 'The planner shows what yours would cost.' : 'Tell us your date and we’ll send you the price.'}</p>
  <ul>${PARTY.packages.map(p => `<li${e('PARTY/packages/' + p.id)}><h3>${esc(p.name)}</h3><p>${rich(p.line)}</p>${p.price?.weekday ? `<p class="fact">${aed(p.price.weekday)} per child${p.price.weekend && p.price.weekend !== p.price.weekday ? `, ${aed(p.price.weekend)} at weekends` : ''}</p>` : ''}${p.id === 'ultra' ? '<p class="fact">Orange Club members get 15% off this one.</p>' : ''}<a class="more" href="/birthdays/book/#${p.id}">Plan with ${esc(p.name)}</a></li>`).join('')}</ul>
</section>
<section class="band themes-band">${w('themes-title', 'Pick a theme, then change anything you like', 'h2')}
  <ul class="gallery">${PARTY.themes.map(t => `<li><a href="/birthdays/book/#${t.id}"><img src="/media/party/${t.id}-s.webp" alt="" width="400" height="300" loading="lazy"><span>${esc(t.name)}</span></a></li>`).join('')}</ul>
</section>
<section class="band yellow"><h2>How it works</h2>
  <ol class="steps"><li><h3>Send a request</h3><p>Branch, date and how many children. It takes about a minute.</p></li><li><h3>We check the room</h3><p>The branch looks at the date and answers with the price, on WhatsApp or by phone.</p></li><li><h3>The date is yours</h3><p>As soon as we have confirmed it and received the deposit. Then we plan the details together.</p></li></ol>
  <p class="acts">${btn('/birthdays/book/', 'Plan a party', 'dark')}</p>
</section>
<section class="band faq"><div><h2>Birthday questions</h2>
    <h3 class="quiet">What costs extra</h3>${prices(PARTY.extras, 'PARTY/extras')}</div>
  <div>${faq(partyFaq)}</div>
</section>`,
  });

  // ---------------------------------------------------------------- the birthday planner
  const branchOptions = (test, extra = '', why = '') => `<option value="">Choose a branch</option>${extra}${[...new Set(BRANCHES.map(b => b.city))].map(c => [c, BRANCHES.filter(b => b.city === c && !b.closed && (test(b) || why))]).filter(([, l]) => l.length).map(([c, l]) => `<optgroup label="${c}">${l.map(b => (test(b) ? `<option value="${b.id}">${esc(b.name)}</option>` : `<option disabled>${esc(b.name)}: ${why}</option>`)).join('')}</optgroup>`).join('')}`;
  const field = (id, label, input, hint = '') => `<div class="field" data-field="${id}"><label for="${id}">${label}</label>${hint ? `<p class="hint" id="${id}-hint">${hint}</p>` : ''}${input}<p class="wrong" id="${id}-wrong" hidden></p></div>`;
  const group = (id, legend, inside, hint = '') => `<fieldset class="field" data-field="${id}" aria-describedby="${hint ? id + '-hint ' : ''}${id}-wrong"><legend>${legend}</legend>${hint ? `<p class="hint" id="${id}-hint">${hint}</p>` : ''}${inside}<p class="wrong" id="${id}-wrong" hidden></p></fieldset>`;
  const stepper = (id, value, max, label, min = 0) => `<span class="stepper"><button type="button" data-less="${id}" aria-label="One less: ${label}">−</button><input id="${id}" name="${id}" type="text" inputmode="numeric" autocomplete="off" value="${value}" data-min="${min}" data-max="${max}" aria-describedby="${id}-wrong"><button type="button" data-plus="${id}" aria-label="One more: ${label}">+</button></span>`;
  // One line: what it is on the left, how many on the right.
  const row = (id, label, hint, input) => `<div class="field row" data-field="${id}"><label for="${id}">${label}${hint ? ` <small>${hint}</small>` : ''}</label>${input}<p class="wrong" id="${id}-wrong" hidden></p></div>`;
  page({
    file: 'birthdays/book/index.html', name: 'Plan a party', title: 'Plan a birthday party | Orange Wheels', picture: 'party', script: 'party', tool: true, crumbs: [['Birthdays', '/birthdays/']],
    about: 'Plan a birthday party at Orange Wheels in about a minute: branch, date and number of children. The branch checks the room and replies with the price.',
    body: `<div class="planner">
<div class="ask">
  <h1>Plan a party</h1>
  <noscript><p>This planner needs JavaScript. You can also ask on <a href="${wa(ask)}">WhatsApp</a> or call ${call}.</p></noscript>
  <p class="heed" id="asked" hidden></p>
  <form id="party" novalidate hidden>
    <p class="where" id="where" role="status"></p>
    <section class="step" data-step="1"><h2 tabindex="-1" class="sr">The party</h2>
      ${group('theme', 'Theme', `<div class="reel"><label><input type="radio" name="theme" value="help" checked><span><img src="/media/party/orange-s.webp" alt="" width="400" height="300">Not sure yet</span></label>${PARTY.themes.map(t => `<label><input type="radio" name="theme" value="${t.id}"><span><img src="/media/party/${t.id}-s.webp" alt="" width="400" height="300">${esc(t.name)}</span></label>`).join('')}</div>`)}
      <div class="pair">${field('child', 'Birthday child', '<input id="child" name="child" autocomplete="off" maxlength="40" placeholder="First name, if you like" aria-describedby="child-wrong">')}
      ${field('age', 'Turning', stepper('age', 5, 12, 'age', 1))}</div>
      ${field('branch', 'Branch', `<select id="branch" name="branch" aria-required="true" aria-describedby="branch-wrong">${branchOptions(b => b.parties !== false, '<option value="help">Help me choose</option>')}</select>`)}
      <div class="pair">${field('day', 'Date', '<input id="day" name="day" type="date" aria-required="true" aria-describedby="day-wrong">')}
      ${field('children', 'Children', stepper('children', PARTY.from, PARTY.most, 'children', 1))}</div>
      <p class="hint" id="few" role="status"></p>
    </section>
    <section class="step" data-step="2" hidden><h2 tabindex="-1">Where do we send the price?</h2>
      ${field('name', 'Your name', '<input id="name" name="name" autocomplete="name" maxlength="80" aria-required="true" aria-describedby="name-wrong">')}
      ${field('mobile', 'Mobile number', '<input id="mobile" name="mobile" type="tel" autocomplete="tel" maxlength="40" placeholder="050 123 4567" aria-required="true" aria-describedby="mobile-hint mobile-wrong">', 'We answer on WhatsApp.')}
      <details class="extra" id="extra"><summary>Add details <small>package, time, cake, a note</small></summary>
        ${group('pack', 'Package', `<div class="cards">${PARTY.packages.map(p => `<label class="card"><input type="radio" name="pack" value="${p.id}"><span><strong>${esc(p.name)}</strong> ${rich(p.line)}</span></label>`).join('')}<label class="card"><input type="radio" name="pack" value="help" checked><span><strong>Help me choose</strong> We talk it through with you.</span></label></div>`)}
        ${group('time', 'Time of day', '<div class="chips" id="times"></div>', 'A party takes about two hours: one to play, one in the party room.')}
        ${row('adults', 'Extra adults', `${aed(PARTY.extras.find(x => x.id === 'adult').price)} each. One comes free with each child`, stepper('adults', 0, 100, 'extra adults'))}
        ${group('extras', 'Bringing something of your own?', PARTY.extras.filter(x => x.id !== 'adult').map(x => `<label class="check"><input type="checkbox" name="extras" value="${x.id}"> <span>${esc(x.name)}, ${aed(x.price)}</span></label>`).join(''))}
        ${field('note', 'Anything else?', '<textarea id="note" name="note" rows="3" maxlength="600" aria-describedby="note-hint"></textarea>', 'Allergies, another theme, a surprise.')}
        ${field('email', 'Email', '<input id="email" name="email" type="email" autocomplete="email" maxlength="120" aria-describedby="email-wrong">')}
        <label class="check"><input type="checkbox" name="language" value="ar"> <span>Please answer in Arabic <span lang="ar" dir="rtl">بالعربية</span></span></label>
      </details>
      <p class="trap" aria-hidden="true"><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></p>
      <label class="check"><input type="checkbox" name="news"> <span>Send me offers and events now and then</span></label>
    </section>
    <p class="failed" id="failed" role="alert" hidden></p>
    <div class="moves"><button type="button" class="btn line" id="back" hidden>Back</button><button type="submit" class="btn" id="next">Next</button></div>
    <p class="hint" id="under" hidden>This is a request, not a booking yet. <a id="wa" href="${wa(ask)}" target="_blank" rel="noopener">Send it from my WhatsApp instead</a>. <a href="/privacy/">How we handle your details</a>.</p>
  </form>
  <section class="sent" id="sent" hidden></section>
</div>
<aside class="side" aria-label="Your party so far">
  <div class="scene"><img id="scene" src="/media/party/orange.webp" alt="" width="1440" height="810"><svg id="banner" viewBox="0 0 1600 900" aria-hidden="true"></svg></div>
  <h2 id="side-title">Your party</h2><dl id="sum"></dl>
  <p class="hint">A picture of the idea. Rooms differ from branch to branch.</p>
</aside>
</div>`,
  });

  // ---------------------------------------------------------------- play passes: one screen, three choices, pay
  const kids = PLAY.filter(p => p.pass === 'child'), baby = PLAY.find(p => p.pass === 'baby'), adult = PLAY.find(p => p.pass === 'adult'), most = d.PASSES.most;
  page({
    file: 'passes/index.html', name: 'Play passes', title: 'Buy a play pass online | Orange Wheels', picture: 'front', script: 'passes', tool: true, listed: on,
    about: 'Buy Stay N Play online, show the QR code at the desk and go straight in. Good all day at the branch you choose.',
    json: on ? [faqJson(passFaq)] : [],
    body: `<div class="planner shop">
<div class="ask">
  ${w('passes-title', 'Pay now, walk straight in', 'h1')}
  <p class="lead">Show the code at the desk and get your wristbands. <a href="/passes/my/">My passes</a></p>
  <noscript><p>Buying online needs JavaScript. You can always pay at the desk: walk in, there is no need to book.</p></noscript>
  <p class="closed" id="closed" hidden>Passes are not on sale online yet. Walk in as usual and pay at the desk: <a href="/locations/">find your nearest branch</a>.</p>
  <p class="heed" id="have" hidden></p>
  <p class="failed" id="failed" role="alert" hidden></p>
  <form id="shop" novalidate hidden>
    ${field('branch', 'Branch', `<select id="branch" name="branch" aria-required="true" aria-describedby="branch-wrong">${branchOptions(b => b.passes !== false, '', 'pay at the desk')}</select>`)}
    ${group('day', 'Day', '<div class="chips" id="days"></div><input id="day" name="day" type="date" aria-label="Another day" hidden>')}
    ${group('long', 'How long', `<div class="chips wide">${kids.map((p, i) => `<label><input type="radio" name="long" value="${p.id}"${i ? '' : ' checked'}><span>${esc(p.name)}<small>${aed(p.price)}</small></span></label>`).join('')}</div>`)}
    <fieldset class="field" data-field="items" aria-describedby="items-wrong"><legend>Who</legend>
      ${row('kids', 'Children', '18 months or more', stepper('kids', 1, most, 'children'))}
      ${row('babies', 'Babies', `17 months and under, two hours, ${aed(baby.price)}`, stepper('babies', 0, most, 'babies'))}
      ${row('extra', 'Extra adults', `${aed(adult.price)} each. One comes in with each child`, stepper('extra', 0, most, 'extra adults'))}
      <p class="wrong" id="items-wrong" hidden></p></fieldset>
    <div class="paybar"><p class="total"><span class="sr">Total</span> <strong id="total" aria-live="polite">AED 0</strong> <small id="what"></small></p><button type="submit" class="btn" id="pay">Pay</button></div>
    <p class="hint">A pass can be moved to another day, but not refunded. By paying you accept the <a href="#rules">pass rules</a> and the <a href="${termsLink(d)}">terms</a>. You pay on the payment provider’s own secure page, by card, Apple Pay or Google Pay. We never see your card.</p>
  </form>
</div>
<aside class="side rules" id="rules" tabindex="-1"><h2>Pass rules</h2>
  ${ticks('WORDS/pass-rules', (d.WORDS['pass-rules'] ?? RULES).split('\n'))}
  <h3 class="quiet">Questions</h3>${faq(about('pass'))}
</aside>
</div>`,
  });
  page({
    file: 'passes/my/index.html', name: 'My passes', title: 'My passes | Orange Wheels', picture: 'front', script: 'my', tool: true, listed: false, crumbs: [['Play passes', '/passes/']], about: 'Your play passes.',
    body: `<div class="mine"><h1 id="my-title" tabindex="-1">My passes</h1>
  <noscript><p>Your pass needs JavaScript to show. The email we sent you has the code as well, or call ${call}.</p></noscript>
  <p class="failed" id="failed" role="alert" hidden></p>
  <section id="pass" hidden></section>
  <section id="passes" hidden></section>
  <form id="ask-code" novalidate hidden><h2 id="ask-title">Bought on another phone?</h2><p>Enter the email address you paid with. We send you a code, no password needed.</p>${field('email', 'Email', '<input id="email" type="email" autocomplete="email" aria-required="true" aria-describedby="email-wrong">')}<button class="btn" type="submit">Send me a code</button></form>
  <form id="give-code" novalidate hidden><p class="lead">If there are passes for <strong id="to"></strong>, a code is on its way there. It is good for ten minutes.</p><p>Nothing arrives? You may have paid with another address, for example with Apple Pay.</p>${field('code', 'Code', '<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="9" aria-required="true" aria-describedby="code-wrong">')}<button class="btn" type="submit">Show my passes</button> <button class="link" type="button" id="resend">Send a new code</button> <button class="link" type="button" id="again">Use another address</button></form>
  <p class="acts" id="more-passes"><button type="button" class="more" id="all-passes" hidden>All my passes</button> <a class="more" href="/passes/">Buy a pass</a></p></div>`,
  });
  page({
    file: 'staff/index.html', name: 'Desk', title: 'Desk | Orange Wheels', picture: 'front', script: 'desk', tool: true, listed: false, cls: 'desk', about: 'For the team at the desk.',
    body: `<div class="mine"><h1>Desk</h1><noscript><p>The desk needs JavaScript.</p></noscript>
  <p class="failed" id="failed" role="alert" hidden></p>
  <form id="enter" novalidate hidden>${field('branch', 'Branch', `<select id="branch">${branchOptions(b => b.passes !== false)}</select>`)}${field('pin', 'PIN', '<input id="pin" type="password" inputmode="numeric" autocomplete="off" aria-describedby="pin-wrong">')}<button class="btn" type="submit">Open the desk</button></form>
  <section id="desk" hidden><p class="at"><strong id="at"></strong> <button type="button" class="link" id="leave">Close the desk</button></p>
    <p class="heed good" id="news" role="status" hidden></p>
    <section id="found" aria-live="assertive" tabindex="-1"></section>
    <div class="camera"><video id="video" playsinline muted hidden></video><button type="button" class="btn" id="camera">Scan with the camera</button></div>
    <form id="typed" novalidate>${field('code', 'Or scan with a hand scanner, or type the code', '<input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="OW-XXXXXXXX" aria-describedby="code-wrong">')}<button class="btn line" type="submit">Look up</button></form></section></div>`,
  });

  // ---------------------------------------------------------------- locations
  page({
    file: 'locations/index.html', name: 'Locations', title: `Locations and opening hours in ${all.Places} | Orange Wheels`, picture: 'front',
    about: `${all.Count} Orange Wheels indoor play areas in the UAE, with opening hours, directions and which ones are open right now.`,
    json: BRANCHES.map(b => place(d, b, now)),
    body: `<section class="band places top-band">
  <header>${w('locations-title', 'Find your branch', 'h1')}${w('locations-line', 'Walk in, there is no need to book. Hours can change on public holidays, so call 800 ORANGE before setting out specially.')}</header>
  ${filter(d)}
  ${coastMap(on)}
  ${branchList(d, 2)}
  <p class="none" id="none" hidden></p>
</section>
${promo}`,
  });
  for (const b of BRANCHES) {
    const near = BRANCHES.filter(x => x.city === b.city && x !== b && !x.closed), hours = sayHours(b.hours), soon = specials(b, now), sells = on && b.passes !== false && !b.closed;
    page({
      file: `locations/${b.id}/index.html`, name: b.name, title: `Orange Wheels ${b.name}, ${b.city}: indoor play for children`, picture: 'front', crumbs: [['Locations', '/locations/']], json: [place(d, b, now)],
      about: `Indoor play area for children from ${AGES} at ${b.name}, ${b.city}. ${b.where}. ${b.closed ? 'Closed until further notice.' : `${hours.join(', ')}. No booking needed.`}`,
      body: `${hero(mineOr(d, b), `The Orange Wheels entrance at ${esc(b.name)}.`, `Orange Wheels ${esc(b.name)}`, `<p>${esc(b.where)}, ${b.city}</p><p class="now big" id="now"></p>`, `${btn(map(b), 'Directions')} ${sells ? btn(`/passes/#${b.id}`, 'Buy a play pass', 'plain') : btn(`tel:${S.dial}`, 'Call 800 ORANGE', 'plain')}`, '', 'at-' + b.id)}
<section class="band split even" data-branch="${b.id}"${e('BRANCHES/' + b.id)}>
  <div><h2>Opening hours</h2>
    ${b.closed ? '<p class="heed">This branch is closed until further notice.</p>' : `<table class="hours-table"><tbody>${WEEK.map((n, i) => `<tr data-day="${i}"><th scope="row">${n}</th><td>${sayOpen(span(b.hours.split(' ')[i]))}</td></tr>`).join('')}</tbody></table>
    ${soon.length ? `<h3 class="quiet">Different on</h3><dl class="prices">${soon.map(([day, h]) => `<div data-until="${day}T23:59:59+04:00"><dt>${sayDay(day, { year: undefined })}</dt><dd>${h === 'closed' ? 'Closed' : sayOpen(span(h))}</dd></div>`).join('')}</dl>` : '<p class="note">Hours can change on public holidays.</p>'}`}</div>
  <div><h2>What it costs</h2>${w('per-line', 'Prices are for each child.', 'p', ' class="per"')}${prices(PLAY.filter(p => ['play-2h', 'play-half', 'play-full', 'baby-2h'].includes(p.id)), 'PLAY')}
    ${w('adults-line', ADULTS, 'p', ' class="note"')}<p>${b.closed ? '' : 'No booking. Walk in whenever we are open. '}<a class="more" href="/prices/">All prices</a></p></div>
</section>
${b.note || b.tips ? `<section class="band yellow split even"${e('BRANCHES/' + b.id)}>${b.tips ? `<div><h2>Getting here</h2><p>${rich(b.tips)}</p></div>` : ''}${b.note ? `<div><h2>Good to know</h2><p>${rich(b.note)}</p></div>` : ''}</section>\n` : ''}<section class="band deep split even"><div><h2>What you’ll find inside</h2><p>Every branch is laid out a little differently. If one thing matters most to your child, call ${call} and ask.</p></div>
  <dl class="rooms">${rooms(ROOMS)}</dl></section>
${b.parties !== false && !b.closed ? `<section class="strip"><h2>A birthday at ${esc(b.name)}?</h2>${w('promo-line', 'A private party room, a host and an hour in all the play zones.')}<p class="acts">${btn(`/birthdays/book/#${b.id}`, 'Plan a party')} <a class="more" href="${wa(`Hello Orange Wheels ${b.name}, `)}">Ask on WhatsApp</a></p></section>` : ''}
${near.length ? `<section class="band"><h2>Also in ${b.city}</h2><ul class="near">${near.map(x => `<li><a href="/locations/${x.id}/">${esc(x.name)}</a> <span>${esc(x.where)}</span></li>`).join('')}</ul></section>` : '<section class="band"><h2>Other emirates</h2><p><a class="more" href="/locations/">All locations</a></p></section>'}`,
    });
  }

  // ---------------------------------------------------------------- prices
  page({
    file: 'prices/index.html', name: 'Prices', title: 'Prices: Stay N Play, Drop N Shop and workshops | Orange Wheels', picture: 'town',
    about: `What a visit to Orange Wheels costs. Two hours of play cost AED ${one('play-2h')}, a half day AED ${one('play-half')} and a full day AED ${one('play-full')}. Babies and toddlers of 17 months and under pay AED ${one('baby-2h')}.`,
    json: [{ '@type': 'OfferCatalog', name: 'Play at Orange Wheels', itemListElement: [...PLAY.map(p => offer('Stay N Play: ' + p.name.toLowerCase(), p.price)), ...DROP.map(p => offer('Drop N Shop: ' + p.name.toLowerCase(), p.price)), offer('Two-hour workshop combo', one('workshop')), offer('Two-hour workshop combo with a meal', one('workshop-meal')), offer('Orange Club membership, one month', MEMBERSHIP.price)] }],
    body: `${hero('town', 'O-Town: an indoor street with an orange tree, a bakery, a fruit shop and a red barn, and children at play.', 'What a visit costs', 'No booking needed. Walk in whenever we are open.', on ? btn('/passes/', 'Buy a play pass') : btn('/locations/', 'Find a branch'), 'prices')}
<section class="band split even">
  <div><h2>Stay N Play</h2>${w('stay-line', 'Come in together. They play, and you join in or take a table at the Orange Café.')}${w('per-line', 'Prices are for each child.', 'p', ' class="per"')}${prices(PLAY, 'PLAY')}${w('adults-line', ADULTS, 'p', ' class="note"')}</div>
  <div><h2>Drop N Shop</h2>${w('drop-line', 'Leave them with our Playmates, the play staff, and get your errands done.')}${prices(DROP, 'DROP')}<p class="fact">Call ${call} first to check the arrangements for your child’s age.</p></div>
</section>
<section class="band yellow split even"><div><h2>Workshops</h2>${prices(WORKSHOP, 'WORKSHOP')}</div>
  <div><h2>Coming often?</h2><p>The Orange Club is ${price('MEMBERSHIP/price', MEMBERSHIP.price)} a month for one child, with two hours of play every day.</p><p class="acts">${btn('/membership/', 'See the club', 'dark')}</p></div></section>
${promo}`,
  });

  // ---------------------------------------------------------------- membership
  const often = Math.floor(MEMBERSHIP.price / one('play-2h')) + 1, nth = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][often] ?? often + 'th';
  page({
    file: 'membership/index.html', name: 'Membership', title: `Orange Club membership, AED ${MEMBERSHIP.price} a month | Orange Wheels`, picture: 'soft',
    about: `The Orange Club: two hours of play every day for one child, for AED ${MEMBERSHIP.price} a month, at any UAE location except Global Village.`,
    json: [offer('Orange Club membership, one month', MEMBERSHIP.price)],
    body: `${hero('soft', 'A large climbing frame with nets, tunnels and a rope bridge, and children climbing.', 'The Orange Club', 'Two hours of play, every day. {member} a month for one child.', btn(wa(join), 'Join on WhatsApp'), 'membership')}
<section class="band split"><div><h2>What you get</h2>${ticks('MEMBERSHIP/gives', MEMBERSHIP.gives)}</div>
  ${detail('balls', BALLS)}</section>
<section class="band yellow"><h2>When does it pay off?</h2><p class="lead">For a child of 18 months or more, from the ${nth} visit in a month. ${often === 1 ? 'One visit of two hours is' : `${big(say(often))} visits of two hours are`} ${aed(one('play-2h') * often)}, and the club is ${price('MEMBERSHIP/price', MEMBERSHIP.price)}.${MEMBERSHIP.price > one('play-2h') * 4.4 ? ' If you come once a week, single visits cost less.' : ''}</p><p class="acts">${btn(wa(join), 'Join on WhatsApp', 'dark')} ${btn(`tel:${S.dial}`, 'Call 800 ORANGE', 'plain')}</p></section>`,
  });

  // ---------------------------------------------------------------- what's on
  page({
    file: 'whats-on/index.html', name: 'What’s on', title: 'What’s on: camps, workshops and events | Orange Wheels', picture: 'hall',
    about: `Weekday clubs, camps, workshops and events for children at Orange Wheels in ${all.Places}.`,
    json: EVENTS.filter(x => x.at.length).map(x => ({ '@type': 'Event', name: x.name, startDate: `${x.from}T${x.starts}:00+04:00`, endDate: `${x.to}T${x.ends}:00+04:00`, eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', description: plain(d, x.text), image: `${S.url}/assets/share/hall.jpg`, organizer: { '@id': S.url + '/#org' }, location: x.at.map(id => BRANCHES.find(b => b.id === id)).filter(Boolean).map(b => ({ '@type': 'Place', name: `Orange Wheels ${b.name}`, address: address(b) })) })),
    body: `${hero('hall', 'The middle of the play hall: two Playmates in orange shirts, two parents and a group of children laugh and wave.', 'What’s on', 'Weekday clubs, camps, workshops and one-off days.', '', 'events')}
<section class="band" id="whats-on"${e('EVENTS')}><ul class="posters all">
${[...CLUBS.map(c => club(c, 2, true)), ...EVENTS.map(x => event(x, 2, true))].join('\n')}
</ul></section>
<section class="band yellow"><h2>Also at Orange Wheels</h2><dl class="rooms"><div><dt>Workshops</dt><dd>A two-hour workshop combo is ${price('WORKSHOP/workshop', one('workshop'))}, or ${price('WORKSHOP/workshop-meal', one('workshop-meal'))} with a meal.</dd></div></dl><p class="acts">${btn(S.social.Instagram, 'News on Instagram', 'dark')}</p></section>`,
  });

  // ---------------------------------------------------------------- the play zones
  ZONES.forEach((z, i) => { const next = ZONES[(i + 1) % ZONES.length]; page({
    file: `zones/${z.at}/index.html`, name: z.name, title: `${z.name}: indoor play | Orange Wheels`, picture: z.picture, about: z.about,
    body: `${hero(z.picture, z.alt, z.h1, z.line, `${on ? btn('/passes/', 'Buy a play pass') : btn('/locations/', 'Find a branch')} ${btn('/prices/', 'See the prices', 'plain')}`, 'zone-' + z.at)}
<section class="band zone"><div class="split"><div class="moving"><img src="${pic(z.picture, true)}" srcset="${pic(z.picture, true)} 800w, ${pic(z.picture)} 1600w" sizes="(max-width: 860px) 92vw, 640px" width="1600" height="900" alt="${z.film}" loading="lazy">${mine(z.picture) ? '' : `<video src="/media/loops/${z.picture}.mp4" muted loop playsinline preload="none" width="1280" height="720" aria-hidden="true" tabindex="-1"></video>`}</div>
  <div><h2>What there is to do</h2><ul class="ticks">${z.todo.map(t => `<li>${t}</li>`).join('')}</ul></div></div>
  <h2>What it helps your child with</h2><dl class="rooms three">${z.gives.map(([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`).join('')}</dl></section>
<section class="band yellow"><h2>Before you come</h2><p class="lead">Walk in whenever we are open, there is no need to book. Every branch is laid out a little differently, so call ${call} if you are coming for this zone in particular.</p><p class="acts">${btn('/locations/', 'Find a branch', 'dark')} ${btn(`/zones/${next.at}/`, `Next: ${next.name}`, 'plain')}</p></section>
${promo}`,
  }); });

  // ---------------------------------------------------------------- questions
  page({
    file: 'questions/index.html', name: 'Questions', title: 'Questions and answers for parents | Orange Wheels', picture: 'cafe',
    about: 'Prices, ages, booking, leaving your child, birthdays and school visits: the questions parents ask most, answered.', json: [faqJson([...visitFaq, ...passFaq, ...partyFaq])],
    body: `<section class="band top-band faq"><div>${w('questions-title', 'Questions before you come', 'h1')}<p>Something else? Call ${call} or <a href="${wa('Hello Orange Wheels, I have a question.')}">write on WhatsApp</a>.</p></div>
  <div${e('FAQ')}><h2 class="small-head">Your visit</h2>${faq(visitFaq)}
  ${passFaq.length ? `<h2 class="small-head">Play passes</h2>${faq(passFaq)}` : ''}
  <h2 class="small-head">Birthdays</h2>${faq(partyFaq)}</div></section>
${promo}`,
  });

  // ---------------------------------------------------------------- schools
  page({
    file: 'schools/index.html', name: 'School visits', title: 'School and nursery visits | Orange Wheels', picture: 'windmill',
    about: 'Bring your class or nursery group to Orange Wheels: role play, climbing and crafts for children up to eight, at locations across the UAE.',
    body: `${hero('windmill', 'The windmill in O-Town with two slides, and children climbing and playing around it.', 'Bring the whole class', 'Role play, climbing and crafts for groups of children up to eight.', `${btn(wa('Hello Orange Wheels, I would like to plan a school or nursery visit.\n\nSchool or nursery: \nNumber of children: \nAges: \nBranch: \nDay that suits: '), 'Plan a visit on WhatsApp')} ${btn(`tel:${S.dial}`, 'Call 800 ORANGE', 'plain')}`, 'schools')}
<section class="band split even"><div><h2>What they can do</h2><dl class="rooms">${rooms(ROOMS.filter(x => !['party', 'toddlers'].includes(x.id)))}</dl></div>
  <div><h2>What we need to know</h2><ul class="ticks"><li>How many children, and how old they are</li><li>How many teachers come along</li><li>Which branch is easiest for the bus</li><li>A day that suits, and a second one</li><li>Any allergies, if the children eat with us</li></ul><p class="note">We then send you a plan and the price for your group.</p></div></section>`,
  });

  // ---------------------------------------------------------------- about and contact
  page({
    file: 'about/index.html', name: 'About us', title: 'About Orange Wheels: indoor play in the UAE', picture: 'hall',
    about: `Orange Wheels is a group of ${all.count} indoor play areas in the United Arab Emirates for children from ${AGES}, with role play, soft play, a toddler corner and a café.`,
    json: [org(S, BRANCHES)],
    body: `${hero('hall', 'The middle of the play hall: two Playmates in orange shirts, two parents and a group of children laugh and wave in front of the big timber tree.', 'A town for small people', `{Count} indoor play areas in the UAE, for children from ${AGES}.`, btn('/', 'Take the walk through'), 'about')}
<section class="band split even"><div><h2>Orange Wheels in short</h2><dl class="prices facts"><div><dt>What it is</dt><dd>Indoor play areas with a café</dd></div><div><dt>For whom</dt><dd>Children from ${AGES}</dd></div><div><dt>Where</dt><dd>${big(all.where)}</dd></div><div><dt>Two hours of play</dt><dd>${price('PLAY/play-2h', one('play-2h'))}</dd></div><div><dt>Booking</dt><dd>Not needed to play</dd></div><div><dt>Phone</dt><dd>${call} (${S.phoneDigits})</dd></div></dl></div>
  <div><h2>The rooms</h2><dl class="rooms">${rooms(ROOMS)}</dl></div></section>
<section class="band deep"><h2>The Playmates</h2>${w('playmates-line', 'That is what we call our play staff. They lead activities for each age, watch over every area, and look after your child when you use Drop N Shop.', 'p', ' class="lead"')}<p class="acts"><a class="more" href="${S.careers}">Work with us</a></p></section>
${promo}`,
  });
  page({
    file: 'contact/index.html', name: 'Contact', title: 'Contact Orange Wheels: phone, WhatsApp and branches', picture: 'front',
    about: `Call Orange Wheels on 800 ORANGE (${S.phoneDigits}), write on WhatsApp, or find the address of your branch.`, json: [org(S, BRANCHES)],
    body: `<section class="band top-band"><h1>Talk to us</h1>
  <ul class="ways"><li><h2>Call</h2><p class="big-number"><a href="tel:${S.dial}">${S.phoneShown}</a></p><p>${S.phoneDigits}. Best for today’s questions, lost property and Drop N Shop.</p></li>
  <li><h2>WhatsApp</h2><p class="acts">${btn(wa('Hello Orange Wheels, '), 'Write to us')}</p><p>Best for birthdays, membership and school visits.</p></li>
  <li><h2>Come by</h2><p class="acts">${btn('/locations/', 'All locations', 'dark')}</p><p>With hours, directions and what is open right now.</p></li></ul>
  <p class="note">${Object.entries(S.social).map(([n, to]) => `<a href="${to}">${n}</a>`).join(' &nbsp; ')} &nbsp; <a href="${S.careers}">Careers</a></p></section>
${promo}`,
  });

  // ---------------------------------------------------------------- privacy, and the terms once they are here
  page({
    file: 'privacy/index.html', name: 'Privacy', title: 'How this website handles your details | Orange Wheels', picture: 'front', about: 'What this website stores about you, why, for how long, and how to have it deleted.',
    body: `<section class="band top-band text"><h1>How we handle your details</h1><p class="note">Last changed on ${sayDay('2026-12-29', { weekday: undefined })}. ${S.legal}.</p>
  <h2>When you only look around</h2><p>We do not ask who you are. While you are on the website, your browser remembers which advert or website brought you here, so that we can tell which ones help. That note is gone when you close the tab, unless you send us a request, when it is sent along. It also remembers the branch and the language you chose last, to save you a step next time. That stays in your browser. If you tap “Nearest to me” on the map and allow it, your browser works out the distance to our branches by itself. We never receive your location.</p>
  <h2>When you plan a birthday</h2><p>We receive what you fill in: your name and mobile number, your email if you give it, the first name of the birthday child if you give it, their age, and your wishes. We use it to answer you and to plan the party. The branch you chose sees it. What you have typed is also kept in your own browser until you send it or close the tab.</p>
  <h2>When you buy a play pass</h2><p>You pay with the payment provider, on their page. They pass on your name, email address and mobile number, and tell us that you paid. We never see your card number. Your pass is also kept in the browser you opened it with, so that it works without a connection, until its day is over. If you sign in to see your passes, a cookie keeps you signed in for 30 days, or until you sign out.</p>
  <h2>WhatsApp</h2><p>If you write to us there, WhatsApp’s own rules apply as well.</p>
  <h2>Measuring and adverts</h2><p>If you agree when we ask, tools from Google, Meta, TikTok or Snapchat measure which pages and adverts work. If you say no, they are not loaded. <button type="button" class="link" data-choices hidden>Change my choice</button></p>
  <h2>How long we keep it</h2><p>Birthday requests for about a year, so that we can plan the next one with you. Sales for as long as tax law asks. Passes that were never paid for, 30 days.</p>
  <h2>Your rights</h2><p>You can ask what we have about you, have it corrected or deleted, and stop our messages at any time. Call ${call} or <a href="${wa('Hello Orange Wheels, I have a question about my personal details.')}">write on WhatsApp</a>.</p></section>`,
  });
  if (d.WORDS.terms) page({
    file: 'terms/index.html', name: 'Terms', title: 'Terms and conditions | Orange Wheels', picture: 'front', about: 'The terms and conditions for visits, birthday parties, membership and play passes at Orange Wheels.',
    body: `<section class="band top-band text"><h1>Terms and conditions</h1><div${e('WORDS/terms')}>${d.WORDS.terms.split(/\n+/).filter(Boolean).map(t => (/^#{1,3} /.test(t) ? `<h2>${rich(t.replace(/^#+ /, ''))}</h2>` : `<p>${rich(t)}</p>`)).join('')}</div></section>`,
  });

  // ---------------------------------------------------------------- not found
  page({
    file: '404.html', name: 'Not found', title: 'This page is not here | Orange Wheels', picture: 'front', listed: false, about: 'This page is not here.',
    body: `<section class="band top-band"><h1>This page has rolled away</h1><p class="lead">It may have moved when we got our new website.</p><p class="acts">${btn('/', 'Home')} ${btn('/locations/', 'Locations', 'plain')} ${btn('/birthdays/', 'Birthdays', 'plain')} ${btn('/prices/', 'Prices', 'plain')}</p></section>`,
  });
  list.at(-1).anywhere = true; // It is shown at any address, so its links have to start at the top of the website.
  return list;
}

// ---------------------------------------------------------------- shared by all pages, and by the home page
const RULES = 'Come at any time on your day, while your branch is open. Your play time starts when you come in\nShow the QR code at the desk. Each child gets a wristband\nNot everyone there yet? We only count those who come in\nAn adult stays with the children. For Drop N Shop, ask at the desk\nCan’t come that day? Message us before it begins, and we move your pass to another day or branch\nPasses are not refunded';
const demoNote = '<aside class=\"demo-note\" aria-label=\"Preview\">Preview, with made-up payments. Also have a look at the <a href="/admin/">control room</a> and the <a href="/staff/">desk</a>.</aside>';
// ---- two languages. The pages for the team are only in English.
const HERE = () => (lang === 'ar' ? '/ar/' : '/'), BOTH = file => !/^(staff|admin|404)/.test(file);
const switcher = at => `<a class="lang" href="/ar${at}" lang="ar" hreflang="ar" data-lang="ar">العربية</a>`;
// Phones and computers set to Arabic get the Arabic page, unless they have chosen English before.
export const TURN = `<script data-turn>(h => { let s; try { s = localStorage.getItem('ow-lang'); } catch {} if (/^"?ar/i.test(s || (navigator.languages || [])[0] || navigator.language || '')) location.replace(h.dataset.ar + location.search + location.hash); })(document.documentElement)</script>\n`;
const mapLink = b => b.map || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`Orange Wheels ${b.name} ${b.city}`);
const mineOr = (d, b) => (d.PICTURES['at-' + b.id] ? 'at-' + b.id : 'front');
const termsLink = d => (d.WORDS.terms ? '/terms/' : d.SITE.terms);
const specials = (b, now) => Object.entries(b.special ?? {}).filter(([day]) => day >= today(now) && day <= addDays(today(now), 60)).sort();
const offer = (name, price) => ({ '@type': 'Offer', name, price, priceCurrency: 'AED', availability: 'https://schema.org/InStock' });
const address = b => ({ '@type': 'PostalAddress', streetAddress: `${b.name}, ${b.where}`, addressLocality: b.city, addressCountry: 'AE' });
const org = (S, branches) => ({ '@type': 'Organization', '@id': S.url + '/#org', name: S.name, legalName: S.legal, url: S.url + '/', logo: S.url + '/assets/icon-512.png', telephone: S.phone, sameAs: Object.values(S.social), contactPoint: { '@type': 'ContactPoint', telephone: S.phone, contactType: 'customer service', areaServed: 'AE', availableLanguage: ['en', 'ar'] }, ...(branches && { department: branches.map(b => ({ '@id': `${S.url}/locations/${b.id}/#place` })) }) });
const place = (d, b, now) => {
  const S = d.SITE, week = b.hours.split(' '), time = h => `${String(Math.floor(h % 24)).padStart(2, '0')}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`, both = h => { const [a, z] = span(h); return { opens: time(a), closes: z === 24 ? '23:59' : time(z) }; }, play = d.PLAY.map(p => p.price);
  return { '@type': 'EntertainmentBusiness', '@id': `${S.url}/locations/${b.id}/#place`, name: `Orange Wheels ${b.name}`, url: `${S.url}/locations/${b.id}/`, image: d.PICTURES['at-' + b.id] ? `${S.url}/${d.PICTURES['at-' + b.id].src}.webp` : S.url + '/media/pages/front.webp', telephone: S.phone, priceRange: `AED ${Math.min(...play)} to AED ${Math.max(...play)}`, currenciesAccepted: 'AED', address: address(b), parentOrganization: { '@id': S.url + '/#org' }, hasMap: mapLink(b),
    ...(b.closed ? {} : { openingHoursSpecification: [...new Set(week)].map(h => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: WEEK.filter((_, i) => week[i] === h), ...both(h) })) }),
    ...(!b.closed && specials(b, now).length > 0 && { specialOpeningHoursSpecification: specials(b, now).map(([day, h]) => ({ '@type': 'OpeningHoursSpecification', validFrom: day, validThrough: day, ...(h === 'closed' ? { opens: '00:00', closes: '00:00' } : both(h)) })) }) };
};
const head = ({ S, title, about, address: at, at: path, listed, picture }) => `<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${esc(about)}">
${listed ? `<link rel="canonical" href="${at}">\n<link rel="alternate" hreflang="en" href="${S.url}/${path}"><link rel="alternate" hreflang="ar" href="${S.url}/ar/${path}"><link rel="alternate" hreflang="x-default" href="${S.url}/${path}">\n<meta name="robots" content="index, follow, max-image-preview:large">` : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="website"><meta property="og:site_name" content="${S.name}"><meta property="og:locale" content="en_AE">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}"><meta property="og:url" content="${at}">
<meta property="og:image" content="${S.url}/assets/share/${picture}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#d5381b">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="apple-touch-icon" href="/assets/icon-180.png"><link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/assets/fonts/fredoka.woff2" as="font" type="font/woff2" crossorigin>`;
// One line that somebody in the control room wants every visitor to read. It goes by itself at the end of its last day.
const notice = (d, now) => { const n = d.NOTICE, over = n.until && n.until < today(now), { rich, e } = tools(d); return !n.text || over ? '' : `<aside aria-label="Notice" class="notice"${n.until ? ` data-until="${n.until}T23:59:59+04:00"` : ''}${e('NOTICE')}>${rich(n.text)}${n.link ? ` <a href="${esc(n.link)}">Read more</a>` : ''}</aside>\n`; };
const LINKS = [['Locations', '/locations/'], ['Prices', '/prices/'], ['What’s on', '/whats-on/'], ['Birthdays', '/birthdays/'], ['Membership', '/membership/'], ['Questions', '/questions/']];
const header = (d, here, on, both) => `<header class="top" id="top">
  <a class="logo" href="/" aria-label="Orange Wheels, home"><img src="/assets/logo.svg" alt="Orange Wheels" width="132" height="70"></a>
  <nav aria-label="Main">
    <button id="more" type="button" aria-expanded="false" aria-controls="links">Menu</button>
    <div class="links" id="links">
      ${[...LINKS.slice(0, 2), ...(on ? [['Play passes', '/passes/']] : []), ...LINKS.slice(2)].map(([n, to]) => `<a href="${to}"${here.startsWith(to) ? ' aria-current="page"' : ''}>${n}</a>`).join('\n      ')}
      ${on ? '<a href="/passes/my/" class="menu-only">My passes</a>\n      ' : ''}<a href="/schools/" class="menu-only">School visits</a>
      <a href="https://wa.me/${d.SITE.whatsapp}" class="menu-only">WhatsApp</a>
      <a href="tel:${d.SITE.dial}" class="menu-only">Call ${d.SITE.phoneShown}</a>
    </div>
    ${both ? switcher(here) + '\n    ' : ''}<a class="btn line call" href="tel:${d.SITE.dial}"><i>Call </i><span>${d.SITE.phoneShown}</span></a>
    <a class="btn book" href="/birthdays/book/">Plan a party</a>
  </nav>
</header>`;
// On a phone: the three things people come for, always under the thumb.
const ICON = { find: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>', cake: '<path d="M4 20h16M5 20v-7h14v7M5 16c2.300 1.600 4.700 1.600 7 0 2.300 1.600 4.700 1.600 7 0M12 13V9M12 5.500v.500"/>', pass: '<path d="M4 7h16v3.500a1.700 1.700 0 0 0 0 3V17H4v-3.500a1.700 1.700 0 0 0 0-3ZM14 7.500v9" /></path>', call: '<path d="M6.500 4h3l1.500 4-2 1.500a11 11 0 0 0 5.500 5.500l1.500-2 4 1.500v3A2 2 0 0 1 18 19.500 14.500 14.500 0 0 1 4.500 6a2 2 0 0 1 2-2Z"/>' };
const dock = (d, on) => `<nav class="dock" aria-label="Quick actions">${[['/locations/', 'find', 'Locations'], on ? ['/passes/', 'pass', 'Play passes'] : [`tel:${d.SITE.dial}`, 'call', 'Call'], ['/birthdays/book/', 'cake', 'Plan a party']].map(([to, icon, n]) => `<a href="${to}"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[icon].replace('</path>', '')}</svg>${n}</a>`).join('')}</nav>`;
const footer = (d, on) => { const S = d.SITE; return `<footer>
  <div class="foot">
    <p class="big"><a href="tel:${S.dial}">${S.phoneShown}</a><span>${S.phoneDigits}</span></p>
    ${footLinks(d, on)}
  </div>
</footer>`; };
const footLinks = (d, on) => { const S = d.SITE; return `<nav aria-label="Pages">${[...LINKS, ...(on ? [['Play passes', '/passes/'], ['My passes', '/passes/my/']] : []), ['School visits', '/schools/']].map(([n, to]) => `<a href="${to}">${n}</a>`).join(' ')}</nav>
    <nav aria-label="Contact and social"><a href="/contact/">Contact</a> <a href="https://wa.me/${S.whatsapp}">WhatsApp</a> ${Object.entries(S.social).map(([n, to]) => `<a href="${to}">${n}</a>`).join(' ')}</nav>
    <nav aria-label="More"><a href="/about/">About us</a> <a href="${S.careers}">Careers</a> <a href="/privacy/">Privacy</a> <a href="${termsLink(d)}">Terms</a> ${switcher('/')} <button type="button" class="link" data-choices hidden>Cookie choices</button></nav>
    <p class="small">© ${S.updated.slice(0, 4)} ${S.legal}. The film, the pictures and the people in them are computer-generated, modelled on our real play areas. Every branch is laid out a little differently.</p>`; };
const filter = d => { const cities = [...new Set(d.BRANCHES.map(b => b.city))], n = c => d.BRANCHES.filter(b => b.city === c).length, short = { 'Abu Dhabi': 'f-ad', Dubai: 'f-dxb', Sharjah: 'f-shj' }; return `<fieldset class="filter" id="filter" hidden>
    <legend class="sr">Show locations</legend>
    <label><input type="radio" name="city" value="all" id="f-all" checked><span>All <i>${d.BRANCHES.length}</i></span></label>
    <label><input type="radio" name="city" value="open" id="f-open"><span>Open now <i id="open-count"></i></span></label>
${cities.map(c => `    <label><input type="radio" name="city" value="${cityId(c)}" id="${short[c] ?? 'f-' + cityId(c)}"><span>${c} <i>${n(c)}</i></span></label>`).join('\n')}
  </fieldset>
  <p class="count sr" id="count" role="status"></p>`; };
// The map is drawn by js/coast.js. fold: the list goes behind a button once the map is there.
const coastMap = (on, fold) => `<div class="coast" id="coast"${on ? ' data-passes' : ''}${fold ? ' data-fold' : ''} hidden><div class="stage"></div><div class="side-card"></div></div>`;
const branchList = (d, h = 3) => `<div id="list">
${[...new Set(d.BRANCHES.map(b => b.city))].map(c => `  <section class="emirate"><h${h}>${c}</h${h}>
  <ul class="list">
${d.BRANCHES.filter(b => b.city === c).map(b => `    <li data-city="${cityId(c)}" data-id="${b.id}" data-e="BRANCHES/${b.id}">
      <h${h + 1}><a href="/locations/${b.id}/">${esc(b.name)}</a></h${h + 1}><p class="where">${esc(b.where)}</p>
      <details class="week" open><summary>Opening hours</summary><p class="hours">${b.closed ? 'Closed for now' : sayHours(b.hours).join('<br>')}</p></details></li>`).join('\n')}
  </ul></section>`).join('\n')}
  </div>`;

// The home page is written by hand (index.html). Only two things in it come from here: what stands between <!-- made: x -->
// and <!-- /made -->, and the text of everything with data-e="WORDS/...", once it was changed in the control room.
export const HOME = { title: d => `Orange Wheels: indoor play for children in ${tokens(d).Places}` };
export function home(d, html, { demo = false, now = new Date() } = {}) {
  const S = d.SITE, on = d.PASSES.on || demo, all = tokens(d), { e, rich, price, prices, faq, ticks, club, event } = tools(d), EVENTS = running(d, now);
  const about = `Indoor play for children from ${S.ages}, at ${all.areas} across ${all.places}. Walk through the rooms, find your nearest and plan a birthday.`;
  const made = {
    head: `${head({ S, title: HOME.title(d), about, address: S.url + HERE(), at: '', listed: true, picture: 'front' })}
${TURN}<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebSite', '@id': S.url + '/#website', url: S.url + '/', name: S.name, inLanguage: ['en', 'ar'], publisher: { '@id': S.url + '/#org' } }, org(S, d.BRANCHES), ...d.BRANCHES.map(b => place(d, b, now))] }).replace(/</g, '\\u003c')}</script>`,
    'pass-link': on ? '<a href="/passes/">Play passes</a> <a href="/passes/my/" class="menu-only">My passes</a>' : '',
    demo: demo ? demoNote : '',
    notice: notice(d, now),
    filter: filter(d), map: coastMap(on, true), list: branchList(d),
    stay: prices(d.PLAY, 'PLAY'), drop: prices(d.DROP, 'DROP'),
    workshops: `<p class="also"><strong>Workshops:</strong> a two-hour combo is ${price('WORKSHOP/workshop', d.WORKSHOP[0].price)}, or ${price('WORKSHOP/workshop-meal', d.WORKSHOP[1].price)} with a meal.</p>`,
    pass: on ? `<p class="acts pass-line"><a class="btn" href="/passes/">Buy a play pass</a> <span>Pay now, show the code at the desk and walk straight in.</span></p>` : '',
    events: `<section class="band" id="whats-on" tabindex="-1"${e('EVENTS')}>\n  <div class="show"><div class="show-head"><h2>What’s on</h2></div>\n  <ul class="posters">\n${[...CLUBS.map(c => club(c, 3)), ...EVENTS.slice(0, 6).map(x => event(x, 3))].join('\n')}\n  </ul></div>\n  <p><a class="more" href="/whats-on/">Everything that is on</a></p>\n</section>`,
    'events-link': '<a href="#whats-on">What’s on</a>',
    includes: ticks('PARTY/includes', d.PARTY.includes), themes: `<p class="themes">${d.PARTY.themes.map(t => esc(t.name)).join(lang === 'en' ? ', ' : '، ')}</p>`,
    extras: prices(d.PARTY.extras, 'PARTY/extras').replace('class="prices"', 'class="extras"'),
    club: `<p class="price"><strong>${price('MEMBERSHIP/price', d.MEMBERSHIP.price)}</strong> <span>a month, for one child</span></p>\n    ${ticks('MEMBERSHIP/gives', d.MEMBERSHIP.gives)}`,
    faq: faq(d.FAQ.filter(f => f.home), true), foot: footLinks(d, on), dock: dock(d, on),
  };
  html = html.replace(/(<span data-e="WORDS\/home-line">)[^.]*\./, (_, a) => `${a}${said(`${all.Areas} across ${all.places}`)}.`); // As many as there are now.
  for (const [name, text] of Object.entries(made)) {
    const from = `<!-- made: ${name} -->`, a = html.indexOf(from), b = html.indexOf('<!-- /made -->', a);
    if (a < 0 || b < 0) throw new Error(`The home page has no place for "${name}"`);
    html = html.slice(0, a + from.length) + (text.includes('\n') ? '\n' + text.trimEnd() + '\n' : text) + html.slice(b);
  }
  // Elements with data-e="WORDS/..." hold nothing but text. What was changed goes in; the rest stays as it is written there.
  html = html.replace(/(<(\w+)[^>]* data-e="WORDS\/([\w-]+)"[^>]*>)[^<]*(<\/\2>)/g, (whole, open, tag, key, close) => (key in d.WORDS ? open + rich(d.WORDS[key]) + close : whole));
  for (const slot of ['cake', 'balls']) if (d.PICTURES[slot]) html = html.replace(new RegExp(`src="media/detail/${slot}\\.webp" alt="[^"]*"`), () => `src="${d.PICTURES[slot].src}.webp" alt="${esc(d.PICTURES[slot].alt)}"`);
  return html;
}
