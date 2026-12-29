// Everything the website says as a fact, in one place. After a change here, run: node orange-wheels-build/build.mjs
// The pages, the structured data for search engines, the sitemap and llms.txt are all made from it, so they always agree.

export const SITE = {
  name: 'Orange Wheels',
  url: 'https://orangewheels.com',
  phone: '+971800672643', dial: '800672643', phoneShown: '800 ORANGE', phoneDigits: '800 672 643',
  whatsapp: '971800672643',
  legal: 'Orange Wheels Kids Games Hall LLC, Dubai Branch',
  social: { Instagram: 'https://instagram.com/orangewheelsuae', Facebook: 'https://facebook.com/orangewheelsuae', TikTok: 'https://tiktok.com/@orangewheelsuae' },
  careers: 'https://ideacrate.keka.com/careers',
  terms: 'https://orangewheels.com/terms-and-conditions', // Still on the old website. See "Before going live" in the README.
  updated: '2026-12-29',
};

// hours: Monday to Sunday, 24-hour clock in Gulf Standard Time. 24 is midnight, 25 is 1am the next day.
// parties, passes: whether birthday requests and online play passes are offered for this branch.
export const BRANCHES = [
  { id: 'al-raha-mall', name: 'Al Raha Mall', city: 'Abu Dhabi', where: 'Second floor, Raha Beach', hours: '8-20 8-20 8-20 8-20 8-22 10-22 10-22' },
  { id: 'al-wahda-mall', name: 'Al Wahda Mall', city: 'Abu Dhabi', where: 'Ground floor, extension E-19, Al Nahyan', hours: '9-21 9-21 9-21 9-21 9-23 9-23 9-22' },
  { id: 'reem-mall', name: 'Reem Mall', city: 'Abu Dhabi', where: 'Second floor, Reem Island', hours: '9-21 9-21 9-21 9-21 9-24 9-24 9-22' },
  { id: 'al-ain-tower', name: 'Al Ain Tower', city: 'Abu Dhabi', where: 'Khalidiyah Street', hours: '10-20 10-20 10-20 10-20 10-22 10-22 10-20' },
  { id: 'circle-mall', name: 'Circle Mall', city: 'Dubai', where: 'Second floor, Jumeirah Village Circle', hours: '9-22 9-22 9-22 9-22 9-22 9-22 9-22' },
  { id: 'palm-jumeirah-mall', name: 'Palm Jumeirah Mall', city: 'Dubai', where: 'Second floor, E-013, Palm Jumeirah', hours: '9-22 9-22 9-22 9-22 10-24 10-24 9-22' },
  { id: 'town-centre-jumeirah', name: 'Town Centre Jumeirah', city: 'Dubai', where: 'First floor, Jumeirah Beach Road', hours: '9-22 9-22 9-22 9-22 9-22 9-22 9-22' },
  { id: 'nad-al-sheba-mall', name: 'Nad Al Sheba Mall', city: 'Dubai', where: 'Level 3, Nad Al Sheba', hours: '10-22 10-22 10-22 10-22 10-24 10-24 10-23' },
  { id: 'dubai-mall-zabeel', name: 'Dubai Mall Zabeel', city: 'Dubai', where: 'Zabeel Extension, level P6', hours: '10-23 10-23 10-23 10-23 10-24 10-24 10-24' },
  { id: 'global-village', name: 'Global Village', city: 'Dubai', where: 'Gate of the World entrance', hours: '17-24 17-24 17-24 17-24 17-25 17-25 17-24', passes: false }, // The park has its own ticket.
  { id: 'jbr', name: 'JBR', city: 'Dubai', where: 'Rimal 5, plaza level, Jumeirah Beach Residence', hours: '10-20 10-20 10-20 10-20 10-22 10-22 10-22' },
  { id: 'al-mamsha', name: 'Al Mamsha', city: 'Sharjah', where: 'Building SW1', hours: '10-22 10-22 10-22 10-22 10-24 10-24 10-22' },
];

export const AGES = 'six months to eight years';

// Prices in AED. "id" is what the pass shop and the server use.
export const PLAY = [
  { id: 'play-2h', name: 'Two hours', price: 125, pass: 'child' },
  { id: 'play-half', name: 'Half day', price: 210, pass: 'child' },
  { id: 'play-full', name: 'Full day', price: 265, pass: 'child' },
  { id: 'extra-hour', name: 'Each extra hour', price: 55 },
  { id: 'baby-2h', name: '17 months and under, two hours', price: 65, pass: 'baby' },
  { id: 'baby-hour', name: '17 months and under, extra hour', price: 30 },
  { id: 'adult', name: 'Each additional adult', price: 27, pass: 'adult' },
];
export const DROP = [
  { name: 'One hour', price: 125 },
  { name: 'Two hours', price: 230 },
  { name: 'Each extra hour', price: 105 },
];
export const WORKSHOP = { alone: 160, meal: 185 };

