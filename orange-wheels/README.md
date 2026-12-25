# Orange Wheels

A website for the Orange Wheels indoor play areas. It opens outside the shopfront. Scrolling walks you in past the front
desk and on through the shop without a cut: O-Town with its windmill, soft play, the toddler corner, the café and the party
room, and back out into the middle of the play hall, where everyone waves you in. Below the walk are the locations with
live opening times, ways to visit, birthdays, membership and common questions.

## Run it

There is no build step and nothing to install. Serve the folder and open it:

    python3 -m http.server 8000 --directory orange-wheels

Opening `index.html` straight from disk will not work, because browsers do not load script modules from `file://`. Any
static host will do. The whole site is about 66 MB, nearly all of it film. A visitor loads one set, wide (about 28 MB)
or tall for phones (about 24 MB), two files at a time, starting with the ones nearest to where they are. The walk can
start after about the first 0.5 MB.

## How the walk works

The walk is seven stretches of film, one from each stop to the next. Each stretch ends on the exact frame the next one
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
| `index.html` | Every word on the page, the opening hours (`data-hours`), prices and links |
| `css/site.css` | All styling. The plain page comes first, then the film (`.film-on`) |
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

The menu on the café screens is the real one, with prices, and it is part of the film. When it changes, still 5 and
clips 4 and 5 of both sets need to be made again.

To replace a stretch, encode the clip like this. All clips of a set must share these settings, because they are decoded as
one film. There must be no B-frames:

    ffmpeg -i shot.mov -an -c:v libx264 -crf 25 -preset slow -g 10 -keyint_min 10 -sc_threshold 0 -bf 0 -refs 3 -pix_fmt yuv420p -movflags +faststart media/wide/3.mp4

The more evenly the picture moves from frame to frame, the smoother a slow scroll looks. Make the light version from it.
It has every third frame (`EVERY` in `js/media.js`) and the last one, here number 293 of a clip of 294:

    ffmpeg -i media/wide/3.mp4 -an -vf "select='not(mod(n,3))+eq(n,293)',setpts=N/30/TB,scale=640:360:flags=lanczos" -r 30 -c:v libx264 -crf 30 -preset veryslow -g 12 -keyint_min 12 -sc_threshold 0 -bf 0 -refs 2 -pix_fmt yuv420p -movflags +faststart media/wide/3.lite.mp4

The sketch, `3.bin`, is every third frame as a WebP picture, 624 pixels wide (378 for `tall`): the number of frames, then
the length of each in bytes (both as 32-bit little-endian integers), then the frames one after another.

`moves.bin` holds the movement of all seven stretches, one after another. An optical flow tool such as OpenCV's gives it:
for each step from one frame to the next, how far every part of the picture moves, at 9 x 16 places (16 x 9 for `wide`),
in widths of the picture. For each stretch, first the size of every step, the median distance: one byte, 255 times the
square root of ten times it. Then, for every fourth step and the last, the shape of the movement: row by row, for each
place, the distance across and down divided by the size of the step and by 8. Both are one signed byte: 127 times the
square root, with a minus sign for a move left or up. Without the file, frames melt into each other.

Then update the stretch in `js/media.js`: its frame count, the size of its three files (and of `moves.bin`) in bytes, and
its curve, which says how far through the film to be at evenly spaced points of the way. `[0, 1]` is a fine start. The first and last frames must match the stills on
either side.
