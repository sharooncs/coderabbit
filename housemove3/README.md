# HouseMove 3

A house move on the family's Android phones, started again from the need itself: get everything you own from one home to the
other, and find it again.

- **Pack.** Photograph a box while it is open, write its number on two sides, tap the room it goes to.
- **Move.** Tap each number as it goes onto the van; the numbers left are the things left. At the new door, tap a number
  and the phone shows its room.
- **Find.** Search what was said about a box, its room, its number, or what the phone read in its photo.

It is its own app (`app.housemove3`): it installs beside HouseMove 2 (`moving-app/`) and never touches its data.

## What it is made of

One kind of thing, with a number, photos and one answer to "Where does it go?": a room, or With us, Storage, Not sure,
Sell, Give away, Bin (`Model.kt`). Colour means a room and nothing else (`Kit.kt`).

| File | What |
| --- | --- |
| `Model.kt` | The list, its rules and search |
| `Store.kt` | Saving on this phone, and undo |
| `Art.kt` | The drawing: cardboard, marker numbers, tape, paper |
| `Rooms.kt` | A poster for each kind of room, in shades of the room's own colour |
| `Scenes.kt` | The big box and how it is sealed, the van, the new home, the door |
| `Kit.kt` | The look, and the parts every screen is made of |
| `Photos.kt`, `Camera.kt` | Taking, keeping and showing photos |
| `Eyes.kt` | Reading photos on the phone (Google ML Kit, models inside the app) |
| `Copies.kt`, `Paper.kt` | The saved copy, and the lists as PDF |
| `App.kt`, `PackScreens.kt`, `MoveScreens.kt`, `MoreScreen.kt` | The screens |

## The look

The app is the move itself. A box is a cardboard box: open, seen from above with its photo in it, while it is at the old
home; shut, with tape across, once it is on the van. Its number is written on with a marker. A room is a roll of coloured
tape and a poster, and colour is used for nothing else. Everything is drawn in code, so it is sharp at any size; the
light comes from the top left. `ArtTest` puts the drawings on sheets in `app/build/screens/art-*.png`.

## A family's move

One link, no accounts (`family/README.md`). Each phone has everything and works without signal; what was done apart is put
together answer by answer, the newest winning (`Shared.kt`), so two people changing different things about one box both keep
what they did. Numbers are handed out so that no two phones use the same one; if two people write the same number anyway,
the second gets another and the app says which box to write over. Everything is locked on the phone (`Lock.kt`).

| File | What |
| --- | --- |
| `Shared.kt` | The move as single answers, how two phones' answers are merged, and undo that takes back only your own |
| `Lock.kt`, `Net.kt` | The locking, and the service's API |
| `Family.kt`, `FamilyScreens.kt` | Starting, joining, leaving; keeping up to date; the screens |

Photos and what the phone reads in them go nowhere but to the family: the parts of ML Kit that report its use to Google are
taken out in the manifest.

## Build and test

JDK 21 and the Android SDK.

```
./gradlew :app:testDebugUnitTest          # the rules, saving, and every screen tapped through; pictures in app/build/screens
./gradlew :app:assembleRelease            # app/build/outputs/apk/release/app-release.apk
./gradlew :app:connectedDebugAndroidTest  # camera, reading photos and PDFs on a phone or emulator
```

`FamilyTest` and `FamilyWalkTest` need the service running (`npm run dev` in `family/`, then `FAMILY_URL=http://127.0.0.1:8799`);
without it they are skipped.

Not yet: the iPhone.
