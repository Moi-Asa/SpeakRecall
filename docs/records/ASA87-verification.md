# ASA-87: My Phrases swipe deletion and Undo

Local implementation, 2026-11-21. No push, deployment, schema change, or TestFlight upload.

## Behavior

- Native and Web rows follow horizontal gestures. A 10 px intent threshold and a 1.4:1 horizontal/vertical ratio leave vertical scrolling to the list. Only one row is revealed at a time. Distance and release velocity choose the open/closed position; swiping never deletes by itself.
- The exposed Delete button or the existing menu confirmation stages deletion. Source cards stay unchanged during a 10-second Undo window. Multiple pending deletions can be undone together. Only expired entries call the existing deletion API, once each.
- Keyboard focus on Undo pauses its remaining time; Web hover also pauses it. Leaving the screen, backgrounding the app, or changing account cancels provisional deletions. Already submitted requests cannot be undone.
- Failure reveals the unchanged card in its original order and announces an error. Success uses existing card/history deletion behavior.
- Web supports row Delete/Backspace, Escape, and the existing portalled, focus-trapped menu. Native retains the modal menu and adds a screen-reader Delete action. Hidden swipe buttons are removed from the accessibility tree. Existing Japanese/English UI support is retained.
- Native uses one clamped spring to settle and a short layout animation for neighboring rows. Web uses a short settling/collapse transition. Reduced-motion settings suppress both.

## Verification

- Mobile TypeScript check passes; existing 28 mobile tests plus 10 new deletion/gesture tests pass. The added tests cover thresholds, velocity, Undo, expiry, focus timing, cancellation, multiple cards, failure, in-flight deduplication, and subscriptions.
- Frontend production build and lint pass.
- iOS JavaScript export passes. This is not an IPA or a TestFlight update.
- Browser checks used synthetic memory-only fixtures, never a real user's data: left drag, explicit Delete, Undo back to the original position, actual 10-second expiry, and simulated API failure with restoration.
- Desktop keyboard Delete and the menu at row 30 are operable and visible outside the list boundary. Web was also checked at 390 × 844.
- React Native Web at 390 × 844: swipe exposes Delete without opening the detail sheet, Undo restores the row, changing tabs cancels provisional deletion. This does not replace physical iPhone gesture or VoiceOver testing.

## Remaining device review

The next TestFlight build needs physical iPhone checks for finger tracking, vertical scrolling conflicts, spring/collapse smoothness, VoiceOver custom actions and Undo, and Reduce Motion. Current installed build 3 does not contain this change. Implementation is ready for review; device acceptance remains pending.

## Artifacts

- `exports/asa87/native-swipe.jpg`
- `exports/asa87/native-undo.jpg`
- `exports/asa87/web-swipe.jpg`
- `exports/asa87/web-bottom-menu.jpg`
- `exports/asa87/ios-final/`

Backups of pre-existing production files: `backups/asa87-20261121/`. New dependencies: none.
