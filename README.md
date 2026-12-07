This is a new [**React Native**](https://reactnative.dev) project, bootstrapped using [`@react-native-community/cli`](https://github.com/react-native-community/cli).

# Getting Started

> **Note**: Make sure you have completed the [Set Up Your Environment](https://reactnative.dev/docs/set-up-your-environment) guide before proceeding.

## Step 1: Start Metro

First, you will need to run **Metro**, the JavaScript build tool for React Native.

To start the Metro dev server, run the following command from the root of your React Native project:

```sh
# Using npm
npm start

# OR using Yarn
yarn start
```

## Step 2: Build and run your app

With Metro running, open a new terminal window/pane from the root of your React Native project, and use one of the following commands to build and run your Android or iOS app:

### Android

```sh
# Using npm
npm run android

# OR using Yarn
yarn android
```

### iOS

For iOS, remember to install CocoaPods dependencies (this only needs to be run on first clone or after updating native deps).

The first time you create a new project, run the Ruby bundler to install CocoaPods itself:

```sh
bundle install
```

Then, and every time you update your native dependencies, run:

```sh
bundle exec pod install
```

For more information, please visit [CocoaPods Getting Started guide](https://guides.cocoapods.org/using/getting-started.html).

```sh
# Using npm
npm run ios

# OR using Yarn
yarn ios
```

If everything is set up correctly, you should see your new app running in the Android Emulator, iOS Simulator, or your connected device.

This is one way to run your app — you can also build it directly from Android Studio or Xcode.

## Step 3: Modify your app

Now that you have successfully run the app, let's make changes!

Open `App.tsx` in your text editor of choice and make some changes. When you save, your app will automatically update and reflect these changes — this is powered by [Fast Refresh](https://reactnative.dev/docs/fast-refresh).

When you want to forcefully reload, for example to reset the state of your app, you can perform a full reload:

- **Android**: Press the <kbd>R</kbd> key twice or select **"Reload"** from the **Dev Menu**, accessed via <kbd>Ctrl</kbd> + <kbd>M</kbd> (Windows/Linux) or <kbd>Cmd ⌘</kbd> + <kbd>M</kbd> (macOS).
- **iOS**: Press <kbd>R</kbd> in iOS Simulator.

## Congratulations! :tada:

You've successfully run and modified your React Native App. :partying_face:

### Now what?

- If you want to add this new React Native code to an existing application, check out the [Integration guide](https://reactnative.dev/docs/integration-with-existing-apps).
- If you're curious to learn more about React Native, check out the [docs](https://reactnative.dev/docs/getting-started).

# Troubleshooting

If you're having issues getting the above steps to work, see the [Troubleshooting](https://reactnative.dev/docs/troubleshooting) page.

# Learn More

To learn more about React Native, take a look at the following resources:

- [React Native Website](https://reactnative.dev) - learn more about React Native.
- [Getting Started](https://reactnative.dev/docs/environment-setup) - an **overview** of React Native and how setup your environment.
- [Learn the Basics](https://reactnative.dev/docs/getting-started) - a **guided tour** of the React Native **basics**.
- [Blog](https://reactnative.dev/blog) - read the latest official React Native **Blog** posts.
- [`@facebook/react-native`](https://github.com/facebook/react-native) - the Open Source; GitHub **repository** for React Native.


## Architecture

Study Dojo follows a strict modular feature architecture:

### 5 Core Architectural Rules
1. **Isolated Core**: `src/core` must never import from `src/features`.
2. **Public API Boundaries**: A feature may import `src/core/*` and other features only through their `index.ts`. Never import another feature's inner files.
3. **Registry-Driven Integration**: Features are plugged in only by adding one line in `src/app/features.ts`. Never edit another feature to make room for a new one.
4. **Decoupled Communication**: Features communicate solely via typed events on `src/core/events` or extension slots via `src/core/registry`. No direct state or cross-store coupling.
5. **Pure Logic Separation**: Screens contain UI only. Business logic lives in `logic/` as pure, portable functions (no React Native imports) unit-tested with Jest. Database access lives only in `data/` repositories.

### Adding a feature

1. **Create the feature folder** (`src/features/<name>/`):
   - `logic/` — pure TypeScript functions (no React Native or DB imports) covered by Jest unit tests.
   - `data/` — SQLite repository calls (`getDb()`) and MMKV `createSetting(...)` preferences.
   - `components/` & `screens/` — UI components/screens using theme tokens from `src/core/theme`.
   - `index.ts` — the small public API barrel (cross-feature imports must only go through `index.ts`).
2. **Declare the manifest** (`src/features/<name>/feature.ts`):
   - Export `manifest: FeatureManifest` registering any `tabs`, `subTabs`, root `screens`, `slots`, `backup` provider, `startupRoute`, or `init()` hook.
3. **Plug it in** (`src/app/features.ts`):
   - Add **one import line** and **one array entry** to `features` in `src/app/features.ts`. Never edit `src/core` or other features to make room for a new feature.

### Extension Points: Slots & Events

**Slots** (`src/core/registry/types.ts`)

| Slot | Hosted by | Filled by (current order) |
|---|---|---|
| `home.dashboard` | `HomeScreen` | _(open for future Home dashboard widgets)_ |
| `focus.setupHints` | `SimpleTimerScreen`, `PomodoroScreen` | `silence` (permission hint, 10) |
| `focus.activeBadges` | `ActiveSessionView` | `silence` (`Silence ON` / hint badge, 10) |
| `focus.breakPanel` | `ActiveSessionView` (Pomodoro breaks) | `cards` (break quick review card, 10) |
| `onboarding.steps` | `OnboardingScreen` | `onboarding` (10), `subjects` (20), `settings` (30), `silence` (40), `focus` (50) |
| `settings.sections` | `SettingsScreen` | `settings` goal (5), `silence` (10), `subjects` (20), `settings` feedback (30), `settings` appearance (40), `backup` (50), `settings` about (90) |

**Event bus** (`src/core/events/events.ts`)

| Event | Payload | Emitted by | Used by |
|---|---|---|---|
| `focus/phaseStarted` | `{ sessionId, phase, endsAt, silence }` | `focus` controller | `silence`, notifications, feedback |
| `focus/paused` | `{ sessionId }` | `focus` controller | `silence`, notifications |
| `focus/resumed` | `{ sessionId, phase, endsAt, silence }` | `focus` controller | `silence`, notifications |
| `focus/awaitingNext` | `{ sessionId, nextRound }` | `focus` controller | notifications, feedback |
| `focus/stopped` | `{ sessionId }` | `focus` controller | `silence`, notifications |
| `focus/finished` | `{ sessionId, focusedSecs, completed }` | `focus` controller | `silence`, notifications, feedback |
| `sessions/saved` | `{ sessionId, day }` | `sessions` | sessions hooks, `stats` |
| `cards/changed` | `{ subjectId }` | `cards` | card count hooks, `cards` library/review |
| `cards/reviewed` | `{ cardId, rating }` | `cards` | `cards` library/review, `stats` |
| `subjects/changed` | `{}` | `subjects` | `cards`, `stats`, `home` |
| `subjects/deleted` | `{ subjectId }` | `subjects` | `cards`, `sessions`, `stats` |
| `backup/restored` | `{}` | `backup` | all feature stores reload |

## Known limits

- **Background Alarm Delivery in Doze Mode**: Phase completion alerts scheduled via Android's AlarmManager (`allowWhileIdle: true`) use inexact alarms to respect system battery optimizations without requiring the sensitive `SCHEDULE_EXACT_ALARM` special permission on Android 12+. Consequently, while an ongoing notification displays a continuous live countdown in the status bar, the audible/vibrating completion alert may be delayed by a few minutes when a device is deep in Android Doze mode on certain OEM power management configurations.

## Backup format

Study Dojo exports user data as a single UTF-8 JSON file (`max 20 MB`) with the structure `{ "app": "study-dojo", "format": 1, "schemaVersion": <number>, "exportedAt": <epochMs>, "data": { "<providerId>": <payload> } }`, containing `subjects`, `sessions`, `cards` (`{ cards, reviews }`), and allow-listed `settings` MMKV preferences (never `focus.activeState`).

How a new feature adds a `BackupProvider`:
1. Implement a `BackupProvider` (`{ id, order, export, clear(db), import(data, db) }`) with strict hand-written payload validation.
2. Attach it to `backup:` on the feature's `FeatureManifest` in `src/features/<name>/feature.ts`.
3. Register the manifest in `src/app/features.ts` — the backup engine automatically includes it in exports and atomic `db.transaction` restores.