export const MEMBERSHIP = {
  price: 739,
  gives: [
    'Two hours of Stay N Play every day, one visit a day',
    'Any location in the UAE except Global Village',
    'Half price on extra hours and workshops',
    '15% off the Ultra birthday package',
    '15% off for brothers and sisters',
    '10% off in the shop and café',
    'Tinker Tots AM, our morning programme for toddlers with a parent',
    'The 5PM Club, our daily after-school programme',
  ],
};

export const PARTY = {
  from: 14, // Children. Packages start here.
  most: 60,
  notice: 3, // Days. A party sooner than this is arranged by phone.
  ahead: 365,
  includes: [
    'The private party room for one hour',
    'One hour in all the play zones',
    'Your own party host and entertainer',
    'A meal and juice for each child',
    'A cake cutting ceremony',
    'Digital invitations you can customise',
    'One adult free with each child',
  ],
  // Prices are left out for now, at the owner's request. To show them, and a running total in the planner, give every
  // package a price for each child: { id: 'orange', ..., price: { weekday: 100, weekend: 120 } }.
  weekend: [5, 6], // Which days cost the weekend price. Monday is 0, so this is Saturday and Sunday
  packages: [
    { id: 'orange', name: 'Orange', line: 'The full party, with a birthday banner and balloons in the room.' },
    { id: 'plus', name: 'Orange Plus', line: 'Adds a balloon garland, a backdrop in your theme and a popcorn cart.' },
    { id: 'ultra', name: 'Orange Ultra', line: 'Adds helium balloons, a star piñata and a craft station for the children.' },
  ],
  themes: [
    { id: 'superhero', name: 'Superhero Adventure' },
    { id: 'princess', name: 'Princess Fantasy' },
    { id: 'sea', name: 'Under the Sea' },
    { id: 'jungle', name: 'Jungle Safari' },
    { id: 'space', name: 'Space Odyssey' },
    { id: 'carnival', name: 'Carnival Extravaganza' },
  ],
  extras: [
    { id: 'adult', name: 'Each extra adult', price: 25 },
    { id: 'cake', name: 'Bringing your own cake', price: 250 },
    { id: 'food', name: 'Bringing your own food', price: 500 },
  ],
};

// Each goes from the page by itself when it ends.
export const EVENTS = [
  { id: 'winter-camp', name: 'Winter camp', from: '2026-12-14', to: '2027-01-01', starts: '09:00', ends: '14:00', until: '2027-01-01T14:00:00+04:00',
    when: 'Monday to Friday, 9am to 2pm, until 1&nbsp;January&nbsp;2027',
    text: 'Three weeks of making, experiments and discovery in Wheely’s Winter Studio, for ages 3 to 10. At Circle Mall, Palm Jumeirah Mall, Town Centre Jumeirah, Nad Al Sheba Mall, Reem Mall, Al Wahda Mall, Al Raha Mall and Al Mamsha.',
    at: ['circle-mall', 'palm-jumeirah-mall', 'town-centre-jumeirah', 'nad-al-sheba-mall', 'reem-mall', 'al-wahda-mall', 'al-raha-mall', 'al-mamsha'], act: 'Call 800 ORANGE for a place' },
  { id: 'lil-chef', name: 'Lil’ Chef: make your own pizza', from: '2026-12-31', to: '2026-12-31', starts: '16:00', ends: '18:00', until: '2026-12-31T18:00:00+04:00', price: 149,
    when: 'Thursday 31 December 2026, 4pm to 6pm, AED&nbsp;149 per child',
    text: 'Little chefs make their own pizza at the Orange Café. Call to book and to check which branches are taking part.', act: 'Call 800 ORANGE to book' },
];

export const ROOMS = [
  ['O-Town', 'A small town for role play: a bakery, a fruit and vegetable shop, a barn with a tractor, real little streets, and a windmill to climb with two slides.'],
  ['Soft play', 'A climbing frame with nets, tunnels and a rope bridge.'],
  ['Toddler corner', 'A fenced room of their own for the youngest, with a ball pit and soft steps.'],
  ['Arts and crafts', 'Paint, slime and beads on the craft tables.'],
  ['Orange Café', 'Coffee, food and a children’s menu, with a view of the play area.'],
  ['Party room', 'A private room for birthdays, with a host.'],
];

