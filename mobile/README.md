# MYDAY — Your Personal Life Tracker (Android)

Native Android implementation built with Expo and React Native. This mobile app is separate from the older web prototype in the repository root.

## Current app layout

The app has exactly three main tabs:

- **Home** — daily task performance score, completed/total tasks, activity count, selfie count, and recent history.
- **Activity** — default **Daily Task** and **Selfie Pick** cards, plus user-created activity cards.
- **History** — chronological list of tasks, activity logs, selfies, and notes.

### Daily Task card
Add tasks, mark them complete or pending, and see them reflected in Home performance and History.

### Selfie Pick card
Open the front camera, take a selfie, add a title and notes, and save the image and record in the connected folder.

### Custom activity cards
Create cards such as Gym, Reading, Coding, or Work. Log an activity from a card with an optional note.

## Connect a data folder

1. Install and open MYDAY.
2. Tap **Menu → Connect folder**.
3. In Android's folder picker, create or select a folder such as **Documents/MYDAY** and tap **Use this folder**.
4. MYDAY stores its records in `myday-life-data-v2.json` and selfie images as separate photo files in the same folder.

A folder must be connected before adding or changing records. This ensures saved records are written to the selected folder rather than being kept only in temporary app memory. The app remembers the selected folder permission reference in Android app preferences. Android may require access to be granted again after reinstalling or moving/deleting the folder.

The new v2 data file keeps the previous prototype's `myday-data.json` file untouched.

## Run locally

Requires Node.js 20.19+ and Android Studio / Android SDK.

```bash
cd mobile
npm install
npx expo install --fix
npx expo run:android
```

The repository includes a GitHub Actions workflow for a debug APK build. Check the Actions page for the actual build result; source commits alone do not mean an APK has been built or tested.

## Storage and privacy

- No server account or cloud upload is implemented.
- MYDAY writes tasks, cards, activity logs, selfie metadata and notes to the selected folder.
- Selfie image files are copied into that same folder.
- MYDAY does not silently scan the phone.
- Keep a second backup copy of the MYDAY folder. If the folder is deleted, its saved records and photos are deleted too.

## Current limitations

- No background GPS tracking or automatic location history.
- No scheduled reminders or notifications yet.
- No edit/delete interface for saved tasks, cards, activity logs, or selfies yet.
- No cloud backup or multi-device sync.
- APK build and real-device camera/storage testing still need to be verified.
