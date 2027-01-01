// The signs on the quick-select bar, one for each room, by its id.
const sign = body => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  // A shopfront with its awning
  entrance: sign('<path d="M5 12v8h14v-8M3 8.5 5 4h14l2 4.5"/><path d="M3 8.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0Z"/><path d="M10 20v-4.5h4V20"/>'),
  // A house in a tree.
  treehouse: sign('<path d="M5 12V7.500L12 3l7 4.500V12Z"/><path d="M10 12v8.500M14 12v8.500M7 20.500h10M12 7v2"/>'),
  // The barn
  'o-town': sign('<path d="M4 20V10.5L7 6l5-2.5L17 6l3 4.5V20Z"/><path d="M8.5 20v-7h7v7m-7-7 7 7m0-7-7 7"/>'),
  windmill: sign('<path d="m10.2 11-1.7 10h7l-1.7-10"/><path d="M12 8.5 6.5 3M12 8.5 17.5 3M12 8.5 6.5 14M12 8.5l5.5 5.5"/><circle cx="12" cy="8.5" r="1.3" fill="currentColor"/>'),
  // A hill with a tunnel through it.
  playground: sign('<path d="M2.500 19.500C4 12.500 7.500 8 12 8s8 4.500 9.500 11.500Z"/><path d="M8.700 19.500v-2.700a3.300 3.300 0 0 1 6.600 0v2.700"/>'),
  // Balls from the ball pit
  'soft-play': sign('<circle cx="12" cy="7.8" r="4"/><circle cx="7.5" cy="15.8" r="4"/><circle cx="16.5" cy="15.8" r="4"/>'),
  // Stacking rings
  toddlers: sign('<rect x="3.5" y="16" width="17" height="4.5" rx="2.25"/><rect x="5.8" y="11.5" width="12.4" height="4.5" rx="2.25"/><rect x="8" y="7" width="8" height="4.5" rx="2.25"/><path d="M12 7V3.8"/>'),
  // A palette.
  'activity-corner': sign('<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.600 0 2.100-1 1.600-2.300-.5-1.500.4-2.700 2-2.700h2.100c1.800 0 2.800-1.300 2.800-3.200A8.700 8.700 0 0 0 12 3.500Z"/><circle cx="8" cy="10.300" r="1" fill="currentColor"/><circle cx="12" cy="7.700" r="1" fill="currentColor"/><circle cx="16" cy="10.300" r="1" fill="currentColor"/>'),
  cafe: sign('<path d="M5 10h11v5.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 15.5Z"/><path d="M16 11.5h1.2a2.6 2.6 0 0 1 0 5.2H16M8.5 3.8v2.7M12.5 3.8v2.7"/>'),
  // A cake with a candle
  party: sign('<path d="M4 20.5V14a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6.5Z"/><path d="M4 16c1.3 1.3 2.7 1.3 4 0s2.7-1.3 4 0 2.7 1.3 4 0 2.7-1.3 4 0M12 12V8.2"/><path d="M12 3.2c1.3 1.5 1.3 2.8 0 2.8s-1.3-1.3 0-2.8Z" fill="currentColor"/>'),
  // Smiles all round
  hall: sign('<circle cx="12" cy="12" r="8.6"/><path d="M8 13.8c.9 1.7 2.3 2.5 4 2.5s3.1-.8 4-2.5M9 9.3v.4M15 9.3v.4"/>'),
};
