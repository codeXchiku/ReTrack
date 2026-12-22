# ReTrack (Study Dojo)

**ReTrack** is a lightweight, **100% offline** Android focus timer and spaced-repetition flashcard app built with React Native CLI and strict TypeScript for exam preparation students. There are no accounts, no cloud sync, no ads, no analytics, and no `INTERNET` permission in release builds.

## What it does

- **Focus timers**: Countdown timer (`15m`/`30m`/`45m`/`60m`/custom), Stopwatch, and full 4-round Pomodoro cycles (`25m/5m/15m` or custom) with persistent background restoration (`MMKV`), screen keep-awake toggle, and live notification updates (`@notifee/react-native`).
- **Automatic Do Not Disturb (Silence)**: Automatically enables Priority DND during active focus phases and restores previous DND state on pause, break, stop, completion, app relaunch, or scheduled backup alarm (`DndRestoreReceiver`).
- **Spaced-repetition flashcards**: Create subjects and cards (`CardEditor`), browse paginated subject libraries (`SubjectCards`), review due & new cards (`ReviewSession` with `Forgot` / `Hard` / `Easy` scheduling and forgotten-card re-queuing), and run 5-card `Quick review` sessions during Pomodoro breaks.
- **Home & Stats**: Daily goal progress ring, 10-minute qualifying streak tracker, target exam countdown chip, weekly `M..S` bar chart, per-subject split bar, and 4-week streak grid (`react-native-svg`).
- **Offline JSON backup**: Export all subjects, sessions, cards, reviews, and allow-listed preferences into a single portable `.json` file (`react-native-share`) and restore atomically inside one SQLite transaction (`@react-native-documents/picker` + `op-sqlite`).

## Folder structure

```text
android/                     Native Android project (MainActivity, DndModule/DndRestoreReceiver, Gradle, R8)
docs/                        BUILD_PROMPTS.md & TEST_PLAN.md
__tests__/                   Jest unit, architecture, contrast, and render-isolation suites
src/
  app/                       App root, RootErrorBoundary, bootstrap(), and features.ts registry list
  navigation/                Bottom tabs (Home, Focus, Cards, Me), sub-tabs, and RootNavigator
  core/                      Shared infrastructure (db + migrations, events, navigation, registry,
                             storage, theme, time, ui, haptics, utils)
  dev/                       __DEV__-only DevMenu, UiGallery, BackupDevCard, and stats seeder
  features/                  Self-contained vertical feature slices:
    backup/  cards/  focus/  home/  onboarding/  sessions/  settings/  silence/  stats/  subjects/
```

## Architecture

Study Dojo enforces 5 non-negotiable architectural rules (verified automatically by `eslint` and `__tests__/architecture.test.ts`):

1. **Isolated Core**: `src/core` must never import from `src/features`.
2. **Public API Boundaries**: A feature may import `src/core/*` and other features **only** through their `index.ts`. Never import another feature's inner files.
3. **Registry-Driven Integration**: New features plug in **only** by adding one import and one entry in `src/app/features.ts`. Never edit `src/core` or other features to make room for a new one.
4. **Decoupled Communication**: Cross-feature communication goes exclusively through typed events on `src/core/events` (`eventBus`) or UI extension `Slot`s in `src/core/registry`.
5. **Pure Logic Separation**: Screens hold UI only. Business logic lives in `logic/` as pure functions (no React Native or DB imports) unit-tested with Jest; SQLite access lives only in `data/` repositories.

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

### Reference Tables: Slots, Events & Migrations

**Slots** (`src/core/registry/types.ts`)

| Slot | Hosted by | Filled by (current order) |
|---|---|---|
| `home.dashboard` | `HomeScreen` | `todos.today` (`todos`, 10), `todos.earlier` (`todos`, 11) |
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
| `todos/changed` | `{ day: string }` | `todos` | `useDayTodos`, `usePendingPastDays`, `useHistoryDays` |

**Database migrations** (`src/core/db/migrations/`, forward-only)

| ID | File | Creates | Ticket |
|---|---|---|---|
| 0001 | `0001_app_meta.ts` | `app_meta` | SD-004 |
| 0002 | `0002_subjects.ts` | `subjects` | SD-006 |
| 0003 | `0003_sessions.ts` | `sessions` | SD-009 |
| 0004 | `0004_cards.ts` | `cards` | SD-017 |
| 0005 | `0005_reviews.ts` | `reviews` | SD-017 |
| 0006 | `0006_todos.ts` | `todos` | SD-032 |

## Backup format

Exports are written as a single UTF-8 JSON file (`max 20 MB`):

```json
{
  "app": "study-dojo",
  "format": 1,
  "schemaVersion": 5,
  "exportedAt": 1733500000000,
  "data": {
    "subjects": [],
    "sessions": [],
    "cards": { "cards": [], "reviews": [] },
    "settings": {}
  }
}
```

- Active sessions refuse backup restore cleanly.
- Imports validate envelope + schema + per-provider payloads before running an atomic SQLite `clear` + `import` inside one transaction (`focus.activeState` is never overwritten).

## Build & test commands

```sh
# Install JS dependencies
npm install

# Run static typecheck, ESLint (including architecture boundaries), and Jest tests
npm run check

# Run full regression checklist manually
# See docs/TEST_PLAN.md

# Debug build + Metro (requires ANDROID_HOME set)
npm start
npm run android

# Release APK splits (arm64-v8a, armeabi-v7a, x86, x86_64, universal)
cd android && ./gradlew assembleRelease

# Release Android App Bundle (AAB for Google Play)
cd android && ./gradlew bundleRelease
```

Release outputs live under:
- `android/app/build/outputs/apk/release/` (per-ABI APKs + `app-universal-release.apk`)
- `android/app/build/outputs/bundle/release/app-release.aab`

Signing is read automatically from a git-ignored `android/keystore.properties` (or `~/.gradle/gradle.properties` `MYAPP_UPLOAD_*` properties), falling back to the debug keystore if no release keystore is configured yet.

## Known limits

- **Inexact alarms in Doze mode**: Phase alerts and DND restore backup alarms use `allowWhileIdle` inexact alarms to avoid requiring the restricted `SCHEDULE_EXACT_ALARM` permission on Android 12+. Deep Doze may delay background completion sounds/alerts by a few minutes while the live foreground notification continues updating.
- **Android-only Silence (DND)**: System Do Not Disturb control (`NotificationManager.setInterruptionFilter`) is implemented for Android only (`SilenceSection` notes this directly in UI).
- **OEM battery savers**: Aggressive background killing on Xiaomi (MIUI/HyperOS), Oppo/Realme (ColorOS), Vivo (Funtouch/OriginOS), or Samsung OneUI may throttle background services unless ReTrack is excluded from OEM battery restrictions.

## Next ideas (not built)

- Guided iOS Focus / Shortcuts setup instructions (since iOS forbids third-party DND toggling).
- Optional on-device distracting-app blocker integration during focus phases.
- Image attachments on flashcard fronts/backs stored locally under app data.
- Android home-screen widgets for streak progress, daily goal ring, and quick focus start.
