# HouseMove 3

A house move on one Android phone, started again from the need itself: get everything you own from one home to the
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
| `Photos.kt`, `Camera.kt` | Taking, keeping and showing photos |
| `Eyes.kt` | Reading photos on the phone (Google ML Kit, models inside the app) |
| `Copies.kt`, `Paper.kt` | The saved copy, and the lists as PDF |
| `App.kt`, `PackScreens.kt`, `MoveScreens.kt`, `MoreScreen.kt` | The screens |

The app has no internet permission: ML Kit's is taken out in the manifest, with the parts that would report usage.

## Build and test

JDK 21 and the Android SDK.

```
./gradlew :app:testDebugUnitTest          # the rules, saving, and every screen tapped through; pictures in app/build/screens
./gradlew :app:assembleRelease            # app/build/outputs/apk/release/app-release.apk
./gradlew :app:connectedDebugAndroidTest  # camera, reading photos and PDFs on a phone or emulator
```

Not yet: sharing a move between phones, and the iPhone.
