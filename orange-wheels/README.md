# Orange Wheels

A website for the Orange Wheels indoor play areas. It opens on the shopfront. Scrolling walks you through the door and
on from room to room, each one building itself out of clockwork, until the whole centre is seen from above as one wheel.
Below the film are the locations with live opening times, ways to visit, birthdays, membership and common questions.

## Run it

There is no build step and nothing to install. Serve the folder and open it:

    python3 -m http.server 8000 --directory orange-wheels

Opening `index.html` straight from disk will not work, because browsers do not load script modules from `file://`.
Any static host will do. The whole site is about 76 MB, nearly all of it film. A visitor downloads one set of clips,
wide (about 45 MB) or tall for phones (about 26 MB), two at a time, starting with the ones nearest to where they are.
Until a clip arrives, still pictures stand in for it, with a soft cut between rooms.

## Where things are

| File | What it holds |
| --- | --- |
| `index.html` | Every word on the page, the opening hours (`data-hours`), prices and links |
| `css/site.css` | All styling. The plain page comes first, then the film (`.film-on`) |
| `js/journey.js` | Turns scroll into a place in the film; the words, the small wheel, the tour, the finale |
| `js/film.js` | Loads the clips and draws the right frame |
| `js/media.js` | Length, size and pacing curve of every clip |
| `js/hours.js`, `js/places.js` | "Open until 10pm", in Gulf time whatever the visitor's clock says, and the filter |
| `js/sound.js` | The music box and the ratchet, made in the browser. Off until asked for |
| `media/wide`, `media/tall` | A still for each stop and a clip for each trip, landscape and portrait |

To change opening hours, edit both the written line and `data-hours` beside it: seven entries, Monday to Sunday, on a
24-hour clock. `24` is midnight and `25` is 1am the next day.

## Without motion or scripts

With "reduce motion" switched on, or without JavaScript, the same page shows the rooms as large photographs one after
another. Data saver keeps the scroll but uses the stills only.

## The pictures

The stills and clips are computer-generated from photographs of the real play areas, with nobody in them. Details can
differ from any one branch, and the birthday set-up and the view from above are imagined. The footer says that they are
computer-generated. The original photographs are not in this repository.

To replace a clip, keep it at 24 frames a second with a keyframe at least every 8 frames so that it can be scrubbed:

    ffmpeg -i shot.mov -an -c:v libx264 -crf 27 -preset slow -g 8 -bf 0 -pix_fmt yuv420p -movflags +faststart media/wide/3.mp4

Then put its frame count and size in bytes into `js/media.js`. Its first and last frames should match the stills on
either side.
