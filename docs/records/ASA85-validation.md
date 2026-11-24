# ASA-85 implementation and validation — 2026-11-22

## Scope and native controls

Pre-change source is in `backups/asa85-20261122/`. No backend, quota, question selection, grading, or history schema changes were made.

- ASA-86: shared color, spacing, typography and accessibility tokens retained.
- ASA-87 / ASA-92: iOS uses Expo UI's actual SwiftUI `List`, recycled `ForEach`, `SwipeActions`, `Menu`, `NavigationStack` and `NavigationLink`. Full-swipe deletion is disabled; the existing 10-second provisional delete/Undo queue remains. A failed commit restores the source item. VoiceOver/menu actions provide gesture alternatives.
- ASA-88: immersive Review retained; rating can be corrected before recording. Fixed an invisible ambient animation extending Web scroll bounds after rating.
- ASA-89: existing UIKit native tabs remain on iOS, with SF Symbols, selected state and short labels. Web Dock now has icons and labels. Startup remains Review. Navigation never waits for decorative animation.
- ASA-90: shared duration/easing/spring tokens cover Web and fallback RN motion. Native SwiftUI/UIKit own iOS animation and respect OS preferences. Web list/detail transitions use the browser View Transitions API, restore keyboard focus and allow input during transitions. Unsupported browsers/reduced motion commit immediately. Native list/detail uses Apple's standard push/back gesture: Expo UI SDK 58 does not expose the native zoom navigation transition, so no JS imitation is installed.
- ASA-91: optional registration method/settings are progressively disclosed, primary registration controls use common GlassButton, iOS GlassButton is a real SwiftUI button (native glass where supported), input/errors and background generation behavior retained.
- ASA-92: JP/EN remain adjacent without cards or row gaps. Search/filter controls open on demand. Shared search supports NFKC, case normalization and multiple AND terms. Filters include learning state and material preparation/failure. Truncated text opens full detail.
- ASA-93: short contextual hints for navigation/reveal/rating/swipe/background generation, dismissible and persisted locally; account menu can replay them. Japanese and English text provided. No motion intensity preference added.
- ASA-94: iOS sheet now uses actual SwiftUI `.sheet`, native drag indicator, close action, interactive dismissal guard and hosted RN content. Web/non-iOS keep the existing fallback.

## Completed automated and browser checks

- Mobile TypeScript check: passed.
- Mobile tests: **47 passed**, including new search/status filtering and corrupt/persistent/replayed hint history cases, plus existing Undo, cancellation, accessibility contrast, voice, history and maximum-three-question logic.
- Web tests: **314 passed**.
- Web lint and production build: passed.
- iOS production JS/Hermes export: passed. This checks platform resolution and bundling; it is **not** Xcode native compilation. Basic physical interaction was separately confirmed by the user below.
- Expo dependency map check: up to date using the local SDK 58 map (online version endpoint unavailable in offline mode).
- Local-only Web fixture on port 5176, separate from Supabase users: registration, normalized search, filter controls, keyboard Enter to detail, return, deletion and Undo, reveal, rating correction, contextual hint replay passed.
- Browser viewports: 390×844, 375×667 and 820×1180. Standard Review at 375×667 and 820×1180 had no scrollable overflow after the ambient fix; no horizontal overflow. This is responsive browser QA, **not an iPhone/iPad test**.
- Resolved a pre-existing duplicate React key between account and streak controls; table corners are square to retain the compact list requirement.
- Evidence: `exports/asa85-qa/web-library-phone.jpg` (Web rendering only).

## ASA-95 physical and human acceptance — partly verified

The user confirmed all four iPhone / Expo Go checks passed on 2026-11-22: (1) native swipe → Delete → Undo, (2) row → detail → edge-swipe back, (3) editing sheet input and close, (4) Review rating correction. This verifies basic device interactions, not timing, long-run reliability or five-person first-use completion. Device model/current text size and accessibility preferences were not supplied. ASA-85 and ASA-95 stay open until physical acceptance. New native package `@expo/ui` requires a new TestFlight binary; existing build 4 cannot receive it via JavaScript alone. Expo Go SDK 58 can be used for initial UI checks; speech recognition and production performance must be tested in the signed application.

Record device model, iOS version, build number, text size, Reduce Motion / Reduce Transparency, low-power mode and connection before each run. Never record real private phrase contents in shared evidence.

1. Open Review, Add, Phrases repeatedly and rapidly change tabs. Check the last selected tab, safe areas, one-handed reach and keyboard behavior.
2. Add JP/EN, confirm the pair and save. For an already prepared phrase, time save press→saved confirmation; target ≤10 seconds. While materials are pending, switch tabs and add another phrase; reopen and verify the original is preserved.
3. Phrases: vertical scroll, short/aborted horizontal movement, swipe left, tap native Delete, Undo within 10 seconds, open via row/menu, native back swipe, edit, save, failed deletion and restoration. Only disposable test phrases should be deleted.
4. Review: reveal, select a rating, change it, confirm. Check that one result is recorded and session limits are unchanged. Try save failure/retry and interruption/resume without losing data.
5. Turn on OS Reduce Motion, Reduce Transparency, large text and VoiceOver, then repeat key actions. All actions need accessible non-gesture alternatives; long accessibility text may need a scrollable fallback rather than clipping.
6. Measure tap→first visible feedback with an external high-frame-rate camera (e.g. 120 fps, ≤8.4 ms frame resolution), counting frames from contact to first visible response; target <100 ms. Network completion is a separate metric. Web automation round-trip times are not a substitute.
7. Record native scroll/Dock/swipe with Xcode Instruments or equivalent native frame profiling when available; target 60 fps / 16.7 ms frame budget, and record dropped frames and test duration. A 60 fps screen recording is useful for visible stalls but cannot certify native frame timing. Windows JS export cannot measure this.
8. Repeat 10 minutes of Review/list scrolling. Record battery delta, heat, low-power mode and interrupted animations. No battery or frame-rate result has yet been measured.
9. About five first-time participants, without coaching, perform: add phrase; review; edit; delete+Undo; leave/reopen during background generation. Record completion, seconds, wrong taps, assistance and data loss per task. Target ≥90% over the 25 tasks; report the small sample. Current participant count: **0**. User cooperation is not a replacement for five first-time participants.

Use the CSV template below for raw observations. File follow-up issues for blockers and repeat the failed task before closing ASA-95.

```csv
participant,device,ios,build,task,completed,seconds,wrong_taps,assistance,issue
P1,,,,add,,,,,
P1,,,,review,,,,,
P1,,,,edit,,,,,
P1,,,,delete_undo,,,,,
P1,,,,background_generation,,,,,
```

## Release state

Local implementation only. No new GitHub push, signed EAS build or TestFlight submission was performed in this implementation pass. Build 4 remains the previously distributed version. No migration is required.
