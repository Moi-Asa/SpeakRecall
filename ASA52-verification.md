# ASA-52 verification

Verified 2026-11-05. The production implementation was already included in ASA-51 commit ced5fe5 because ASA-51 explicitly depended on the five-attempt termination rule. No further production behavior change was necessary.

- MAX_ATTEMPTS is 5. The fifth rating ends immediately, including Again/Hard; there is no sixth or seventh question.
- Two consecutive Goods end immediately. Again/Hard break the streak. Required sequences Good/Good (2), Again/Hard/Again/Hard/Good (5), Good/Hard/Good/Good (4) pass.
- Changing a question adds no attempt. Existing question-switch tests cover this.
- Added eight integration tests joining reducer completion, saved attempt snapshots, idempotent save retries, review scheduling and the due-card queue. Each of four rating sequences runs both scheduled and individual practice. Final rating is passed to the scheduler exactly once; individual practice preserves the original due date.
- Extended the isolated review fixture with ?fiveAttempts=1: one legacy AI card plus one manual card, in-memory storage only, all network requests rejected, visible saved-attempt/review counters.
- Browser verification: five Again ratings -> five saved attempts, one schedule update, automatic display of card 2/2. No sixth question. The second manual card starts at 1/1. Screenshot frontend/asa52-next-card.png is ignored by Git.

Validation this task: frontend 99 source tests + 12 database tests = 111 passed; build/lint and release secret scan passed. Existing manual-card, legacy-card, Good streak and question-switch checks are included. Backend code was unchanged; no paid AI calls, real Supabase writes, SQL migrations or environment changes.

Hosted deployment and live user-history persistence are not asserted by the in-memory browser check.
