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
    { id: 'al-raha-mall', name: 'Al Raha Mall', city: 'Abu Dhabi', where: 'Second floor, Raha Beach', hours: '8-20 8-20 8-20 8-20 8-22 10-22 10-22', spot: [24.449, 54.605] },
    { id: 'al-wahda-mall', name: 'Al Wahda Mall', city: 'Abu Dhabi', where: 'Ground floor, extension E-19, Al Nahyan', hours: '9-21 9-21 9-21 9-21 9-23 9-23 9-22', spot: [24.470, 54.373] },
    { id: 'reem-mall', name: 'Reem Mall', city: 'Abu Dhabi', where: 'Second floor, Reem Island', hours: '9-21 9-21 9-21 9-21 9-24 9-24 9-22', spot: [24.488, 54.401] },
    { id: 'al-ain-tower', name: 'Al Ain Tower', city: 'Abu Dhabi', where: 'Khalidiyah Street', hours: '10-20 10-20 10-20 10-20 10-22 10-22 10-20', spot: [24.473, 54.345], find: 'Al Ain Tower, Khalidiyah Street, Abu Dhabi' },
    { id: 'circle-mall', name: 'Circle Mall', city: 'Dubai', where: 'Second floor, Jumeirah Village Circle', hours: '9-22 9-22 9-22 9-22 9-22 9-22 9-22', spot: [25.065, 55.209] },
    { id: 'palm-jumeirah-mall', name: 'Palm Jumeirah Mall', city: 'Dubai', where: 'Second floor, E-013, Palm Jumeirah', hours: '9-22 9-22 9-22 9-22 10-24 10-24 9-22', spot: [25.114, 55.139] },
    { id: 'town-centre-jumeirah', name: 'Town Centre Jumeirah', city: 'Dubai', where: 'First floor, Jumeirah Beach Road', hours: '9-22 9-22 9-22 9-22 9-22 9-22 9-22', spot: [25.218, 55.254] },
    { id: 'nad-al-sheba-mall', name: 'Nad Al Sheba Mall', city: 'Dubai', where: 'Level 3, Nad Al Sheba', hours: '10-22 10-22 10-22 10-22 10-24 10-24 10-23', spot: [25.150, 55.345] },
    { id: 'dubai-mall-zabeel', name: 'Dubai Mall Zabeel', city: 'Dubai', where: 'Zabeel Extension, level P6', hours: '10-23 10-23 10-23 10-23 10-24 10-24 10-24', spot: [25.199, 55.281] },
    { id: 'global-village', name: 'Global Village', city: 'Dubai', where: 'Gate of the World entrance', hours: '17-24 17-24 17-24 17-24 17-25 17-25 17-24', spot: [25.071, 55.306], passes: false },
    { id: 'jbr', name: 'JBR', city: 'Dubai', where: 'Rimal 5, plaza level, Jumeirah Beach Residence', hours: '10-20 10-20 10-20 10-20 10-22 10-22 10-22', spot: [25.076, 55.132], find: 'Rimal 5, Jumeirah Beach Residence, Dubai' },
    { id: 'al-mamsha', name: 'Al Mamsha', city: 'Sharjah', where: 'Building SW1', hours: '10-22 10-22 10-22 10-22 10-24 10-24 10-22', spot: [25.300, 55.458] },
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
  // The same in Arabic, by the address of each text: BRANCHES/jbr/name and so on. Prices such as {play-2h} are filled in here
  // as well. What is missing is shown in English. In the control room, switch the page to Arabic and click on it.
  AR: {
    'BRANCHES/al-raha-mall/name': 'الراحة مول', 'BRANCHES/al-raha-mall/where': 'الطابق الثاني، شاطئ الراحة',
    'BRANCHES/al-wahda-mall/name': 'الوحدة مول', 'BRANCHES/al-wahda-mall/where': 'الطابق الأرضي، التوسعة E-19، آل نهيان',
    'BRANCHES/reem-mall/name': 'ريم مول', 'BRANCHES/reem-mall/where': 'الطابق الثاني، جزيرة الريم',
    'BRANCHES/al-ain-tower/name': 'برج العين', 'BRANCHES/al-ain-tower/where': 'شارع الخالدية',
    'BRANCHES/circle-mall/name': 'سيركل مول', 'BRANCHES/circle-mall/where': 'الطابق الثاني، قرية جميرا الدائرية',
    'BRANCHES/palm-jumeirah-mall/name': 'نخلة جميرا مول', 'BRANCHES/palm-jumeirah-mall/where': 'الطابق الثاني، E-013، نخلة جميرا',
    'BRANCHES/town-centre-jumeirah/name': 'تاون سنتر جميرا', 'BRANCHES/town-centre-jumeirah/where': 'الطابق الأول، شارع شاطئ جميرا',
    'BRANCHES/nad-al-sheba-mall/name': 'ند الشبا مول', 'BRANCHES/nad-al-sheba-mall/where': 'المستوى 3، ند الشبا',
    'BRANCHES/dubai-mall-zabeel/name': 'دبي مول زعبيل', 'BRANCHES/dubai-mall-zabeel/where': 'توسعة زعبيل، المستوى P6',
    'BRANCHES/global-village/name': 'القرية العالمية', 'BRANCHES/global-village/where': 'مدخل بوابة العالم',
    'BRANCHES/jbr/name': 'جي بي آر', 'BRANCHES/jbr/where': 'رمال 5، مستوى البلازا، جميرا بيتش ريزيدنس',
    'BRANCHES/al-mamsha/name': 'الممشى', 'BRANCHES/al-mamsha/where': 'المبنى SW1',
    'PLAY/play-2h/name': 'ساعتان', 'PLAY/play-half/name': 'نصف يوم', 'PLAY/play-full/name': 'يوم كامل', 'PLAY/extra-hour/name': 'كل ساعة إضافية', 'PLAY/baby-2h/name': '17 شهرًا فأقل، ساعتان', 'PLAY/baby-hour/name': '17 شهرًا فأقل، ساعة إضافية', 'PLAY/adult/name': 'كل شخص بالغ إضافي',
    'DROP/drop-1h/name': 'ساعة واحدة', 'DROP/drop-2h/name': 'ساعتان', 'DROP/drop-hour/name': 'كل ساعة إضافية',
    'WORKSHOP/workshop/name': 'ورشة مع اللعب لمدة ساعتين', 'WORKSHOP/workshop-meal/name': 'الورشة نفسها مع وجبة',
    'MEMBERSHIP/gives': ['ساعتان من اللعب كل يوم بزيارة واحدة يوميًا', 'في أي فرع في الإمارات ما عدا القرية العالمية', 'نصف السعر على الساعات الإضافية والورش', 'خصم 15% على باقة أعياد الميلاد «أورنج ألترا»', 'خصم 15% للإخوة والأخوات', 'خصم 10% في المتجر والمقهى', 'برنامج «تينكر توتس» الصباحي للصغار مع أحد الوالدين', '«نادي الخامسة»، برنامجنا اليومي بعد المدرسة'],
    'PARTY/includes': ['غرفة حفلات خاصة لمدة ساعة', 'ساعة لعب في جميع المناطق', 'مضيف خاص بحفلكم يرفّه عن الأطفال', 'وجبة وعصير لكل طفل', 'مراسم تقطيع الكيك', 'بطاقات دعوة رقمية تصممونها كما تحبون', 'دخول مجاني لشخص بالغ مع كل طفل'],
    'PARTY/packages/orange/name': 'أورنج', 'PARTY/packages/orange/line': 'الحفلة كاملة، مع لافتة عيد ميلاد وبالونات في الغرفة.',
    'PARTY/packages/plus/name': 'أورنج بلس', 'PARTY/packages/plus/line': 'تضيف قوسًا من البالونات وخلفية بالطابع الذي تختارونه وعربة فشار.',
    'PARTY/packages/ultra/name': 'أورنج ألترا', 'PARTY/packages/ultra/line': 'تضيف بالونات الهيليوم وبينياتا على شكل نجمة وركن أشغال يدوية للأطفال.',
    'PARTY/themes/superhero/name': 'مغامرة الأبطال الخارقين', 'PARTY/themes/princess/name': 'عالم الأميرات', 'PARTY/themes/sea/name': 'تحت البحر', 'PARTY/themes/jungle/name': 'سفاري الأدغال', 'PARTY/themes/space/name': 'رحلة إلى الفضاء', 'PARTY/themes/carnival/name': 'مهرجان الكرنفال',
    'PARTY/extras/adult/name': 'كل شخص بالغ إضافي', 'PARTY/extras/cake/name': 'إحضار الكيك من الخارج', 'PARTY/extras/food/name': 'إحضار الطعام من الخارج',
    'EVENTS/winter-camp/name': 'المخيم الشتوي', 'EVENTS/winter-camp/days': 'من الاثنين إلى الجمعة', 'EVENTS/winter-camp/act': 'اتصلوا على ⁦800 ORANGE⁩ لحجز مكان',
    'EVENTS/winter-camp/text': 'ثلاثة أسابيع من الأشغال والتجارب والاكتشاف في ستوديو «ويلي» الشتوي، للأعمار من 3 إلى 10 سنوات. يبدأ المخيم الساعة 10 ص في ند الشبا مول والممشى، وكذلك أيام الجمعة في نخلة جميرا مول.',
    'EVENTS/lil-chef/name': 'الشيف الصغير: اصنع البيتزا بنفسك', 'EVENTS/lil-chef/act': 'اتصلوا على ⁦800 ORANGE⁩ للحجز', 'EVENTS/lil-chef/text': 'يصنع الطهاة الصغار البيتزا بأنفسهم في مقهى أورنج. اتصلوا للحجز ولمعرفة الفروع المشاركة.',
    'ROOMS/o-town/name': 'أو تاون', 'ROOMS/o-town/text': 'بلدة صغيرة للعب الأدوار: مخبز، ومتجر للخضار والفواكه، وحظيرة فيها جرّار، وشوارع صغيرة حقيقية، وطاحونة هواء يتسلقها الأطفال ولها زحليقتان.',
    'ROOMS/soft-play/name': 'اللعب الآمن', 'ROOMS/soft-play/text': 'هيكل للتسلق فيه شبكات وأنفاق وجسر من الحبال.',
    'ROOMS/toddlers/name': 'ركن الصغار', 'ROOMS/toddlers/text': 'غرفة مسيّجة خاصة بأصغر الأطفال، فيها حوض كرات ودرجات ناعمة.',
    'ROOMS/crafts/name': 'الفنون والأشغال اليدوية', 'ROOMS/crafts/text': 'ألوان وسلايم وخرز على طاولات الأشغال.',
    'ROOMS/cafe/name': 'مقهى أورنج', 'ROOMS/cafe/text': 'قهوة ومأكولات وقائمة للأطفال، مع إطلالة على منطقة اللعب.',
    'ROOMS/party/name': 'غرفة الحفلات', 'ROOMS/party/text': 'غرفة خاصة لأعياد الميلاد، مع مضيف.',
    'FAQ/price/q': 'كم سعر الدخول إلى أورنج ويلس؟', 'FAQ/price/a': 'سعر ساعتين من اللعب {play-2h}، أو {baby-2h} للأطفال بعمر 17 شهرًا فأقل. نصف اليوم {play-half} واليوم الكامل {play-full}. أما خدمة Drop N Shop، التي يعتني فيها فريقنا بطفلكم، فتبدأ من {drop-1h} للساعة. [جميع الأسعار](/prices/).',
    'FAQ/book/q': 'هل أحتاج إلى حجز؟', 'FAQ/book/a': 'لا. تفضلوا إلى أي فرع خلال ساعات العمل. أما حفلات أعياد الميلاد فتحتاج إلى موعد: [خططوا لها من هنا](/birthdays/book/).',
    'FAQ/ages/q': 'لأي أعمار؟', 'FAQ/ages/a': 'من ستة أشهر إلى ثماني سنوات، فيستطيع الإخوة عادةً أن يأتوا معًا. ولأصغر الأطفال غرفة مسيّجة خاصة بهم.',
    'FAQ/leave/q': 'هل يمكنني أن أترك طفلي؟', 'FAQ/leave/a': 'نعم، مع خدمة Drop N Shop. يشرف عليهم «رفاق اللعب»، فريق اللعب لدينا، أثناء غيابكم. اتصلوا على 800 ORANGE لمعرفة الترتيبات المناسبة لعمر طفلكم.',
    'FAQ/staff/q': 'من يعتني بالأطفال؟', 'FAQ/staff/a': '«رفاق اللعب»، وهم فريق اللعب المدرَّب لدينا. يقودون أنشطة تناسب كل عمر ويراقبون كل منطقة.',
    'FAQ/sit/q': 'هل يوجد مكان يجلس فيه الأهل؟', 'FAQ/sit/a': 'يقدم مقهى أورنج القهوة والمأكولات، ويطل على منطقة اللعب. كما يوصل الطلبات عبر نون فود وطلبات وكيتا وسمايلز.',
    'FAQ/where/q': 'أين تقع أورنج ويلس؟', 'FAQ/where/a': 'لدينا {branches} في الإمارات: {where}.',
    'FAQ/school/q': 'هل يمكن للمدارس والحضانات زيارتكم؟', 'FAQ/school/a': 'نعم، راجعوا [زيارات المدارس](/schools/). أرسلوا لنا عدد الأطفال وأعمارهم واليوم المناسب، ونخطط للزيارة معكم.',
    'FAQ/pass-how/q': 'كيف تعمل تذاكر اللعب؟', 'FAQ/pass-how/a': 'اختاروا الفرع واليوم وادفعوا عبر الإنترنت، فيصلكم رمز QR. أظهروه عند الاستقبال ونسلّمكم الأساور. التذكرة صالحة طوال ذلك اليوم خلال ساعات العمل.',
    'FAQ/pass-other/q': 'هل يمكن لشخص آخر استخدام تذكرتي؟', 'FAQ/pass-other/a': 'نعم. يمكن لأي شخص يُظهر الرمز أن يستخدمه مرة واحدة. لذلك لا ترسلوه إلا إلى من سيحضر الأطفال.',
    'FAQ/pass-part/q': 'ماذا لو لم نحضر جميعًا؟', 'FAQ/pass-part/a': 'نحسب فقط من يدخل من الأطفال والبالغين. ويبقى الباقون على التذكرة حتى نهاية ذلك اليوم.',
    'FAQ/pass-change/q': 'هل يمكنني تغيير اليوم أو استرداد المبلغ؟', 'FAQ/pass-change/a': 'يمكنكم تغيير اليوم. راسلونا على واتساب قبل بداية يومكم، وننقل التذكرة إلى يوم آخر أو فرع آخر. التذاكر غير قابلة للاسترداد.',
    'FAQ/pass-drop/q': 'هل يمكنني شراء خدمة Drop N Shop عبر الإنترنت؟', 'FAQ/pass-drop/a': 'ليس بعد. نحتاج أولًا إلى معرفة عمر طفلكم ومن سيستلمه، لذلك يتم ذلك عند الاستقبال.',
    'FAQ/party-book/q': 'كيف أحجز حفلة عيد ميلاد؟', 'FAQ/party-book/a': 'أرسلوا طلبًا فيه الفرع والتاريخ وعدد الأطفال. يتحقق الفرع من غرفة الحفلات ويرد عليكم بالسعر. ويصبح الموعد لكم بعد أن نؤكده ونستلم العربون.',
    'FAQ/party-few/q': 'كم طفلًا أحتاج لإقامة حفلة؟', 'FAQ/party-few/a': 'تبدأ الباقات من {party-from} طفلًا. وإذا كنتم تتوقعون عددًا أقل، فاسألونا ونخبركم بما يمكن ترتيبه.',
    'FAQ/party-own/q': 'هل يمكنني إحضار الكيك أو الطعام من الخارج؟', 'FAQ/party-own/a': 'نعم. رسوم إحضار الكيك {extra-cake}، ورسوم إحضار الطعام {extra-food}.',
    'FAQ/party-long/q': 'كم تستغرق الحفلة؟', 'FAQ/party-long/a': 'تشمل كل باقة ساعة لعب في جميع المناطق وساعة في غرفة الحفلات الخاصة.',
    'FAQ/party-tabby/q': 'هل يمكنني تقسيط ثمن الحفلة؟', 'FAQ/party-tabby/a': 'نعم، عبر تابي.',
  },
  STALE: {}, // The Arabic texts whose English has changed since. The control room asks somebody to look at them.
  PICTURES: {}, // Pictures that were changed: { town: { src: 'live/...', alt: '...' } }.
  TAGS: { gtm: '', ga4: '', ads: '', meta: '', tiktok: '', snap: '' }, // Google Tag Manager GTM-..., Analytics G-..., Google Ads AW-..., and the advert pixels.
};

// Old address: new address. These are the ones we know. Add what Google Search Console lists under "Pages" before going live.
export const MOVED = {
  '/parties-events': '/birthdays/', '/birthday-parties': '/birthdays/', '/promotions': '/whats-on/', '/privacy-policy': '/privacy/', '/pages/school-trip': '/schools/', '/school-trips': '/schools/',
  '/faq': '/questions/', '/faqs': '/questions/', '/contact-us': '/contact/', '/about-us': '/about/',
};
