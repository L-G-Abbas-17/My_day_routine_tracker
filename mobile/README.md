# MYDAY Life OS (Android-first)

This is the native Android implementation track for the MYDAY project. It is separate from the existing GitHub Pages prototype in the repository root.

## Current working slice
- Native Android app shell (Expo / React Native).
- Daily life score from completed plans.
- Timestamped activity timeline.
- Planner with completion tracking.
- Daily reflection.
- Current-place logging with foreground location permission.
- Photo memories copied into the user-selected Android folder.
- JSON records written to `myday-data.json` in the selected folder.

## Phone folder setup
1. Install a development build of the app.
2. Open MYDAY → choose **MYDAY data folder**.
3. In Android's folder picker, create/select a folder such as **Documents/MYDAY** and tap **Use this folder**.
4. MYDAY creates `myday-data.json` there. Photo memories are copied into the same folder.
5. Keep that folder when moving phones or reinstalling. Copy it to a safe backup location regularly.

The app remembers the selected folder URI. Android may ask you to grant access again after reinstalling or moving/deleting the folder.

## Run locally
Requires Node.js 20.19+ and Android Studio / Android SDK.

```bash
cd mobile
npm install
npx expo install --fix
npx expo run:android
```

For an installable APK, create an EAS development/production build after configuring your Expo account, or build locally with Android Studio.

## Important Android storage design
The user-selected folder is accessed through Android's Storage Access Framework (SAF). MYDAY writes the JSON life-record database and photo files into that folder; it does not silently scan the phone. The folder is user-controlled and can be backed up or copied with a file manager.

This first implementation uses **foreground location capture** when the user taps “Record my current place”. Continuous background location, automatic geofence arrival/departure, scheduled notifications, full edit/delete tools, encrypted cloud backup, and multi-device sync are follow-up milestones and require additional permission flows and testing. Do not assume background GPS is active in this version.

## Data safety
- No server account or cloud upload is implemented.
- Personal records stay in the folder selected by the user.
- Keep a second copy of the MYDAY folder; if the folder itself is deleted, its records/photos are deleted too.
- The app stores a small folder permission reference in Android app preferences so it can reopen the chosen folder.
