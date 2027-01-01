# Orange Wheels

A website for the Orange Wheels indoor play areas. It opens outside the shopfront. Scrolling walks you in past the front
desk and on through the shop without a cut: O-Town with its windmill, soft play, the toddler corner, the café and the party
room, and back out into the middle of the play hall, where everyone waves you in. Below the walk are the locations with
live opening times, ways to visit, birthdays, membership and common questions. Behind it are 27 more pages: one for each
branch, a birthday planner, play passes, prices and so on.

## Run it

Nothing to install. With Node 22.13 or newer, this serves the website and the booking server together, with pretend payments:

    node orange-wheels-api/local.mjs

The website alone runs on any static host. Birthday requests then go by WhatsApp, and passes are not for sale. Opening
`index.html` straight from disk will not work, because browsers do not load script modules from `file://`. The whole site is about 95 MB, nearly all of it film. A visitor loads one set, wide (about 39 MB)
or tall for phones (about 30 MB), two files at a time, starting with the ones nearest to where they are. The walk can
start after about the first 0.5 MB.

## Change something

In the control room, `/admin/`: tap what you want to change on the page itself, then publish. Prices, opening hours, holidays,
branches, events, questions, headlines, pictures, birthday packages, a line on every page, the marketing tags and the terms
are all there. Every version can be brought back.

Until something is published there, the website shows `admin/make/content.js`. The pages in this folder are made from it:

    node orange-wheels-build/build.mjs    # writes the pages again
    node orange-wheels-build/check.mjs    # looks for dead links, missing texts and what is still open

How the pages look is in `admin/make/pages.js`. The home page is different: `index.html` is written by hand, and only the parts
between `<!-- made: ... -->` and `<!-- /made -->` are filled in. Do not edit the other pages themselves; the next build
overwrites them. The build, the server and the preview in the control room all use `admin/make/files.js`, so they cannot
differ. `build.mjs --out=folder --demo` makes a preview that can be clicked through without a server.

### Two languages

Every public page is there twice: `/prices/` and `/ar/prices/`. The Arabic one is never written by hand. The generator makes
the English page, takes the names and texts of the content from their Arabic versions (`AR` in the content, by address, such
as `FAQ/book/q`), and looks up every other sentence in `admin/make/words.js`. What the scripts say is in `js/ar.js`.

- A new sentence in a template or a script needs its Arabic in one of these two files. `check.mjs` names every one that lacks it.
- In the control room, switch the page to "العربية" and write on it. When an English text changes and its Arabic does not, a task
  appears on the first page.
- Phones and computers set to Arabic get the Arabic pages by themselves (`TURN` in `pages.js`), until somebody chooses English.
- In the styles, use `inline-start` and `inline-end` instead of left and right. In the walk the texts stay where the picture
  leaves room for them, in both languages.

## How the visit flows

- **A pass** (`passes/`): one screen. The branch is the one they came from or chose last, the day is today if there is still
  time, two hours and one child are set. Often only "Pay" is left. Name, email and number come from the payment page.
- **My passes** (`passes/my/`): passes bought on this phone open at once, without signing in and without a signal. Its address is
  a key, so the page takes it out of the address bar before any marketing tag can see it.
- **A birthday** (`birthdays/book/`): the party, then a name and a number. Always a request, never a booking. Package, time, cake
  and notes can be added, but nobody has to.
- **The desk** (`staff/`): camera, hand scanner or typed code. One press for the wristbands.
- On phones, "Find us", "Buy a pass" and "Plan a party" stay under the thumb.

## Marketing and search

- The ids for Google Tag Manager, Analytics, Google Ads, Meta, TikTok and Snapchat go into the control room, under Measuring.
  Without one, nothing is loaded and nobody is asked. With one, visitors are asked first, and nothing loads if they say no.
- For Google Ads, use `AW-id/label`: purchases and birthday requests are then counted as conversions.
- These events are sent: `contact` (phone or WhatsApp), `find_location`, `party_start`, `party_step`, `generate_lead`,
  `begin_checkout` and `purchase`, the last two with an `ecommerce` object for Tag Manager. The security rules allow the tags
  of these six. In Tag Manager, use its ready-made templates; tags with code of their own are blocked.
- Where a visitor came from (campaign, advert, website) goes along with every birthday request and pass.
- Every page has its own title, description, share picture and structured data. `sitemap.xml`, `robots.txt` and `llms.txt` are
  written with the pages. AI assistants may read everything but the desk, the passes and the control room.

## Before going live

