# ASA-94 — Shared Liquid Glass components

Local implementation and verification: 2026-11-21–22 JST. No push, deployment, OTA update, or TestFlight upload.

## Components and integration

- `GlassButton`: native/Web immediate event handlers, small press scale, reflection at the press position, stable focus outline, disabled/loading states and associated error text. Loading retains the action's label. Existing Review uses this component.
- `GlassSurface`: centralized native material policy, shared by buttons, ControlIcon, dock and sheets. Unsupported runtimes, unknown accessibility preferences and Reduce Transparency use a solid surface. Nested surfaces reserve at most one active glass layer. Web uses an opaque, low-cost fallback with no backdrop filters.
- `LiquidDock`: clamped selection geometry, immediate navigation, interruptible spring movement and a small stretch. The Web version supports arrows/Home/End plus Tab/Enter, and `aria-current`. The React Native fallback exposes selected tabs, keeps the safe area and hides during keyboard display. Existing Web BottomNav and non-iOS navigation now use it.
- `NativeLiquidDock`: extracts and retains the existing iOS NativeTabs implementation, including its SF Symbols, native navigation/accessibility, initial route and system-managed Liquid Glass animation. A custom JS bar does not replace the Apple tab bar.
- `GlassSheet`: common editing/detail panel. Native `ui.Sheet`, Web Disclosure and RowActions use it. Explicit close, Escape/accessibility escape, header swipe, internal content scrolling, background interception, focus trapping and focus restoration are supported. Native entrance effects run independently of modal activation; Web uses the browser top layer. Nested Web dialogs share a reference-counted scroll lock and Escape closes only the top dialog.
- Header drags prevent browser text selection; form fields remain outside the gesture surface. Native keyboard trapping skips the decorative backdrop. Header/title changes repair focus when the previously focused content disappears.
- `MotionText`: supports keyed updates and optional live status announcements as well as the existing problem/answer entrances. AmbientResponse remains non-interactive. Interrupted animations stop on cleanup; no navigation callback waits for animation completion.
- Shared glass fill/border/highlight/blur-budget/shadow, motion duration/spring, layer and safe-area tokens live in `shared/designTokens.ts`. Regenerate Web variables with `node scripts/generate_design_css.mjs`.

## State gallery

- Web: `http://127.0.0.1:5175/tests/glass-gallery.html` (development fixture, omitted from Vite production inputs).
- Mobile: `http://127.0.0.1:8083/component-gallery` / Expo route `/component-gallery`. The route renders only under `__DEV__`; production redirects to `/`.
- Shows normal, primary, press, focus, disabled, loading and error controls; a cancellable simulated save; live saved-state transitions; selectable dock; editable sheet and nested sheet.
- Local Reduce Motion/Solid Surface previews change only this gallery's rendering. They do not change device settings or enable unsupported native glass.
- Web gallery forbids fetch. Gallery operations use dummy state and timers and do not generate materials, record audio or charge an AI request.

## Validation

- Mobile TypeScript passes. Mobile tests: 42 passed (38 existing plus 4 interaction-policy tests).
- Relevant Web domain tests: 61 passed, including scheduling, maximum attempts, checkpoint/history idempotency, language, target highlighting and AI feedback.
- Production Web build and lint pass; iOS JavaScript export succeeds in `exports/asa94/ios/`.
- New tests cover directional swipe intent, distance/velocity thresholds, clamped dock geometry, single glass-layer policy and nested/idempotent scroll-lock cleanup.
- Browser UI: normal action increments once, disabled/loading controls are disabled, simulated save can be cancelled, dock keyboard navigation updates immediately, and reduced preview has zero-duration dock transition/no stretch animation.
- Web sheet: Tab/Shift+Tab wrap; Escape restores the opener; nested Escape leaves the parent open and body locked; closing the last sheet restores its previous scroll state. Header drag closes the sheet. Native modal's Web preview also cycles only visible controls, restores its opener, exposes selected tabs and dismisses by header drag/backdrop/Escape.
- Existing Phrases editing opens with the original values; it was closed without saving. Existing row-30 keyboard deletion confirmation followed by Undo restores all 30 synthetic rows. No real-user card was deleted or edited.
- Five rapid native-preview tab switches completed with the last tab selected and no runtime error. Web sheets fit 320×568 and 768×1024; native preview and editing checked at 390×844. Long content retains internal scrolling.

## Pending device acceptance

Physical iPhone checks remain: actual UIKit/GlassView material, VoiceOver, hardware keyboard, software keyboard insets, Reduce Transparency/Reduce Motion and interrupted gestures on-device. React Native Web is not a substitute for those checks. Existing TestFlight build 3 does not include these local changes.

Major pre-existing files were backed up under `backups/asa94-20261121/`. No new dependency package, schema migration, learning rule, API permission or quota change.

Screenshots: `exports/asa94/native-gallery.jpg`, `native-dock-phone.jpg`, `native-edit-sheet.jpg`, `web-sheet-small.jpg`, `web-sheet-tablet.jpg`.
