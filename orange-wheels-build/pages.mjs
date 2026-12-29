// The words and the layout of every page. Facts come from data.mjs. Links between pages start with "/"; build.mjs makes
// them relative.
const esc = t => String(t).replace(/&(?!\w+;)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const plain = t => t.replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, '');
const cityId = c => c.toLowerCase().replace(' ', '-');

export function pages(d, { on, demo }) {
  const { SITE: S, BRANCHES, PLAY, DROP, WORKSHOP, MEMBERSHIP, PARTY, EVENTS, ROOMS, FAQ, AGES } = d;
  const wa = text => `https://wa.me/${S.whatsapp}${text ? '?text=' + encodeURIComponent(text) : ''}`, aed = n => `AED&nbsp;${n}`;
  const map = b => 'https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(`Orange Wheels ${b.name} ${b.city}`);
  const call = `<a href="tel:${S.dial}">${S.phoneShown}</a>`;
  const list = [];

  const page = ({ file, name, title, about, body, picture, crumbs = [], json = [], script = 'page', listed = true, tool = false, cls = '' }) => {
    const address = S.url + '/' + file.replace(/index\.html$/, ''), trail = [['Home', '/'], ...crumbs, [name, address.slice(S.url.length)]];
    const graph = [{ '@type': 'WebPage', '@id': address, url: address, name: title, description: about, inLanguage: 'en', isPartOf: { '@id': S.url + '/#website' }, about: { '@id': S.url + '/#org' }, dateModified: S.updated },
      { '@type': 'BreadcrumbList', itemListElement: trail.map(([n, to], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: S.url + to })) }, ...(json.some(j => j['@id']?.endsWith('/#org')) ? [] : [org(S)]), ...json];
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
${head({ S, title, about, address, listed, picture: picture ?? 'hall' })}
<link rel="stylesheet" href="/css/site.css">
<link rel="stylesheet" href="/css/pages.css">
${listed ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>\n` : ''}<noscript><style>#more { display: none !important; } .links { display: contents !important; } .top { position: static !important; flex-wrap: wrap; } .top nav, .links { flex-wrap: wrap; }</style></noscript>
</head>
<body class="${['inner-page', tool ? 'tool' : '', cls].filter(Boolean).join(' ')}">
<a class="skip" href="#main">Skip to the content</a>
${demo ? '<p class="demo-note">Preview. Payments and passes here are made up: no money is taken and nothing is sent.</p>\n' : ''}${header(d, '/' + file.replace(/index\.html$/, ''), on)}
<main id="main" tabindex="-1">
${crumbs.length ? `<nav class="crumbs" aria-label="You are here"><a href="/">Home</a>${crumbs.map(([n, to]) => ` <span aria-hidden="true">/</span> <a href="${to}">${n}</a>`).join('')}</nav>\n` : ''}${body}
</main>
${footer(d, on)}
<script type="module" src="/js/${script}.js"></script>
</body>
</html>
`;
    list.push({ file, name, about, html, list: listed });
  };
  const hero = (pic, alt, h1, lead, acts = '') => `<header class="hero">
  <img src="/media/pages/${pic}.webp" srcset="/media/pages/${pic}-s.webp 800w, /media/pages/${pic}.webp 1600w" sizes="100vw" width="1600" height="900" alt="${esc(alt)}" fetchpriority="high">
  <div class="hero-words"><h1>${h1}</h1><p>${lead}</p>${acts ? `<p class="acts">${acts}</p>` : ''}</div>
</header>`;
  const btn = (to, text, cls = '') => `<a class="btn${cls ? ' ' + cls : ''}" href="${to}">${text}</a>`;
  const prices = rows => `<dl class="prices">${rows.map(r => `<div><dt>${r.name}</dt><dd>${aed(r.price)}</dd></div>`).join('')}</dl>`;
  const faq = items => items.map(([q, a]) => `<details><summary>${q}</summary><p>${a.replace('800 ORANGE', call)}</p></details>`).join('\n    ');
  const faqJson = items => ({ '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
  const partyFaq = FAQ.filter(f => f[2] === 'party'), visitFaq = FAQ.filter(f => f[2] === 'visit'), passFaq = on ? FAQ.filter(f => f[2] === 'pass') : [];
  const promo = `<section class="strip"><h2>Birthday coming up?</h2><p>A private party room, a host and an hour in every play zone.</p><p class="acts">${btn('/birthdays/book/', 'Plan a party')} <a class="more" href="/birthdays/">See the packages</a></p></section>`;

  // ---------------------------------------------------------------- birthdays
  page({
    file: 'birthdays/index.html', name: 'Birthdays', title: 'Children’s birthday parties in Dubai and Abu Dhabi | Orange Wheels', picture: 'party',
    about: `Birthday parties at Orange Wheels: a private party room, a host, a meal for each child and an hour in all the play zones. Three packages from ${PARTY.from} children and six themes.`,
    json: [{ '@type': 'Service', name: 'Children’s birthday party at Orange Wheels', serviceType: 'Birthday party', provider: { '@id': S.url + '/#org' }, areaServed: ['Dubai', 'Abu Dhabi', 'Sharjah'], description: PARTY.includes.join('. '), hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Birthday packages', itemListElement: PARTY.packages.map(p => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: p.name, description: p.line } })) } }, faqJson(partyFaq)],
    body: `${hero('party', 'A children’s birthday party in a private room: a balloon arch, a tall cake with candles, a host in an orange shirt and children at long tables.', 'Their birthday, all looked after', 'A private room, a host and an hour in every play zone. You bring the birthday child.', `${btn('/birthdays/book/', 'Plan a party')} ${btn(wa('Hello Orange Wheels, I have a question about a birthday party.'), 'Ask on WhatsApp', 'plain')}`)}
<section class="band split">
  <div><h2>In every party</h2>
    <ul class="ticks">${PARTY.includes.map(t => `<li>${t}</li>`).join('')}</ul>
    <p class="note">You can pay in instalments with Tabby.</p></div>
  <img src="/media/detail/cake.webp" alt="A three-tier birthday cake in pale orange buttercream, decorated with orange slices, with its candles lit." width="1600" height="1200" loading="lazy">
</section>
<section class="band deep packs"><h2>Three packages</h2><p class="lead">They start at ${PARTY.from} children. Tell us your date and we send you the price.</p>
  <ul>${PARTY.packages.map((p, i) => `<li><h3>${p.name}</h3><p>${p.line}</p>${p.price ? `<p class="fact">${aed(p.price.weekday)} per child, ${aed(p.price.weekend)} at weekends</p>` : ''}${i === 2 ? '<p class="fact">Orange Club members get 15% off this one.</p>' : ''}<a class="more" href="/birthdays/book/#${p.id}">Plan with ${p.name}</a></li>`).join('')}</ul>
</section>
<section class="band themes-band"><h2>Pick a theme, then change anything you like</h2>
  <ul class="gallery">${PARTY.themes.map(t => `<li><a href="/birthdays/book/#${t.id}"><img src="/media/party/${t.id}-s.webp" alt="" width="400" height="300" loading="lazy"><span>${t.name}</span></a></li>`).join('')}</ul>
</section>
<section class="band yellow"><h2>How it works</h2>
  <ol class="steps"><li><h3>Send your wish</h3><p>Branch, date, how many children and a theme. It takes about two minutes.</p></li><li><h3>We check the room</h3><p>The branch looks at the date and answers with the price, on WhatsApp or by phone.</p></li><li><h3>The date is yours</h3><p>As soon as we have confirmed it and received the deposit. Then we plan the details together.</p></li></ol>
  <p class="acts">${btn('/birthdays/book/', 'Plan a party', 'dark')}</p>
</section>
<section class="band faq"><div><h2>Birthday questions</h2>
    <h3 class="quiet">What costs extra</h3><dl class="prices">${PARTY.extras.map(x => `<div><dt>${x.name}</dt><dd>${aed(x.price)}</dd></div>`).join('')}</dl></div>
  <div>${faq(partyFaq)}</div>
</section>`,
  });

  // ---------------------------------------------------------------- the birthday planner
  const branchOptions = (test, extra = '') => `<option value="">Choose a branch</option>${extra}${[...new Set(BRANCHES.map(b => b.city))].map(c => `<optgroup label="${c}">${BRANCHES.filter(b => b.city === c && test(b)).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}</optgroup>`).join('')}`;
  const field = (id, label, input, hint = '') => `<div class="field" data-field="${id}"><label for="${id}">${label}</label>${hint ? `<p class="hint" id="${id}-hint">${hint}</p>` : ''}${input}<p class="wrong" id="${id}-wrong" hidden></p></div>`;
  const group = (id, legend, inside, hint = '') => `<fieldset class="field" data-field="${id}"><legend>${legend}</legend>${hint ? `<p class="hint">${hint}</p>` : ''}${inside}<p class="wrong" id="${id}-wrong" hidden></p></fieldset>`;
  const stepper = (id, value, max, label) => `<span class="stepper"><button type="button" data-less="${id}" aria-label="One less: ${label}">−</button><input id="${id}" name="${id}" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="${value}" data-max="${max}" aria-describedby="${id}-wrong"><button type="button" data-plus="${id}" aria-label="One more: ${label}">+</button></span>`;
  const person = (mail, mailHint) => `${field('name', 'Your name', '<input id="name" name="name" autocomplete="name" maxlength="80" aria-describedby="name-wrong">')}
      ${field('mobile', 'Mobile number', '<input id="mobile" name="mobile" type="tel" autocomplete="tel" maxlength="24" placeholder="050 123 4567" aria-describedby="mobile-wrong">')}
      ${field('email', mail, '<input id="email" name="email" type="email" autocomplete="email" maxlength="120" aria-describedby="email-wrong">', mailHint)}`;
  page({
    file: 'birthdays/book/index.html', name: 'Plan a party', title: 'Plan a birthday party | Orange Wheels', picture: 'party', script: 'party', tool: true, crumbs: [['Birthdays', '/birthdays/']],
    about: 'Plan a birthday party at Orange Wheels in about two minutes: branch, date, number of children, package and theme. The branch checks the room and replies with the price.',
    body: `<div class="planner">
<div class="ask">
  <h1>Plan a party</h1>
  <noscript><p>This planner needs JavaScript. You can also ask on <a href="${wa('Hello Orange Wheels, I would like to ask about a birthday party.')}">WhatsApp</a> or call ${call}.</p></noscript>
  <form id="party" novalidate hidden>
    <p class="where" id="where" role="status"></p><div class="bar" aria-hidden="true"><i id="bar"></i></div>
    <section class="step" data-step="1"><h2 tabindex="-1">When and where</h2>
      ${field('branch', 'Branch', `<select id="branch" name="branch" aria-describedby="branch-wrong">${branchOptions(b => b.parties !== false, '<option value="help">Help me choose</option>')}</select>`)}
      ${field('day', 'Date', '<input id="day" name="day" type="date" aria-describedby="day-hint day-wrong">', `At least ${PARTY.notice} days from now. Sooner than that? Call ${call}.`)}
      ${group('time', 'Start time', '<div class="chips" id="times"></div>', 'A party takes about two hours: one to play, one in the party room.')}
      <label class="check"><input type="checkbox" id="flexible" name="flexible"> <span>I can move a day or two if that date is taken</span></label>
    </section>
    <section class="step" data-step="2" hidden><h2 tabindex="-1">The birthday child</h2>
      ${field('child', 'First name', '<input id="child" name="child" autocomplete="off" maxlength="40" aria-describedby="child-wrong">')}
      ${field('age', 'Turning', stepper('age', 5, 12, 'age'))}
      ${field('children', 'How many children, with the birthday child?', stepper('children', PARTY.from, PARTY.most, 'children'), '<span id="few"></span>')}
      ${field('adults', `Extra adults, ${aed(25)} each`, stepper('adults', 0, 100, 'extra adults'), 'One adult comes free with each child.')}
    </section>
    <section class="step" data-step="3" hidden><h2 tabindex="-1">Package and theme</h2>
      ${group('pack', 'Package', `<div class="cards">${PARTY.packages.map(p => `<label class="card"><input type="radio" name="pack" value="${p.id}"><span><strong>${p.name}</strong> ${p.line}</span></label>`).join('')}<label class="card"><input type="radio" name="pack" value="help"><span><strong>Help me choose</strong> We talk it through with you.</span></label></div>`)}
      ${group('theme', 'Theme', `<div class="pictures">${PARTY.themes.map(t => `<label><input type="radio" name="theme" value="${t.id}"><span><img src="/media/party/${t.id}-s.webp" alt="" width="400" height="300" loading="lazy">${t.name}</span></label>`).join('')}</div><label class="check"><input type="radio" name="theme" value="help"> <span>Not sure yet</span></label>`)}
      ${group('extras', 'Bringing something of your own?', PARTY.extras.filter(x => x.id !== 'adult').map(x => `<label class="check"><input type="checkbox" name="extras" value="${x.id}"> <span>${x.name}, ${aed(x.price)}</span></label>`).join(''))}
      ${field('note', 'Anything else?', '<textarea id="note" name="note" rows="3" maxlength="600"></textarea>', 'Allergies, another theme, a surprise. You do not have to fill this in.')}
    </section>
    <section class="step" data-step="4" hidden><h2 tabindex="-1">How do we reach you?</h2>
      ${person('Email, if you like', '')}
      ${group('reply', 'Answer me', '<div class="chips"><label><input type="radio" name="reply" value="whatsapp" checked><span>On WhatsApp</span></label><label><input type="radio" name="reply" value="call"><span>By phone</span></label></div>')}
      ${group('language', 'In', '<div class="chips"><label><input type="radio" name="language" value="en" checked><span>English</span></label><label><input type="radio" name="language" value="ar"><span lang="ar" dir="rtl">العربية</span></label></div>')}
      <p class="trap" aria-hidden="true"><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></p>
      <label class="check"><input type="checkbox" name="news"> <span>Tell me about offers and events now and then. I can stop it at any time.</span></label>
      <p class="hint">We use your details to answer this request. <a href="/privacy/">How we handle them</a>.</p>
    </section>
    <p class="failed" id="failed" role="alert" hidden></p>
    <div class="moves"><button type="button" class="btn line" id="back" hidden>Back</button><button type="submit" class="btn" id="next">Next</button></div>
  </form>
  <section class="sent" id="sent" hidden></section>
</div>
<aside class="side" aria-label="Your party so far">
  <div class="scene"><img id="scene" src="/media/party/orange.webp" alt="" width="1440" height="810"><svg id="banner" viewBox="0 0 1600 900" aria-hidden="true"></svg></div>
  <h2 id="side-title">Your party</h2><dl id="sum"></dl>
  <p class="hint">A picture of the idea. Your room may look different from branch to branch.</p>
</aside>
</div>`,
  });

  // ---------------------------------------------------------------- play passes
  const passItems = PLAY.filter(p => p.pass), passName = { 'play-2h': 'Two hours', 'play-half': 'Half day', 'play-full': 'Full day', 'baby-2h': '17 months and under, two hours', adult: 'Additional adult' };
  page({
    file: 'passes/index.html', name: 'Play passes', title: 'Buy a play pass online | Orange Wheels', picture: 'front', script: 'passes', tool: true, listed: on,
    about: 'Buy Stay N Play online, show the QR code at the desk and go straight in. Choose a branch, a day and a rough time. Good all that day.',
    json: on ? [faqJson(passFaq)] : [],
    body: `<div class="planner">
<div class="ask">
  <h1>Pay now, walk straight in</h1>
  <p class="lead">Buy your play pass here, show the code at the desk and get your wristbands. Have one already? <a href="/passes/my/">My passes</a></p>
  <noscript><p>Buying online needs JavaScript. You can always pay at the desk: walk in, there is no need to book.</p></noscript>
  <p class="closed" id="closed" hidden>Passes are not on sale online yet. Walk in as usual and pay at the desk: <a href="/locations/">find your nearest branch</a>.</p>
  <p class="failed" id="failed" role="alert" hidden></p>
  <form id="shop" novalidate hidden>
    ${field('branch', 'Branch', `<select id="branch" name="branch" aria-describedby="branch-wrong">${branchOptions(b => b.passes !== false)}</select>`)}
    ${group('day', 'Day', '<div class="chips" id="days"></div><input id="day" name="day" type="date" aria-label="Another day" hidden>')}
    ${group('part', 'Roughly when?', '<div class="chips" id="parts"></div>', 'Only a guide for us. Your pass is good all day while we are open.')}
    ${group('items', 'Who is coming?', `<ul class="basket">${passItems.map(p => `<li><span><strong>${passName[p.id]}</strong> ${p.pass === 'child' ? 'for a child of 18 months or more, ' : p.pass === 'adult' ? 'on top of the one with each child, ' : ''}${aed(p.price)}</span>${stepper(p.id, 0, d.PASSES.most, passName[p.id])}</li>`).join('')}</ul>`)}
    ${person('Email', 'Your pass is sent here.')}
    <div class="field" data-field="agreed"><label class="check"><input type="checkbox" id="agreed" name="agreed" aria-describedby="agreed-wrong"> <span>I have read the <a href="#rules">pass rules</a> and the <a href="${S.terms}">terms</a></span></label><p class="wrong" id="agreed-wrong" hidden></p></div>
    <label class="check"><input type="checkbox" name="news"> <span>Tell me about offers and events now and then. I can stop it at any time.</span></label>
    <div class="moves"><p class="total">Total <strong id="total">AED 0</strong></p><button type="submit" class="btn" id="pay">Pay</button></div>
    <p class="hint">You pay on the payment provider’s own secure page. We never see your card. <a href="/privacy/">How we handle your details</a>.</p>
  </form>
</div>
<aside class="side rules" id="rules" tabindex="-1"><h2>Pass rules</h2>
  <ul class="ticks"><li>Good on the day you chose, at the branch you chose, for as long as it is open</li><li>Show the QR code at the desk. Each child gets a wristband</li><li>Not everyone there yet? We only count those who come in</li><li>An adult stays with the children. For Drop N Shop, ask at the desk</li><li>Need another day? Message us before it starts</li></ul>
  <h3 class="quiet">Questions</h3>${faq(FAQ.filter(f => f[2] === 'pass'))}
</aside>
</div>`,
  });
  page({
    file: 'passes/my/index.html', name: 'My passes', title: 'My passes | Orange Wheels', picture: 'front', script: 'my', tool: true, listed: false, crumbs: [['Play passes', '/passes/']], about: 'Your play passes.',
    body: `<div class="mine"><h1 id="my-title">My passes</h1>
  <noscript><p>Your pass needs JavaScript to show. The email we sent you has the code as well, or call ${call}.</p></noscript>
  <p class="failed" id="failed" role="alert" hidden></p>
  <section id="pass" hidden></section>
  <form id="ask-code" novalidate hidden><p class="lead">Enter the email address you bought with. We send you a code, no password needed.</p>${field('email', 'Email', '<input id="email" type="email" autocomplete="email" aria-describedby="email-wrong">')}<button class="btn" type="submit">Send me a code</button></form>
  <form id="give-code" novalidate hidden><p class="lead">We sent a code to <strong id="to"></strong>. It is good for ten minutes.</p>${field('code', 'Code', '<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="9" aria-describedby="code-wrong">')}<button class="btn" type="submit">Show my passes</button> <button class="link" type="button" id="again">Use another address</button></form>
  <section id="passes" hidden></section>
  <p class="acts"><a class="more" href="/passes/">Buy another pass</a></p></div>`,
  });
  page({
    file: 'staff/index.html', name: 'Desk', title: 'Desk | Orange Wheels', picture: 'front', script: 'desk', tool: true, listed: false, cls: 'desk', about: 'For the team at the desk.',
    body: `<div class="mine"><h1>Desk</h1><noscript><p>The desk needs JavaScript.</p></noscript>
  <p class="failed" id="failed" role="alert" hidden></p>
  <form id="enter" novalidate hidden>${field('branch', 'Branch', `<select id="branch">${branchOptions(b => b.passes !== false)}</select>`)}${field('pin', 'PIN', '<input id="pin" type="password" inputmode="numeric" autocomplete="off" aria-describedby="pin-wrong">')}<button class="btn" type="submit">Open the desk</button></form>
  <section id="desk" hidden><p class="at"><strong id="at"></strong> <button type="button" class="link" id="leave">Close the desk</button></p>
    <div class="camera"><video id="video" playsinline muted hidden></video><button type="button" class="btn" id="camera">Scan with the camera</button></div>
    <form id="typed" novalidate>${field('code', 'Or scan with a hand scanner, or type the code', '<input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="OW-XXXXXXXX" aria-describedby="code-wrong">')}<button class="btn line" type="submit">Look up</button></form>
    <section id="found" aria-live="assertive" tabindex="-1"></section></section></div>`,
  });

  // ---------------------------------------------------------------- locations
  page({
    file: 'locations/index.html', name: 'Locations', title: 'Locations and opening hours in Dubai, Abu Dhabi and Sharjah | Orange Wheels', picture: 'front',
    about: 'Twelve Orange Wheels indoor play areas in the UAE, with opening hours, directions and which ones are open right now.',
    json: BRANCHES.map(b => place(d, b)),
    body: `<section class="band places top-band">
  <header><h1>Find your nearest</h1><p>Walk in, there is no need to book. Hours can change on public holidays, so call ${call} (672&nbsp;643) before setting out specially.</p></header>
  ${filter(BRANCHES)}
  ${branchList(d)}
  <p class="none" id="none" hidden>Nothing is open right now. <button type="button" class="link" id="show-all">Show all twelve</button></p>
</section>
${promo}`,
  });
  for (const b of BRANCHES) {
    const near = BRANCHES.filter(x => x.city === b.city && x !== b).slice(0, 4), hours = d.sayHours(b.hours);
    page({
      file: `locations/${b.id}/index.html`, name: b.name, title: `Orange Wheels ${b.name}, ${b.city}: indoor play for children`, picture: 'front', crumbs: [['Locations', '/locations/']], json: [place(d, b)],
      about: `Indoor play area for children from ${AGES} at ${b.name}, ${b.city}. ${b.where}. ${hours.join(', ')}. No booking needed.`,
      body: `${hero('front', 'The Orange Wheels shopfront: a wide glossy red entrance with the name lit up in English and Arabic.', `Orange Wheels ${b.name}`, `${b.where}, ${b.city}`, `${btn(map(b), 'Directions')} ${btn(`tel:${S.dial}`, 'Call 800 ORANGE', 'plain')}`)}
<section class="band split even" data-branch="${b.id}">
  <div><h2>Opening hours</h2><p class="now big" id="now" role="status"></p>
    <table class="hours-table"><tbody>${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((n, i) => { const [a, z] = b.hours.split(' ')[i].split('-').map(Number); return `<tr data-day="${i}"><th scope="row">${n}</th><td>${d.clock(a)} to ${d.clock(z)}</td></tr>`; }).join('')}</tbody></table>
    <p class="note">Hours can change on public holidays.${b.id === 'global-village' ? ' Global Village has its own season and its own entry ticket.' : ''}</p></div>
  <div><h2>What it costs</h2>${prices(PLAY.filter(p => ['play-2h', 'play-half', 'play-full', 'baby-2h'].includes(p.id)))}
    <p>No booking. Walk in whenever we are open. <a class="more" href="/prices/">All prices</a></p>
    ${on && b.passes !== false ? `<p class="acts">${btn(`/passes/#${b.id}`, 'Buy a play pass')}</p>` : ''}</div>
</section>
<section class="band deep split even"><div><h2>What you find inside</h2><p>Every branch is laid out a little differently. If one thing matters most to your child, call ${call} and ask.</p></div>
  <dl class="rooms">${ROOMS.map(([a, t]) => `<div><dt>${a}</dt><dd>${t}</dd></div>`).join('')}</dl></section>
<section class="strip"><h2>A birthday at ${b.name}?</h2><p>A private party room, a host and an hour in every play zone.</p><p class="acts">${btn(`/birthdays/book/#${b.id}`, 'Plan a party')} <a class="more" href="${wa(`Hello Orange Wheels ${b.name}, `)}">Ask on WhatsApp</a></p></section>
${near.length ? `<section class="band"><h2>Also in ${b.city}</h2><ul class="near">${near.map(x => `<li><a href="/locations/${x.id}/">${x.name}</a> <span>${x.where}</span></li>`).join('')}</ul></section>` : `<section class="band"><h2>Other emirates</h2><p><a class="more" href="/locations/">All twelve locations</a></p></section>`}`,
    });
  }

  // ---------------------------------------------------------------- prices
  page({
    file: 'prices/index.html', name: 'Prices', title: 'Prices: Stay N Play, Drop N Shop and workshops | Orange Wheels', picture: 'town',
    about: `What a visit to Orange Wheels costs. Two hours of play are AED ${PLAY[0].price}, a half day AED ${PLAY[1].price} and a full day AED ${PLAY[2].price}. Babies and toddlers of 17 months and under pay AED 65.`,
    json: [{ '@type': 'OfferCatalog', name: 'Play at Orange Wheels', itemListElement: [...PLAY.map(p => offer('Stay N Play: ' + p.name.toLowerCase(), p.price)), ...DROP.map(p => offer('Drop N Shop: ' + p.name.toLowerCase(), p.price)), offer('Two-hour workshop combo', WORKSHOP.alone), offer('Two-hour workshop combo with a meal', WORKSHOP.meal), offer('Orange Club membership, one month', MEMBERSHIP.price)] }],
    body: `${hero('town', 'O-Town: an indoor street with an orange tree, a bakery, a fruit shop and a red barn, and children at play.', 'What a visit costs', 'No booking needed. Walk in whenever we are open.', on ? btn('/passes/', 'Buy a play pass') : btn('/locations/', 'Find your nearest'))}
<section class="band split even">
  <div><h2>Stay N Play</h2><p>Come in together. They play, and you join in or take a table at the Orange Café.</p>${prices(PLAY)}</div>
  <div><h2>Drop N Shop</h2><p>Leave them with our Playmates, the play staff, and get your errands done.</p>${prices(DROP)}<p class="fact">Call ${call} first to check the arrangements for your child’s age.</p></div>
</section>
<section class="band yellow split even"><div><h2>Workshops</h2><dl class="prices"><div><dt>Two-hour workshop combo</dt><dd>${aed(WORKSHOP.alone)}</dd></div><div><dt>The same with a meal</dt><dd>${aed(WORKSHOP.meal)}</dd></div></dl></div>
  <div><h2>Coming often?</h2><p>The Orange Club is ${aed(MEMBERSHIP.price)} a month for one child, with two hours of play every day.</p><p class="acts">${btn('/membership/', 'See the club', 'dark')}</p></div></section>
${promo}`,
  });

  // ---------------------------------------------------------------- membership
  page({
    file: 'membership/index.html', name: 'Membership', title: `Orange Club membership, AED ${MEMBERSHIP.price} a month | Orange Wheels`, picture: 'soft',
    about: `The Orange Club: two hours of play every day for one child, for AED ${MEMBERSHIP.price} a month, at any UAE location except Global Village.`,
    json: [offer('Orange Club membership, one month', MEMBERSHIP.price)],
    body: `${hero('soft', 'A large climbing frame with nets, tunnels and a rope bridge, and children climbing.', 'The Orange Club', `Two hours of play, every day. ${aed(MEMBERSHIP.price)} a month for one child.`, btn(wa('Hello Orange Wheels, I would like to join the Orange Club.'), 'Join on WhatsApp'))}
<section class="band split"><div><h2>What you get</h2><ul class="ticks">${MEMBERSHIP.gives.map(t => `<li>${t}</li>`).join('')}</ul></div>
  <img src="/media/detail/balls.webp" alt="A yellow ball that has rolled out of the ball pit onto the grass, with the climbing frame behind." width="1600" height="1200" loading="lazy"></section>
<section class="band yellow"><h2>When does it pay off?</h2><p class="lead">From the sixth visit in a month. Six visits of two hours are ${aed(PLAY[0].price * 6)}, and the club is ${aed(MEMBERSHIP.price)}.</p><p class="acts">${btn(wa('Hello Orange Wheels, I would like to join the Orange Club.'), 'Join on WhatsApp', 'dark')} ${btn(`tel:${S.dial}`, 'Call 800 ORANGE', 'plain')}</p></section>`,
  });

  // ---------------------------------------------------------------- what's on
  page({
    file: 'whats-on/index.html', name: 'What’s on', title: 'What’s on: camps, workshops and events | Orange Wheels', picture: 'hall',
    about: 'Camps, workshops and events for children at Orange Wheels in Dubai, Abu Dhabi and Sharjah.',
    json: EVENTS.filter(e => e.at).map(e => ({ '@type': 'Event', name: e.name, startDate: `${e.from}T${e.starts}:00+04:00`, endDate: `${e.to}T${e.ends}:00+04:00`, eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', description: plain(e.text), organizer: { '@id': S.url + '/#org' }, location: e.at.map(id => { const b = BRANCHES.find(x => x.id === id); return { '@type': 'Place', name: `Orange Wheels ${b.name}`, address: address(b) }; }) })),
    body: `${hero('hall', 'The middle of the play hall: two Playmates in orange shirts, two parents and a group of children laugh and wave.', 'What’s on', 'Camps, workshops and one-off days.')}
<section class="band" id="whats-on"><div class="two events">${EVENTS.map(e => event(e, S)).join('\n')}</div>
  <p class="lead" data-empty hidden>Nothing special is planned right now. Playing is always on: <a href="/locations/">find your nearest branch</a>.</p></section>
<section class="band yellow"><h2>Every week</h2><dl class="rooms"><div><dt>Workshops</dt><dd>A two-hour workshop combo is ${aed(WORKSHOP.alone)}, or ${aed(WORKSHOP.meal)} with a meal.</dd></div><div><dt>Tinker Tots AM</dt><dd>Our morning programme for toddlers with a parent. In the Orange Club.</dd></div><div><dt>The 5PM Club</dt><dd>Our daily after-school programme. In the Orange Club.</dd></div></dl><p class="acts">${btn('https://instagram.com/orangewheelsuae', 'News on Instagram', 'dark')}</p></section>`,
  });

  // ---------------------------------------------------------------- questions
  const school = 'Can a school or nursery visit?';
  page({
    file: 'questions/index.html', name: 'Questions', title: 'Questions and answers for parents | Orange Wheels', picture: 'cafe',
    about: 'Prices, ages, booking, leaving your child, birthdays and school visits: the questions parents ask most, answered.', json: [faqJson([...visitFaq, ...passFaq, ...partyFaq])],
    body: `<section class="band top-band faq"><div><h1>Questions before you come</h1><p>Something else? Call ${call} or <a href="${wa('Hello Orange Wheels, I have a question.')}">write on WhatsApp</a>.</p></div>
  <div><h2 class="small-head">Your visit</h2>${faq(visitFaq).replace(`<summary>${school}</summary><p>`, `<summary>${school}</summary><p><a href="/schools/">School visits</a>. `)}
  ${passFaq.length ? `<h2 class="small-head">Play passes</h2>${faq(passFaq)}` : ''}
  <h2 class="small-head">Birthdays</h2>${faq(partyFaq)}</div></section>
${promo}`,
  });

  // ---------------------------------------------------------------- schools
  page({
    file: 'schools/index.html', name: 'School visits', title: 'School and nursery visits | Orange Wheels', picture: 'windmill',
    about: 'Bring your class or nursery group to Orange Wheels: role play, climbing and crafts for children up to eight, at twelve locations in the UAE.',
    body: `${hero('windmill', 'The windmill in O-Town with two slides, and children climbing and playing around it.', 'Bring the whole class', 'Role play, climbing and crafts for groups of children up to eight.', `${btn(wa('Hello Orange Wheels, I would like to plan a school or nursery visit.\n\nSchool or nursery: \nNumber of children: \nAges: \nBranch: \nDay that suits: '), 'Plan a visit on WhatsApp')} ${btn(`tel:${S.dial}`, 'Call 800 ORANGE', 'plain')}`)}
<section class="band split even"><div><h2>What they can do</h2><dl class="rooms">${ROOMS.filter(r => !/Party|Toddler/.test(r[0])).map(([a, t]) => `<div><dt>${a}</dt><dd>${t}</dd></div>`).join('')}</dl></div>
  <div><h2>What we need to know</h2><ul class="ticks"><li>How many children, and how old they are</li><li>How many teachers come along</li><li>Which branch is easiest for the bus</li><li>A day that suits, and a second one</li><li>Any allergies, if the children eat with us</li></ul><p class="note">We then send you a plan and the price for your group.</p></div></section>`,
  });

  // ---------------------------------------------------------------- about and contact
  page({
    file: 'about/index.html', name: 'About us', title: 'About Orange Wheels: indoor play in the UAE', picture: 'hall',
    about: `Orange Wheels is a group of twelve indoor play areas in the United Arab Emirates for children from ${AGES}, with role play, soft play, a toddler corner and a café.`,
    json: [org(S, BRANCHES)],
    body: `${hero('hall', 'The middle of the play hall: two Playmates in orange shirts, two parents and a group of children laugh and wave in front of the big timber tree.', 'A town for small people', `Twelve indoor play areas in the UAE, for children from ${AGES}.`, btn('/', 'Take the walk through'))}
<section class="band split even"><div><h2>Orange Wheels in short</h2><dl class="prices facts"><div><dt>What it is</dt><dd>Indoor play areas with a café</dd></div><div><dt>For whom</dt><dd>Children from ${AGES}</dd></div><div><dt>Where</dt><dd>4 in Abu Dhabi, 7 in Dubai, 1 in Sharjah</dd></div><div><dt>Two hours of play</dt><dd>${aed(PLAY[0].price)}</dd></div><div><dt>Booking</dt><dd>Not needed, except for birthdays</dd></div><div><dt>Phone</dt><dd>${call} (${S.phoneDigits})</dd></div></dl></div>
  <div><h2>The rooms</h2><dl class="rooms">${ROOMS.map(([a, t]) => `<div><dt>${a}</dt><dd>${t}</dd></div>`).join('')}</dl></div></section>
<section class="band deep"><h2>The Playmates</h2><p class="lead">That is what we call our play staff. They lead activities for each age, watch over every area, and look after your child when you use Drop N Shop.</p><p class="acts"><a class="more" href="${S.careers}">Work with us</a></p></section>
${promo}`,
  });
  page({
    file: 'contact/index.html', name: 'Contact', title: 'Contact Orange Wheels: phone, WhatsApp and branches', picture: 'front',
    about: `Call Orange Wheels on 800 ORANGE (${S.phoneDigits}), write on WhatsApp, or find the address of your branch.`, json: [org(S, BRANCHES)],
    body: `<section class="band top-band"><h1>Talk to us</h1>
  <ul class="ways"><li><h2>Call</h2><p class="big-number"><a href="tel:${S.dial}">${S.phoneShown}</a></p><p>${S.phoneDigits}. Best for today’s questions, lost property and Drop N Shop.</p></li>
  <li><h2>WhatsApp</h2><p class="acts">${btn(wa('Hello Orange Wheels, '), 'Write to us')}</p><p>Best for birthdays, membership and school visits.</p></li>
  <li><h2>Come by</h2><p class="acts">${btn('/locations/', 'Twelve branches', 'dark')}</p><p>With hours, directions and what is open right now.</p></li></ul>
  <p class="note">${Object.entries(S.social).map(([n, to]) => `<a href="${to}">${n}</a>`).join(' &nbsp; ')} &nbsp; <a href="${S.careers}">Careers</a></p></section>
${promo}`,
  });

  // ---------------------------------------------------------------- privacy
  page({
    file: 'privacy/index.html', name: 'Privacy', title: 'How this website handles your details | Orange Wheels', picture: 'front', about: 'What this website stores about you, why, for how long, and how to have it deleted.',
    body: `<section class="band top-band text"><h1>How we handle your details</h1><p class="note">Last changed on ${new Date(S.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. ${S.legal}.</p>
  <h2>When you only look around</h2><p>We do not ask who you are. While you are on the website, your browser remembers which advert or website brought you here, so that we can tell which ones help. That note is gone when you close the tab, unless you send us a request, when it is sent along.</p>
  <h2>When you plan a birthday</h2><p>We receive what you fill in: your name, mobile number and email, the first name and age of the birthday child, and your wishes. We use it to answer you and to plan the party. The branch you chose sees it. What you have typed is also kept in your own browser until you send it or close the tab.</p>
  <h2>When you buy a play pass</h2><p>We receive your name, mobile number and email, and what you bought. You pay with the payment provider, on their page. They tell us that you paid. We never see your card number.</p>
  <h2>WhatsApp</h2><p>If you write to us there, WhatsApp’s own rules apply as well.</p>
  <h2>Measuring and adverts</h2><p>If you agree when we ask, tools from Google, Meta, TikTok or Snapchat measure which pages and adverts work. If you say no, they are not loaded. <button type="button" class="link" data-choices hidden>Change my choice</button></p>
  <h2>How long we keep it</h2><p>Birthday requests for about a year, so that we can plan the next one with you. Sales for as long as tax law asks. Passes that were never paid for, 30 days.</p>
  <h2>Your rights</h2><p>You can ask what we have about you, have it corrected or deleted, and stop our messages at any time. Call ${call} or <a href="${wa('Hello Orange Wheels, I have a question about my personal details.')}">write on WhatsApp</a>.</p></section>`,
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
const offer = (name, price) => ({ '@type': 'Offer', name, price, priceCurrency: 'AED', availability: 'https://schema.org/InStock' });
const address = b => ({ '@type': 'PostalAddress', streetAddress: `${b.name}, ${b.where}`, addressLocality: b.city, addressCountry: 'AE' });
const org = (S, branches) => ({ '@type': 'Organization', '@id': S.url + '/#org', name: S.name, legalName: S.legal, url: S.url + '/', logo: S.url + '/assets/icon-512.png', telephone: S.phone, sameAs: Object.values(S.social), contactPoint: { '@type': 'ContactPoint', telephone: S.phone, contactType: 'customer service', areaServed: 'AE', availableLanguage: ['en', 'ar'] }, ...(branches && { department: branches.map(b => ({ '@id': `${S.url}/locations/${b.id}/#place` })) }) });
const place = (d, b) => {
  const S = d.SITE, week = b.hours.split(' '), days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], hhmm = h => `${String(h % 24).padStart(2, '0')}:00`;
  return { '@type': 'EntertainmentBusiness', '@id': `${S.url}/locations/${b.id}/#place`, name: `Orange Wheels ${b.name}`, url: `${S.url}/locations/${b.id}/`, image: S.url + '/media/pages/front.webp', telephone: S.phone, priceRange: 'AED 65 to AED 265', currenciesAccepted: 'AED', address: address(b), parentOrganization: { '@id': S.url + '/#org' },
    hasMap: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`Orange Wheels ${b.name} ${b.city}`),
    openingHoursSpecification: [...new Set(week)].map(h => { const [a, z] = h.split('-').map(Number); return { '@type': 'OpeningHoursSpecification', dayOfWeek: days.filter((_, i) => week[i] === h), opens: hhmm(a), closes: z === 24 ? '23:59' : hhmm(z) }; }) };
};
const head = ({ S, title, about, address: at, listed, picture }) => `<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${esc(about)}">
${listed ? `<link rel="canonical" href="${at}">\n<meta name="robots" content="index, follow, max-image-preview:large">` : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="website"><meta property="og:site_name" content="${S.name}"><meta property="og:locale" content="en_AE">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}"><meta property="og:url" content="${at}">
<meta property="og:image" content="${S.url}/assets/share/${picture}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#d5381b">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="apple-touch-icon" href="/assets/icon-180.png"><link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/assets/fonts/fredoka.woff2" as="font" type="font/woff2" crossorigin>`;
const LINKS = [['Locations', '/locations/'], ['Prices', '/prices/'], ['What’s on', '/whats-on/'], ['Birthdays', '/birthdays/'], ['Membership', '/membership/'], ['Questions', '/questions/']];
const header = (d, here, on) => `<header class="top" id="top">
  <a class="logo" href="/" aria-label="Orange Wheels, home"><img src="/assets/logo.svg" alt="" width="132" height="70"></a>
  <nav aria-label="Main">
    <button id="more" type="button" aria-expanded="false" aria-controls="links">Menu</button>
    <div class="links" id="links">
      ${[...LINKS.slice(0, 2), ...(on ? [['Play passes', '/passes/']] : []), ...LINKS.slice(2)].map(([n, to]) => `<a href="${to}"${here.startsWith(to) ? ' aria-current="page"' : ''}>${n}</a>`).join('\n      ')}
      <a href="https://wa.me/${d.SITE.whatsapp}" class="menu-only">WhatsApp</a>
      <a href="tel:${d.SITE.dial}" class="menu-only">Call ${d.SITE.phoneShown}</a>
    </div>
    <a class="btn line call" href="tel:${d.SITE.dial}">Call<span> ${d.SITE.phoneShown}</span></a>
    <a class="btn book" href="/birthdays/book/">Book a party</a>
  </nav>
</header>`;
const footer = (d, on) => { const S = d.SITE; return `<footer>
  <div class="foot">
    <p class="big"><a href="tel:${S.dial}">${S.phoneShown}</a><span>${S.phoneDigits}</span></p>
    <nav aria-label="Pages">${[...LINKS, ...(on ? [['Play passes', '/passes/'], ['My passes', '/passes/my/']] : []), ['School visits', '/schools/']].map(([n, to]) => `<a href="${to}">${n}</a>`).join(' ')}</nav>
    <nav aria-label="Contact and social"><a href="/contact/">Contact</a> <a href="https://wa.me/${S.whatsapp}">WhatsApp</a> ${Object.entries(S.social).map(([n, to]) => `<a href="${to}">${n}</a>`).join(' ')}</nav>
    <nav aria-label="More"><a href="/about/">About us</a> <a href="${S.careers}">Careers</a> <a href="/privacy/">Privacy</a> <a href="${S.terms}">Terms</a> <button type="button" class="link" data-choices hidden>Cookie choices</button></nav>
    <p class="small">${S.legal} 2026. The film, the pictures and the people in them are computer-generated, modelled on our real play areas. Every branch is laid out a little differently.</p>
  </div>
</footer>`; };
const filter = B => { const n = c => B.filter(b => b.city === c).length; return `<fieldset class="filter" id="filter" hidden>
    <legend class="sr">Show locations</legend>
    <label><input type="radio" name="city" value="all" id="f-all" checked><span>All <i>${B.length}</i></span></label>
    <label><input type="radio" name="city" value="open" id="f-open"><span>Open now <i id="open-count"></i></span></label>
    <label><input type="radio" name="city" value="abu-dhabi" id="f-ad"><span>Abu Dhabi <i>${n('Abu Dhabi')}</i></span></label>
    <label><input type="radio" name="city" value="dubai" id="f-dxb"><span>Dubai <i>${n('Dubai')}</i></span></label>
    <label><input type="radio" name="city" value="sharjah" id="f-shj"><span>Sharjah <i>${n('Sharjah')}</i></span></label>
  </fieldset>
  <p class="count sr" id="count" role="status"></p>`; };
const branchList = d => `<div id="list">
${[...new Set(d.BRANCHES.map(b => b.city))].map(c => `  <section class="emirate"><h3>${c}</h3>
  <ul class="list">
${d.BRANCHES.filter(b => b.city === c).map(b => `    <li data-city="${cityId(c)}" data-hours="${b.hours}">
      <h4><a href="/locations/${b.id}/">${b.name}</a></h4><p class="where">${b.where}</p>
      <details class="week" open><summary>Opening hours</summary><p class="hours">${d.sayHours(b.hours).join('<br>')}</p></details></li>`).join('\n')}
  </ul></section>`).join('\n')}
  </div>`;
const event = (e, S) => `    <article data-until="${e.until}">
      <h3>${e.name}</h3>
      <p class="fact">${e.when}</p>
      <p>${e.text}</p>
      <p><a class="more" href="tel:${S.dial}">${e.act}</a></p>
    </article>`;

// The home page is written by hand. Only the parts between <!-- made: x --> and <!-- /made --> come from here.
export function home(d, html, { on }) {
  const S = d.SITE, title = 'Orange Wheels: indoor play for children in Dubai, Abu Dhabi and Sharjah', about = 'Indoor play for children from six months to eight years, at twelve play areas across Abu Dhabi, Dubai and Sharjah. Walk through the rooms, find your nearest and plan a birthday.';
  const made = {
    head: `${head({ S, title, about, address: S.url + '/', listed: true, picture: 'front' })}
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebSite', '@id': S.url + '/#website', url: S.url + '/', name: S.name, inLanguage: 'en', publisher: { '@id': S.url + '/#org' } }, org(S, d.BRANCHES), ...d.BRANCHES.map(b => place(d, b))] }).replace(/</g, '\\u003c')}</script>`,
    list: branchList(d),
    events: d.EVENTS.map(e => event(e, S)).join('\n'),
    pass: on ? `<p class="acts pass-line"><a class="btn" href="/passes/">Buy a play pass</a> <span>Pay now, show the code at the desk and walk straight in.</span></p>` : '',
    'pass-link': on ? '<a href="/passes/">Play passes</a>' : '',
  };
  for (const [name, text] of Object.entries(made)) {
    const from = `<!-- made: ${name} -->`, a = html.indexOf(from), b = html.indexOf('<!-- /made -->', a);
    if (a < 0 || b < 0) throw new Error(`The home page has no place for "${name}"`);
    html = html.slice(0, a + from.length) + (text.includes('\n') ? '\n' + text + '\n' : text) + html.slice(b);
  }
  return html;
}