1. The server: database, PINs, Microsoft sign-in, payment account, where news is sent. See `../orange-wheels-api/README.md`.
2. The terms and conditions are still on the old website. Paste them in the control room, or the link breaks.
3. A lawyer reads `privacy/`, the terms and the pass rules.
4. Add the old addresses that Google knows to `MOVED` in `admin/make/content.js`. The ones we know are there.
5. In Cloudflare, allow search engines and AI assistants (Security, Bots). The old website turned them away.
6. Afterwards: send `sitemap.xml` to Google Search Console and Bing Webmaster Tools, and put the new page of each branch on its
   Google Business Profile.

## How the walk works

The walk is ten stretches of film, one from each stop to the next. Each stretch ends on the exact frame the next one
starts with, so together they are one unbroken shot. Every stretch comes twice:

- `N.lite.mp4`, the light version: every third frame, 640 x 360 or 360 x 640, some 250 KB. It loads first, for all
  stretches, and is shown while it is still arriving, so the walk moves almost from the start.
- `N.mp4`, the clip: 1920 x 1080 for `wide` and 810 x 1440 for `tall`. It takes over as it arrives.

`js/reel.js` takes the frames out of either file and has them decoded one by one (WebCodecs). The camera is nearly always
somewhere between two frames, so `js/paint.js` has the graphics chip (WebGL) make the picture for exactly that place, by
moving the pixels of the frames on either side. How they move is in `moves.bin`, one small file for each set. That works
up to three frames away, so in a fast walk some frames of the clip are left out, before the decoder gets near its limit.
Where it cannot keep up all the same, the light version takes over until the walk slows down. On a slow device the chip
draws fewer pixels. Without a graphics chip, one frame melts into the next instead.

Browsers without WebCodecs (Safari before 16.4 and Firefox before 130) get the sketch, `N.bin`, and nothing else: every
third frame, small, as pictures.

There is no `<video>` on the page. A video player cannot follow a scroll: a brisk walk needs up to 200 frames a second,
and phones will neither play nor seek that fast, which shows as stutter.

Near a stop, the film gives way to a sharper photograph of the same view. It moves along with the film while it comes and
goes, so nothing pops. The graphics chip gets each photograph ahead of time, in slices, while the camera rests.

The camera never skips. However far the page is scrolled, it walks the whole way there, faster the further it has to go.
The one exception is coming back up from the sections below the walk, where there is nothing to walk past. Let go of the
scroll between two rooms and it carries on to the next one. If a stretch has not arrived yet, the walk waits for it, for
a second or so, and says how far along the download is. After that it goes on without, from one photograph to the next.

With a mouse or a keyboard, the page scrolls and the camera follows. On a touch screen it is the other way round: a swipe
moves the camera and the page stays put until the walk ends. One swipe goes one room on. More swipes hurry it along, but
never send it more than one room beyond the next, so nothing piles up and runs away. From the last room, a swipe scrolls
on down the page as usual.

## Where things are

| File | What it holds |
| --- | --- |
| `index.html` | The home page with the walk. Locations, events and the head are filled in by the build |
| `css/site.css` | The styling. The plain page comes first, then the film (`.film-on`) |
| `css/pages.css` | What the other pages have on top of that |
| `js/journey.js` | Turns scroll into a place in the walk; the words, the quick-select bar, the tour |
| `js/icons.js` | The signs on the quick-select bar |
| `js/film.js` | Decides what to load and draws the right frame |
| `js/files.js` | Brings the files in, the most urgent first, and picks up where a download was broken off |
| `js/reel.js` | Decodes the film frame by frame |
| `js/moves.js` | How the picture moves from each frame to the next |
| `js/paint.js` | Makes the picture for any place between two frames |
| `js/cut.js` | Unpacks the photographs in the background |
| `js/media.js` | Length, size and pacing curve of every stretch |
| `js/hours.js`, `js/places.js` | "Open until 10pm", in Gulf time whatever the visitor's clock says, and the filter |
| `js/menu.js` | The menu on small screens, and the mark on the section being read |
| `js/events.js` | Takes each item under "What's on" off the page when it ends (`data-until`) |
| `js/moving.js` | The photos that move a little on the pages of the play zones: a film without sound from `media/loops/`, only while it is in view, with a button to pause it. A picture changed in the control room has no film |
| `js/row.js` | The swipe row under "What's on": arrows, and dots that say where one is. The two clubs in front are `CLUBS` in `admin/make/pages.js`; their words and pictures are changed in the control room |
| `js/ruleset.js`, `js/rules.js` | What makes a request or a pass valid, and what it costs. The server uses the same rules |
| `live/data.js` | The facts the scripts need. Written with the pages |
| `js/party.js`, `js/passes.js`, `js/my.js`, `js/desk.js` | The birthday planner, the pass shop, a pass with its QR code, the desk |
| `admin/` | The control room: `admin.js` (door and first page), `site.js` (the editor), `families.js` (parties and passes) |
| `admin/make/` | The content, the page templates, what is checked before publishing, and the list of changes |
| `js/form.js`, `js/api.js`, `js/demo.js` | What the forms share, the way to the server, and a pretend server for previews |
| `js/marketing.js` | Consent, events, where a visitor came from |
| `js/lib` | Two QR code libraries: one writes, one reads where the browser cannot |
| `_headers`, `_redirects` | Security rules and the old addresses, for Cloudflare or Netlify. Written by the build |
| `js/sound.js` | The music box and the footsteps, made in the browser. Off until asked for |
| `media/wide`, `media/tall` | The photographs and the film in its three versions, landscape and portrait |

