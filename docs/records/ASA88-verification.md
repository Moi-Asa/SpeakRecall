# ASA-88 — Review canvas and reversible rating selection

Local implementation, 2026-11-21. Not pushed, deployed, or uploaded to TestFlight.

## Scope and compatibility

Review now emphasizes the question directly on the black canvas. Context and conversation partner lines remain available; redundant instructions, target guidance and question switching are behind Practice tips. Revealing an answer shows the existing target highlighting and AI feedback inline, with a brief fade/6 px entrance. Question changes use the same entrance. Controls do not wait for animation completion.

ASA-88 mentions Again/Hard/Good, but ASA-71 and the current session model use the binary `not_yet` / `recalled` ratings. The interface therefore retains **まだ / 言えた**, with short descriptions from the existing shared `ratings` definition. Legacy history remains untouched; no Hard-to-binary mapping was introduced. Perfect/Good/Bad AI colors and assessment behavior remain unchanged.

Selecting a rating is provisional and does not dispatch a practice action, update a checkpoint, save history, or move a card. Change rating returns to the two choices. Save this rating invokes the existing rating flow immediately, once; it does not wait for motion. This is correction **before recording**, not rollback of a committed review or schedule. Navigation or reload before confirmation leaves the existing revealed checkpoint intact. Web keyboard focus moves to the confirmation button and back to the choices when changing a selection.

## Shared components

- Native/Web `GlassButton`, `MotionText`, and `AmbientResponse` provide the subset needed from ASA-94. Native Glass uses the existing supported-runtime/Reduce Transparency policy; other environments use a solid surface. Press feedback is a small scale change and local reflection, with no animation-completion callback driving business logic.
- Shared glass/motion tokens were added to `shared/designTokens.ts`; Web variables were regenerated with `scripts/generate_design_css.mjs`.
- A neutral, low-opacity ambient pulse accompanies the recalled selection. It is decorative, cannot intercept input, and does not imply the history has already been saved.
- Reduced Motion removes entrance/press scaling/ambient motion. Both clients keep semantic labels, focus feedback, and at least 44 px controls.
- This does not finish ASA-94's LiquidDock, GlassSheet, or complete component-state gallery.

## Validation

- Mobile TypeScript check and 38 existing tests pass.
- 61 Web domain tests pass, covering scheduling, attempt limits, two-success completion, manual cards, checkpoint restoration, idempotent history retry, binary/legacy compatibility, language, target highlighting, and AI feedback.
- Frontend production build and lint pass. No new dependencies were installed.
- iOS JavaScript export succeeds in `exports/asa88/ios/`; this is not a signed device build.
- Synthetic browser fixture (`frontend/tests/immersive-review-fixture.html`) forbids network requests. Checked Reveal → select → change selection (0 saves) → confirm (1 save), double-click confirmation (still 1 save), failed save → retry (same retained attempt), two recalled answers → next card, manual card → completion.
- React Native Web's isolated demo: selection correction, confirmed rating, maximum-three-question transition to the next card, restored revealed checkpoint, and one-question manual card. No microphone was recorded and no paid AI call was made for these UI checks.
- 390 × 844 and 320 × 568 layouts checked; Web at 768 × 1024 also has no horizontal overflow and no default vertical overflow. At the smaller size, default answer, confirmation and rating actions remain visible together; target guidance moves into tips. Long content, large accessibility text, tips and errors retain the existing scroll fallback rather than being discarded.

## Pending acceptance

A human first-use review and physical iPhone checks are still needed: VoiceOver, Reduce Motion/Reduce Transparency, genuine Liquid Glass rendering, and recording → inline AI result → corrected/confirmed rating. Existing TestFlight build 3 contains none of these local UI changes. ASA-88 is ready for review, not physical-device acceptance.

Pre-change files: `backups/asa88-20261121/`. Confirmation screenshots: `exports/asa88/`.
