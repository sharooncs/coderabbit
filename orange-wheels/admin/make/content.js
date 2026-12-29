// What the website says, as it was when it was first set up. Once the control room is in use, the version published there
// counts, and this file is only what a new website starts from. The pages, the structured data for search engines, the
// sitemap and llms.txt are all made from it, so they always agree.
// Prices are in AED. Hours run from Monday to Sunday; see js/hours.js.
export const CONTENT = {
  SITE: {
    name: 'Orange Wheels',
    url: 'https://orangewheels.com',
    phone: '+971800672643', dial: '800672643', phoneShown: '800 ORANGE', phoneDigits: '800 672 643',
    whatsapp: '971800672643',
    ages: 'six months to eight years',
    legal: 'Orange Wheels Kids Games Hall LLC, Dubai Branch',
    social: { Instagram: 'https://instagram.com/orangewheelsuae', Facebook: 'https://facebook.com/orangewheelsuae', TikTok: 'https://tiktok.com/@orangewheelsuae' },
    careers: 'https://ideacrate.keka.com/careers',
    terms: 'https://orangewheels.com/terms-and-conditions', // Still on the old website. See "Before going live" in the README.
    updated: '2026-12-29',
  },
  NOTICE: { text: '', until: '', link: '' }, // One line at the top of every page, until the end of that day.
  BRANCHES: [
    { id: 'al-raha-mall', name: 'Al Raha Mall', city: 'Abu Dhabi', where: 'Second floor, Raha Beach', hours: '8-20 8-20 8-20 8-20 8-22 10-22 10-22' },
    { id: 'al-wahda-mall', name: 'Al Wahda Mall', city: 'Abu Dhabi', where: 'Ground floor, extension E-19, Al Nahyan', hours: '9-21 9-21 9-21 9-21 9-23 9-23 9-22' },
    { id: 'reem-mall', name: 'Reem Mall', city: 'Abu Dhabi', where: 'Second floor, Reem Island', hours: '9-21 9-21 9-21 9-21 9-24 9-24 9-22' },
    { id: 'al-ain-tower', name: 'Al Ain Tower', city: 'Abu Dhabi', where: 'Khalidiyah Street', hours: '10-20 10-20 10-20 10-20 10-22 10-22 10-20' },
    { id: 'circle-mall', name: 'Circle Mall', city: 'Dubai', where: 'Second floor, Jumeirah Village Circle', hours: '9-22 9-22 9-22 9-22 9-22 9-22 9-22' },
    { id: 'palm-jumeirah-mall', name: 'Palm Jumeirah Mall', city: 'Dubai', where: 'Second floor, E-013, Palm Jumeirah', hours: '9-22 9-22 9-22 9-22 10-24 10-24 9-22' },
    { id: 'town-centre-jumeirah', name: 'Town Centre Jumeirah', city: 'Dubai', where: 'First floor, Jumeirah Beach Road', hours: '9-22 9-22 9-22 9-22 9-22 9-22 9-22' },
    { id: 'nad-al-sheba-mall', name: 'Nad Al Sheba Mall', city: 'Dubai', where: 'Level 3, Nad Al Sheba', hours: '10-22 10-22 10-22 10-22 10-24 10-24 10-23' },
    { id: 'dubai-mall-zabeel', name: 'Dubai Mall Zabeel', city: 'Dubai', where: 'Zabeel Extension, level P6', hours: '10-23 10-23 10-23 10-23 10-24 10-24 10-24' },
    { id: 'global-village', name: 'Global Village', city: 'Dubai', where: 'Gate of the World entrance', hours: '17-24 17-24 17-24 17-24 17-25 17-25 17-24', passes: false },
    { id: 'jbr', name: 'JBR', city: 'Dubai', where: 'Rimal 5, plaza level, Jumeirah Beach Residence', hours: '10-20 10-20 10-20 10-20 10-22 10-22 10-22' },
    { id: 'al-mamsha', name: 'Al Mamsha', city: 'Sharjah', where: 'Building SW1', hours: '10-22 10-22 10-22 10-22 10-24 10-24 10-22' },
  ],
  PLAY: [
    { id: 'play-2h', name: 'Two hours', price: 125, pass: 'child' },
    { id: 'play-half', name: 'Half day', price: 210, pass: 'child' },
    { id: 'play-full', name: 'Full day', price: 265, pass: 'child' },
    { id: 'extra-hour', name: 'Each extra hour', price: 55 },
    { id: 'baby-2h', name: '17 months and under, two hours', price: 65, pass: 'baby' },
    { id: 'baby-hour', name: '17 months and under, extra hour', price: 30 },
    { id: 'adult', name: 'Each additional adult', price: 27, pass: 'adult' },
  ],
  DROP: [
    { id: 'drop-1h', name: 'One hour', price: 125 },
    { id: 'drop-2h', name: 'Two hours', price: 230 },
    { id: 'drop-hour', name: 'Each extra hour', price: 105 },
  ],
  WORKSHOP: [
    { id: 'workshop', name: 'Two-hour workshop combo', price: 160 },
    { id: 'workshop-meal', name: 'The same with a meal', price: 185 },
  ],
  MEMBERSHIP: {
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
  },
  PARTY: {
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
    // A package can have a price for each child: price: { weekday: 100, weekend: 120 }. The planner then shows a total.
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
  },
  EVENTS: [ // Each goes from the page by itself when it ends.
    { id: 'winter-camp', name: 'Winter camp', from: '2026-12-14', to: '2027-01-01', days: 'Monday to Friday', starts: '09:00', ends: '14:00', at: ['circle-mall', 'palm-jumeirah-mall', 'town-centre-jumeirah', 'nad-al-sheba-mall', 'reem-mall', 'al-wahda-mall', 'al-raha-mall', 'al-mamsha'],
      text: 'Three weeks of making, experiments and discovery in Wheely’s Winter Studio, for ages 3 to 10. At Nad Al Sheba Mall and Al Mamsha the camp starts at 10am, and at Palm Jumeirah Mall it does so on Fridays.', act: 'Call 800 ORANGE for a place' },
    { id: 'lil-chef', name: 'Lil’ Chef: make your own pizza', from: '2026-12-31', to: '2026-12-31', starts: '16:00', ends: '18:00', price: 149, at: [],
      text: 'Little chefs make their own pizza at the Orange Café. Call to book and to check which branches are taking part.', act: 'Call 800 ORANGE to book' },
  ],
  ROOMS: [
    { id: 'o-town', name: 'O-Town', text: 'A small town for role play: a bakery, a fruit and vegetable shop, a barn with a tractor, real little streets, and a windmill to climb with two slides.' },
    { id: 'soft-play', name: 'Soft play', text: 'A climbing frame with nets, tunnels and a rope bridge.' },
    { id: 'toddlers', name: 'Toddler corner', text: 'A fenced room of their own for the youngest, with a ball pit and soft steps.' },
    { id: 'crafts', name: 'Arts and crafts', text: 'Paint, slime and beads on the craft tables.' },
    { id: 'cafe', name: 'Orange Café', text: 'Coffee, food and a children’s menu, with a view of the play area.' },
    { id: 'party', name: 'Party room', text: 'A private room for birthdays, with a host.' },
  ],
  FAQ: [ // about: visit, pass or party. home: also on the home page. {play-2h} and the like are filled in with the price of the day.
    { id: 'price', about: 'visit', home: true, q: 'How much is Orange Wheels?', a: 'Two hours of Stay N Play is {play-2h}, or {baby-2h} for children of 17 months and under. A half day is {play-half} and a full day {play-full}. Drop N Shop, where our staff look after your child, starts at {drop-1h} for one hour. [See all prices](/prices/).' },
    { id: 'book', about: 'visit', home: true, q: 'Do I need to book?', a: 'No. Walk in at any location during opening hours. Birthday parties do need a date: [plan one here](/birthdays/book/).' },
    { id: 'ages', about: 'visit', home: true, q: 'What ages is it for?', a: 'Six months to eight years, so brothers and sisters can usually come together. The youngest have their own fenced toddler room.' },
    { id: 'leave', about: 'visit', home: true, q: 'Can I leave my child?', a: 'Yes, with Drop N Shop. The Playmates, our play staff, supervise while you are away. Call 800 ORANGE to check the arrangements for your child’s age.' },
    { id: 'staff', about: 'visit', home: true, q: 'Who looks after the children?', a: 'The Playmates, our trained play staff. They lead activities for each age and watch over every area.' },
    { id: 'sit', about: 'visit', home: true, q: 'Is there somewhere for parents to sit?', a: 'The Orange Café serves coffee and food, and looks out over the play area. It also delivers, through Noon Food, Talabat, Keeta and Smiles.' },
    { id: 'where', about: 'visit', q: 'Where is Orange Wheels?', a: 'You find us at {branches} in the UAE: {where}.' },
    { id: 'school', about: 'visit', home: true, q: 'Can a school or nursery visit?', a: 'Yes, see [school visits](/schools/). Send us the number of children, their ages and a day that suits, and we will plan the visit with you.' },
    { id: 'pass-how', about: 'pass', q: 'How do play passes work?', a: 'Choose a branch and a day, pay online, and you get a QR code. Show it at the desk and we hand you the wristbands. The pass is good all that day, during opening hours.' },
    { id: 'pass-other', about: 'pass', q: 'Can somebody else use my pass?', a: 'Yes. Anyone who shows the code can use it, once. So only send it to the person who is bringing the children.' },
    { id: 'pass-part', about: 'pass', q: 'What if not all of us come?', a: 'We only count the children and adults who come in. The rest stay on the pass until the end of that day.' },
    { id: 'pass-change', about: 'pass', q: 'Can I change the day, or get my money back?', a: 'You can change the day. Message us on WhatsApp before your day begins, and we move the pass to another day or another branch. Passes are not refunded.' },
    { id: 'pass-drop', about: 'pass', q: 'Can I buy Drop N Shop online?', a: 'Not yet. We first need to check your child’s age and who will pick them up, so that is done at the desk.' },
    { id: 'party-book', about: 'party', q: 'How do I book a birthday party?', a: 'Send a request with the branch, the date and the number of children. The branch checks the party room and replies with the price. The date is yours once we have confirmed it and received the deposit.' },
    { id: 'party-few', about: 'party', q: 'How many children do I need for a party?', a: 'Packages start at {party-from} children. If you expect fewer, ask anyway and we will tell you what is possible.' },
    { id: 'party-own', about: 'party', q: 'Can I bring my own cake or food?', a: 'Yes. Bringing your own cake costs {extra-cake} and bringing your own food {extra-food}.' },
    { id: 'party-long', about: 'party', q: 'How long is a party?', a: 'Every package has one hour in all the play zones and one hour in the private party room.' },
    { id: 'party-tabby', about: 'party', q: 'Can I pay for a party in instalments?', a: 'Yes, with Tabby.' },
  ],
  PASSES: { on: false, ahead: 60, most: 10 }, // Online play passes: on sale or not, how many days ahead, how many of each kind in one pass.
  WORDS: {}, // Headlines and lines that were changed, by the name they have on the page (data-e="WORDS/...").
  PICTURES: {}, // Pictures that were changed: { town: { src: 'live/...', alt: '...' } }.
  TAGS: { gtm: '', ga4: '', ads: '', meta: '', tiktok: '', snap: '' }, // Google Tag Manager GTM-..., Analytics G-..., Google Ads AW-..., and the advert pixels.
};

// Old address: new address. These are the ones we know. Add what Google Search Console lists under "Pages" before going live.
export const MOVED = {
  '/parties-events': '/birthdays/', '/birthday-parties': '/birthdays/', '/promotions': '/whats-on/', '/privacy-policy': '/privacy/', '/pages/school-trip': '/schools/', '/school-trips': '/schools/',
  '/faq': '/questions/', '/faqs': '/questions/', '/contact-us': '/contact/', '/about-us': '/about/',
};