To change opening hours, edit both the written line and `data-hours` beside it: seven entries, Monday to Sunday, on a
24-hour clock. `24` is midnight and `25` is 1am the next day.

## Without motion or scripts

With "reduce motion" switched on, without JavaScript, or in a window too small to hold the words (such as a page zoomed
to 400%), the same page shows the rooms as large photographs one after another. Data saver keeps the walk but loads the
light version only.

## The pictures

The stills, the film and everyone in them are computer-generated, modelled on the real play areas. No real child or
parent is shown. Every branch is laid out a little differently, so details will not match any one of them. The footer
says so too. The photographs and drawings used as a guide are not in this repository.

The menu on the café screens is the real one, with prices, and it is part of the film. When it changes, still 8 and
clips 7 and 8 of both sets need to be made again.

To replace a stretch, encode the clip like this. All clips of a set must share these settings, because they are decoded as
one film. There must be no B-frames:

    ffmpeg -i shot.mov -an -c:v libx264 -crf 25 -preset slow -g 10 -keyint_min 10 -sc_threshold 0 -bf 0 -refs 3 -pix_fmt yuv420p -movflags +faststart media/wide/3.mp4

The more evenly the picture moves from frame to frame, the smoother a slow scroll looks. Make the light version from it.
It has every third frame (`EVERY` in `js/media.js`) and the last one, here number 293 of a clip of 294:

    ffmpeg -i media/wide/3.mp4 -an -vf "select='not(mod(n,3))+eq(n,293)',setpts=N/30/TB,scale=640:360:flags=lanczos" -r 30 -c:v libx264 -crf 30 -preset veryslow -g 12 -keyint_min 12 -sc_threshold 0 -bf 0 -refs 2 -pix_fmt yuv420p -movflags +faststart media/wide/3.lite.mp4

The sketch, `3.bin`, is every third frame as a WebP picture, 624 pixels wide (378 for `tall`): the number of frames, then
the length of each in bytes (both as 32-bit little-endian integers), then the frames one after another.

`moves.bin` holds the movement of all ten stretches, one after another. An optical flow tool such as OpenCV's gives it:
for each step from one frame to the next, how far every part of the picture moves, at 9 x 16 places (16 x 9 for `wide`),
in widths of the picture. For each stretch, first the size of every step, the median distance: one byte, 255 times the
square root of ten times it. Then, for every fourth step and the last, the shape of the movement: row by row, for each
place, the distance across and down divided by the size of the step and by 8. Both are one signed byte: 127 times the
square root, with a minus sign for a move left or up. Without the file, frames melt into each other.

Then update the stretch in `js/media.js`: its frame count, the size of its three files (and of `moves.bin`) in bytes, and
its curve, which says how far through the film to be at evenly spaced points of the way. `[0, 1]` is a fine start. The first and last frames must match the stills on
either side.

## The map of the branches

`js/coast.js` flies over a model of the country: `media/coast/` holds the whole country (`all`), the coast, Abu Dhabi, and Dubai with Sharjah, each in a wide and a tall picture. The wide one of the country is wider than the others (21 to 9), so that the whole country fits on a low screen. From far away one wheel on a stick stands for each city. The names of areas are in `AREAS`, with their Arabic in `js/ar.js`, and step aside where a branch needs the room. The outline of the country comes from Natural Earth, which is in the public domain. Small islands that it leaves out, or gives to another country, were added by hand; `ISLES` keeps the wheels and names off them. The borders and islands need the company's approval before going live. Every branch has a place (`spot: [latitude, longitude]`), which the control room asks for under the branch. The script works out where that is in each picture, so the pictures and the numbers in `VIEWS` belong together: change one and the wheels stand in the wrong place. A wheel turns while its branch is open. A branch without a place is in the list only.

`js/maps.js` makes the directions. On an iPhone they open Apple Maps, on other phones Google Maps, with the other apps next to them, and on a computer Google Maps in the browser. They look for the name of the branch, or for `find` where the name is not enough. A Google Maps link that the office fills in comes first.

"Nearest to me" asks for the visitor's location and works out the distance in the browser. The location is not sent anywhere.
