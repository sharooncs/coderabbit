// Made by orange-wheels-build/build.mjs from data.mjs. Do not edit here.
export const BRANCHES = [
  {
    "id": "al-raha-mall",
    "name": "Al Raha Mall",
    "city": "Abu Dhabi",
    "where": "Second floor, Raha Beach",
    "hours": "8-20 8-20 8-20 8-20 8-22 10-22 10-22"
  },
  {
    "id": "al-wahda-mall",
    "name": "Al Wahda Mall",
    "city": "Abu Dhabi",
    "where": "Ground floor, extension E-19, Al Nahyan",
    "hours": "9-21 9-21 9-21 9-21 9-23 9-23 9-22"
  },
  {
    "id": "reem-mall",
    "name": "Reem Mall",
    "city": "Abu Dhabi",
    "where": "Second floor, Reem Island",
    "hours": "9-21 9-21 9-21 9-21 9-24 9-24 9-22"
  },
  {
    "id": "al-ain-tower",
    "name": "Al Ain Tower",
    "city": "Abu Dhabi",
    "where": "Khalidiyah Street",
    "hours": "10-20 10-20 10-20 10-20 10-22 10-22 10-20"
  },
  {
    "id": "circle-mall",
    "name": "Circle Mall",
    "city": "Dubai",
    "where": "Second floor, Jumeirah Village Circle",
    "hours": "9-22 9-22 9-22 9-22 9-22 9-22 9-22"
  },
  {
    "id": "palm-jumeirah-mall",
    "name": "Palm Jumeirah Mall",
    "city": "Dubai",
    "where": "Second floor, E-013, Palm Jumeirah",
    "hours": "9-22 9-22 9-22 9-22 10-24 10-24 9-22"
  },
  {
    "id": "town-centre-jumeirah",
    "name": "Town Centre Jumeirah",
    "city": "Dubai",
    "where": "First floor, Jumeirah Beach Road",
    "hours": "9-22 9-22 9-22 9-22 9-22 9-22 9-22"
  },
  {
    "id": "nad-al-sheba-mall",
    "name": "Nad Al Sheba Mall",
    "city": "Dubai",
    "where": "Level 3, Nad Al Sheba",
    "hours": "10-22 10-22 10-22 10-22 10-24 10-24 10-23"
  },
  {
    "id": "dubai-mall-zabeel",
    "name": "Dubai Mall Zabeel",
    "city": "Dubai",
    "where": "Zabeel Extension, level P6",
    "hours": "10-23 10-23 10-23 10-23 10-24 10-24 10-24"
  },
  {
    "id": "global-village",
    "name": "Global Village",
    "city": "Dubai",
    "where": "Gate of the World entrance",
    "hours": "17-24 17-24 17-24 17-24 17-25 17-25 17-24",
    "passes": false
  },
  {
    "id": "jbr",
    "name": "JBR",
    "city": "Dubai",
    "where": "Rimal 5, plaza level, Jumeirah Beach Residence",
    "hours": "10-20 10-20 10-20 10-20 10-22 10-22 10-22"
  },
  {
    "id": "al-mamsha",
    "name": "Al Mamsha",
    "city": "Sharjah",
    "where": "Building SW1",
    "hours": "10-22 10-22 10-22 10-22 10-24 10-24 10-22"
  }
];
export const PASS = {
  "ahead": 60,
  "most": 10,
  "items": [
    {
      "id": "play-2h",
      "name": "Two hours",
      "price": 125,
      "pass": "child"
    },
    {
      "id": "play-half",
      "name": "Half day",
      "price": 210,
      "pass": "child"
    },
    {
      "id": "play-full",
      "name": "Full day",
      "price": 265,
      "pass": "child"
    },
    {
      "id": "baby-2h",
      "name": "17 months and under, two hours",
      "price": 65,
      "pass": "baby"
    },
    {
      "id": "adult",
      "name": "Each additional adult",
      "price": 27,
      "pass": "adult"
    }
  ]
};
export const PARTY = {
  "from": 14,
  "most": 60,
  "notice": 3,
  "ahead": 365,
  "weekend": [
    5,
    6
  ],
  "packages": [
    {
      "id": "orange",
      "name": "Orange",
      "line": "The full party, with a birthday banner and balloons in the room."
    },
    {
      "id": "plus",
      "name": "Orange Plus",
      "line": "Adds a balloon garland, a backdrop in your theme and a popcorn cart."
    },
    {
      "id": "ultra",
      "name": "Orange Ultra",
      "line": "Adds helium balloons, a star piñata and a craft station for the children."
    }
  ],
  "themes": [
    {
      "id": "superhero",
      "name": "Superhero Adventure"
    },
    {
      "id": "princess",
      "name": "Princess Fantasy"
    },
    {
      "id": "sea",
      "name": "Under the Sea"
    },
    {
      "id": "jungle",
      "name": "Jungle Safari"
    },
    {
      "id": "space",
      "name": "Space Odyssey"
    },
    {
      "id": "carnival",
      "name": "Carnival Extravaganza"
    }
  ],
  "extras": [
    {
      "id": "adult",
      "name": "Each extra adult",
      "price": 25
    },
    {
      "id": "cake",
      "name": "Bringing your own cake",
      "price": 250
    },
    {
      "id": "food",
      "name": "Bringing your own food",
      "price": 500
    }
  ]
};
