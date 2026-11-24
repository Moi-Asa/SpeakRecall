# ASA-50 verification

Implemented 2026-11-05.

- Existing API and Supabase materials JSON already store prompt/reference pairs. Retained this schema and its canonical/legacy field compatibility; no SQL migration.
- Generation instructions now explicitly require each English reference to fulfill its own Japanese prompt, including subject, action, object, tense and polarity. Updated prompt version so old generation cache entries do not mask this change.
- Practice uses the current exercise reference. Pair filtering never substitutes the original English for missing application answers. Valid legacy sentence/variation pairs remain available.
- Incomplete/inconsistent materials fall back to a single ORIGINAL Japanese/English review with an explicit regeneration notice. They no longer block all review or crash on a missing conversation/answer. No generated question is paired with that original fallback answer.
- Reaction generation keeps the central expression unchanged and asks for natural situations for that expression.
- Added Pattern (end up), Vocabulary (reluctant), Reaction (No way!) tests covering API generation response, cloud transport round trip (mock), local persistence, Hard rotation, Again retry and attempt snapshots. No paid API calls or real Supabase writes in tests.

Validation: backend 104 tests; frontend source 77 tests; database 12 tests (193 total). Frontend build/lint and release secret scan passed. Existing Good streak, attempt limit and review scheduling tests passed.

Browser: development-only fixture, actual AI/network saving disabled. Original -> Hard -> application -> Show answer displayed Japanese `結局それを買った` with `I ended up buying it.`; screenshot `frontend/asa50-paired-answer.png` (ignored by Git).

Limits: prompt/reference semantic equivalence is instructed to the model; structural/target/dedup validation cannot prove every natural-language translation is correct. No extra AI judge was added. Existing semantically wrong but structurally valid saved materials need explicit regeneration. Hosted deployment and live user generation are not verified by this local check.
