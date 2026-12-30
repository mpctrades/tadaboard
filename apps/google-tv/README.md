# Google TV app

A small Android app that shows the player (`apps/player`) on the whole TV screen. All the drawing stays in the player, so a new theme needs no new app.

## Try it

1. Start the project: `./start.sh` in the root folder.
2. Connect the TV or the stick to this Mac with `adb`, or start an emulator.
3. Let the TV reach the player on the Mac. Do it again after each reconnection: `adb reverse tcp:5174 tcp:5174`
4. Open this folder in Android Studio and press Run. Or, with Java from Android Studio: `./gradlew installDebug`

There is no release build yet: it needs a public https address for the player (A0-5).