export const FAQ = [
  ['How much is Orange Wheels?', 'Two hours of Stay N Play is AED 125, or AED 65 for children of 17 months and under. A half day is AED 210 and a full day AED 265. Drop N Shop, where our staff look after your child, starts at AED 125 for one hour.', 'visit'],
  ['Do I need to book?', 'No. Walk in at any location during opening hours. If you like, buy a play pass online first and go straight to the desk with your code. Birthday parties do need a date.', 'visit'],
  ['What ages is it for?', 'Six months to eight years, so brothers and sisters can usually come together. The youngest have their own fenced toddler room.', 'visit'],
  ['Can I leave my child?', 'Yes, with Drop N Shop. The Playmates, our play staff, supervise while you are away. Call 800 ORANGE to check the arrangements for your child’s age.', 'visit'],
  ['Who looks after the children?', 'The Playmates, our trained play staff. They lead activities for each age and watch over every area.', 'visit'],
  ['Is there somewhere for parents to sit?', 'The Orange Café serves coffee and food, and looks out over the play area. It also delivers, through Noon Food, Talabat, Keeta and Smiles.', 'visit'],
  ['Where is Orange Wheels?', 'There are twelve locations in the UAE: four in Abu Dhabi, seven in Dubai and one in Sharjah.', 'visit'],
  ['Can a school or nursery visit?', 'Yes. Send us the number of children, their ages and a day that suits, and we will plan the visit with you.', 'visit'],
  ['How do play passes work?', 'Choose a branch and a day, pay online, and you get a QR code. Show it at the desk and we hand you the wristbands. The pass is good all day during opening hours: the time you pick is only a guide.', 'pass'],
  ['Can somebody else use my pass?', 'Yes. Anyone who shows the code can use it, once. So only send it to the person who is bringing the children.', 'pass'],
  ['What if not all of us come?', 'We only count the children and adults who come in. The rest stay on the pass until the end of that day.', 'pass'],
  ['Can I buy Drop N Shop online?', 'Not yet. We first need to check your child’s age and who will pick them up, so that is done at the desk.', 'pass'],
  ['How do I book a birthday party?', 'Send a request with the branch, the date and the number of children. The branch checks the party room and replies with the price. The date is yours once we have confirmed it and received the deposit.', 'party'],
  ['How many children do I need for a party?', 'Packages start at 14 children. If you expect fewer, ask anyway and we will tell you what is possible.', 'party'],
  ['Can I bring my own cake or food?', 'Yes. Bringing your own cake costs AED 250 and bringing your own food AED 500.', 'party'],
  ['How long is a party?', 'Every package has one hour in all the play zones and one hour in the private party room.', 'party'],
  ['Can I pay for a party in instalments?', 'Yes, with Tabby.', 'party'],
];

// Online play passes. on: show them in the menu, on the home page, in the sitemap and in the answers. They can only be
// bought once the server (orange-wheels-api) runs with a payment provider.
export const PASSES = {
  on: false,
  ahead: 60, // Days.
  most: 10,  // Of each kind in one pass.
};

// ---- hours in words: ["Mon to Thu 9am to 9pm", "Fri and Sat 9am to 11pm", ...]
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const clock = h => { const x = h % 24; return x === 0 ? 'midnight' : x === 12 ? 'noon' : `${Math.floor(x) % 12 || 12}${x % 1 ? ':' + String(Math.round(x % 1 * 60)).padStart(2, '0') : ''}${x < 12 ? 'am' : 'pm'}`; };
export function sayHours(hours) {
  const week = hours.split(' '), say = d => { const [a, b] = d.split('-').map(Number); return `${clock(a)} to ${clock(b)}`; };
  if (new Set(week).size === 1) return [`Every day ${say(week[0])}`];
  // Weeks are read from Monday, unless Sunday goes with the days after it.
  const order = week[6] === week[0] ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6], runs = [];
  for (const d of order) { const last = runs.at(-1); if (last && week[last[0]] === week[d]) last.push(d); else runs.push([d]); }
  return runs.map(r => `${r.length === 1 ? DAYS[r[0]] : r.length === 2 ? `${DAYS[r[0]]} and ${DAYS[r[1]]}` : `${DAYS[r[0]]} to ${DAYS[r.at(-1)]}`} ${say(week[r[0]])}`);
}

// Old address: new address. These are the ones we know. Add what Google Search Console lists under "Pages" before going live.
export const MOVED = {
  '/parties-events': '/birthdays/', '/parties-events/': '/birthdays/', '/birthday-parties': '/birthdays/', '/birthday-parties/': '/birthdays/',
  '/promotions': '/whats-on/', '/promotions/': '/whats-on/', '/privacy-policy': '/privacy/', '/privacy-policy/': '/privacy/',
  '/pages/school-trip': '/schools/', '/pages/school-trip/': '/schools/', '/school-trips': '/schools/', '/faq': '/questions/', '/faqs': '/questions/', '/contact-us': '/contact/', '/about-us': '/about/',
};
