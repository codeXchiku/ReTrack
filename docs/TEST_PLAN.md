# ReTrack — Version 1 Test Plan

Run this checklist in full on **both** the **debug build** (Metro connected) and the **release APK** (`android/app/build/outputs/apk/release/app-x86-release.apk` / `app-arm64-v8a-release.apk`).

---

## A. Fresh install & Onboarding
1. Uninstall previous app (`adb uninstall com.retrack`) and install target APK.
2. Launch app -> Welcome screen displays.
3. Step 2 (Subjects): select subjects (e.g. `Physics`, `Chemistry`) and test custom subject input -> Continue.
4. Step 3 (Goal & Exam): adjust daily goal (`-`/`+`), enter optional exam name and date -> Continue.
5. Step 4 (Silence / DND): inspect DND status chip and grant/verify `ACCESS_NOTIFICATION_POLICY` -> Continue.
6. Step 5 (Notifications): allow/continue notification permission -> land on **Home** screen.

## B. Simple Timer
1. Open `Focus -> Simple`. Pick a subject (`Physics`) and `Countdown` duration (e.g. `15m` or dev short duration).
2. Tap `START` -> timer counts down; tap `Pause` -> timer pauses cleanly; tap `Resume` -> countdown resumes.
3. Tap `Stop` -> confirm `End Session` -> finished summary saves focused time; return via `Done`.
4. Switch to `Stopwatch` mode -> start -> verify elapsed time increments -> stop -> confirm save/summary.
5. Tap `Custom` duration -> open numeric keyboard, enter custom minutes (e.g. `20`), verify timer updates.
6. Toggle `Keep screen on` ON and OFF (`KEEP_SCREEN_ON` flag checks via `dumpsys window`).
7. Start timer, press Home (`background`) for a few seconds, return to app -> verify remaining/elapsed time stays accurate.
8. Start timer, force-stop / kill process, relaunch app -> verify active session restores (`focus.activeState`).

## C. Pomodoro
1. Open `Focus -> Pomodoro`. In debug/dev (or short preset), verify full cycle:
   - Focus round 1 -> phase completes with `awaitingNext` prompt & notification.
   - Start Break -> Break panel renders `BreakReviewCard` -> test `Skip break` on a later break or let break complete cleanly.
   - Advance through rounds into `longBreak` and final `sessionFinished` screen.
2. Confirm phase-completion notifications fire at each phase end and the ongoing notification updates while running.

## D. Silence (Do Not Disturb)
1. Grant DND access (`Settings -> Silence -> Do Not Disturb access` -> `GRANTED` or `cmd notification allow_dnd com.retrack`).
2. Start a Focus phase with `Silence` ON -> verify `adb shell settings get global zen_mode` switches to `1` (`PRIORITY`).
3. Verify `zen_mode` restores to `0` during Break, Pause, Stop, and normal Finish.
4. Start a Focus phase (`zen_mode = 1`), inspect scheduled backup alarm (`dumpsys alarm | grep com.retrack`), kill/force-stop app mid-focus, verify alarm or launch safety net restores `zen_mode` cleanly.
5. Manually turn Android DND ON before starting focus (`cmd notification set_dnd on`), start & stop focus -> verify user's pre-existing DND stays untouched (`1`) afterwards.
6. Revoke DND permission (`Settings`), start Focus -> verify hint banner (`Silence needs permission - tap to fix`) shows cleanly without crash or blocking timer.

## E. Flashcards
1. Open `Cards -> Library`: create multiple cards using `Save & next` inside `CardEditor`.
2. Open a subject (`SubjectCardsScreen`): verify card list and counts (`X cards  |  Y due`), tap a card to edit front/back and `Save`, then reopen and delete a card via Confirm dialog.
3. Open `Cards -> Review`: start review, flip card (`Show answer`), test all 3 ratings (`Forgot`, `Hard`, `Easy`).
4. Verify a `Forgot` card is re-queued (`requeueForgotten`) in the same session, and new cards stop introducing past the daily quota (`20/day`).
5. During a Pomodoro break (`ActiveSessionView`), tap `Quick review` from `focus.breakPanel` (`BreakReviewCard`) -> review up to 5 cards -> exit cleanly back to break timer.

## F. Stats & Home
1. Inspect `Home`: greeting, Goal ring percentage & target text, Streak tile (`10m` daily streak threshold), Exam countdown chip (`EXAM IN X DAYS` / `TODAY!`), Subject filter chips, and `START FOCUS` / `RESUME SESSION` button.
2. Seed / complete sessions (`>10m` on consecutive days) and inspect `Me -> Stats`: weekly `M..S` bar chart (tap bar tooltip), `BY SUBJECT` stacked split bar, `STREAK (last 4 weeks)` grid, and live updates immediately after saving a new session or review.

## G. Settings
1. Open `Me -> Settings`: update Daily Study Goal, Exam name/date, Silence default toggle, Vibration toggle, Alert sound toggle, and Theme (`System` / `Dark` / `Light`).
2. Force-stop and relaunch app -> verify every control persists identically across restarts.

## H. Backup & Restore
1. Tap `Export backup` -> verify system Share chooser opens with `study-dojo-backup-YYYY-MM-DD.json`.
2. Start a focus session and tap `Import backup` -> verify active-session refusal toast (`cannot restore while a timer is active`).
3. Stop session, attempt `Import backup` with a corrupt/non-JSON file -> verify clean rejection toast without wiping existing DB.
4. Change/wipe data (e.g. delete a subject/card), then tap `Import backup` with a valid backup JSON -> confirm restore -> verify subjects, cards, reviews, sessions, and settings return intact.

## I. Robustness
1. Turn **Airplane mode ON** (`settings put global airplane_mode_on 1`) -> run Focus, Cards, Stats, Settings -> verify zero errors or network dependency.
2. Verify low-storage error path handling in backup service (`Backup` tests / IO guard).
3. Attempt orientation change -> verify portrait orientation lock holds (`MainActivity` `screenOrientation="portrait"`).
4. Set `settings put system font_scale 1.5` -> inspect Home, Active timer (`maxFontSizeMultiplier`), Cards, Stats, Settings -> restore `font_scale 1.0`.
5. Set `wm size 720x1280` & `wm density 320` -> inspect all main screens -> restore `wm size reset && wm density reset`.
6. Run Monkey stress test: `adb shell monkey -p com.retrack --pct-syskeys 0 -v 500` -> zero FATAL/ANR.
7. Run an active focus session with screen on for 20 minutes idle (or verified soak + timer accuracy check) -> zero crash, smooth timekeeping, low idle CPU.

## J. Architecture, Offline & Release Gates
1. `npm run check` (`tsc --noEmit`, `eslint .`, `jest`) exits 0 with 0 warnings.
2. `grep -rn "@/features" src/core/` returns empty (`src/core` imports no features).
3. No feature imports another feature's inner files (`__tests__/architecture.test.ts` passes).
4. SQLite migrations `0001..0005` in `src/core/db/migrations/` are unchanged vs Appendix A / git history.
5. Merged release manifest (`android/app/build/intermediates/merged_manifests/release/processReleaseManifest/arm64-v8a/AndroidManifest.xml`) contains **no** `android.permission.INTERNET` and matches approved release permissions.
6. Release APK (`./gradlew assembleRelease`) & AAB (`./gradlew bundleRelease`) build cleanly; size & cold-start median stay within 10% of SD-029 (`31,025,034 B` x86 / `29,783,456 B` arm64-v8a; `835 ms` cold-start median); release `adb logcat -d | grep -E "FATAL|ANR|ClassNotFound|NoSuchMethod"` is empty.
