# Web α: voice review

> **2026-11-25: 音声はiOSの端末内認識だけになった。** Webの音声回答・匿名デモと、録音の送信は廃止（[VOICE-IOS-20261125.md](../records/VOICE-IOS-20261125.md)）。以下は廃止前の説明を含む。

## Current feedback flow (2026-11-11)

Finishing speech now transcribes and evaluates automatically, then reveals the model answer and assessment inline in Review (Web and native). No confirmation sheet is opened. History still requires the learner's binary self-rating.

Confident Bad assessments include two brief Japanese fields in the same Luna request: `r` (concrete meaning mismatch, maximum 32 characters) and `a` (one actionable fix, maximum 48 characters). The API expands them to `mistake` and `improvement`; both clients display Issue / Fix above the model answer. Good, Perfect and uncertain responses discard these fields and keep existing feedback. The combined `feedback` field remains under 100 characters for older clients, and new clients fall back to it for older responses.

Good assessments now also include `n` / `nuance`: a single Japanese sentence of at most 60 characters describing what the learner's actual answer conveys. The prompt distinguishes the learner's wording from the reference, avoids invented emotions, and treats malformed wording cautiously. The server publishes this only for a final Good grade, after target reconciliation. Both clients show Nuance; older clients receive the same text in `feedback`. Missing nuance falls back to existing feedback. Perfect, Bad and uncertain results discard generated nuance.

The output cap is 256 tokens (previously 64) to fit the short explanation; this is a ceiling, not fixed consumption. Non-Bad responses produce empty issue/fix strings; non-Good responses produce an empty nuance string. There is no second assessment request or retry, and the evaluation model remains gpt-6-luna. The existing operation budget reservation and quotas remain unchanged. Generated details are transient, like the existing assessment, and are not written into history or provider-operation metrics.

Validation: backend 346 tests, native 26 tests, Web/DB tests, Web build/lint and native TypeScript. Provider responses are mocked in these checks; actual Luna explanation quality and latency have not been measured with a live key in this change. Earlier interaction descriptions below document previous iterations.

Good nuance follow-up validation: 53 voice/demo backend tests and 9 related Web tests passed, Web build/lint and native typecheck passed. Tests cover bounded/single-line nuance, Good-only display, uncertain suppression, target reconciliation to Perfect, and legacy responses. These are mocked checks, not a live model-quality evaluation.

Review supports opt-in Pro microphone answers, editable transcription and gpt-6-luna assessment. Add Phrase and ordinary self-rating are unchanged. AI recommendations require user confirmation; uncertain results never save automatically.

Browser recordings are limited to 30 seconds, converted to mono 16 kHz PCM WAV, and sent through the authenticated ASA-71 API. Microphone permission is requested only after Record. Closing the dialog or backgrounding cancels capture. Audio is not persisted; server transcript/result cache expires within 15 minutes. History stores the existing binary rating only.

Production API requires VOICE_ENABLED=true, VOICE_MONTHLY_BUDGET_MICROUSD=1000000 and OPENAI_VOICE_EVALUATION_MODEL=gpt-6-luna. Existing per-user Pro entitlement and monthly limits apply. No new migration or browser dependencies.

Validation: Web/DB 306 tests, backend 320 tests, TypeScript/Vite build and ESLint passed. Synthetic browser fixture verified transcription, editable text, separate assessment dimensions, manual override and uncertain-result confirmation. Real iPhone microphone verification remains a user-device check.

Luna uses compact m/g/t enum codes with a 64-token output cap. Server expands codes into Perfect (all correct), Good (meaning correct, grammar/target needs work), Bad (wrong meaning). Uncertain input stays ungraded and requires manual confirmation. Feedback is deterministic, avoiding generated explanations. Five synthetic live cases averaged 258 input + 21 output tokens versus 385 + 51 previously (about 36% fewer tokens). Backend 326 tests passed.


Anonymous demo voice trial: apply supabase/migrations/20261110_demo_voice.sql, then enable VOICE_DEMO_ENABLED=true on the API. This is disabled by default and shares the existing global voice budget. Six operations per UTC day per hashed connection address (ASR and evaluation each count once), burst four per minute. Limits are atomic in PostgreSQL and survive restarts; failed provider requests consume a slot. Connections shared by multiple people share the allowance. Client-controlled forwarded headers are not used by application code. Raw IP, audio and transcript are not stored in the demo accounting table. The demo sends its bounded local question to the assessment API; authenticated learning still uses only server-owned cards. Native Expo demo and local Web Review both use the anonymous routes. Demo learning history stays local.

Validation: backend 336 tests; Web/DB 308 tests; Web build/lint and native TypeScript passed. DB migration was applied twice in PGlite with quota, burst, duplicate, privileges and shared-budget tests.


Recording cap is now 15 seconds in Web, native and server validation (client stops at 14.5s). After detected speech, about two seconds of quiet stops capture when metering is available. Server removes quiet leading/trailing PCM windows with a 150ms safety margin before transcription and rejects all-silent audio without a provider call. Metering thresholds require real-device testing with quiet voices/noise.

Native development/App Store builds include expo-speech-recognition. A guarded optional module keeps Expo Go compatible. Supported iOS devices default to en-US recognition with requiresOnDeviceRecognition=true and recordingOptions.persist=false; only corrected text goes to Luna. Failed local recognition never automatically uploads audio. A separate cloud recording button is explicit opt-in. Expo Go uses cloud transcription. Apple device/language support and recognition quality require physical-device verification; no signed iOS build was produced in this change.


Direct capture interaction: Review prefetches access before recording. Tapping the microphone starts recording immediately (OS permission on first use); tapping the stop icon stops it. No pre-recording voice-answer screen is shown. Only after transcription, a Check your answer panel lets the learner edit text, request Luna assessment, and confirm a binary self-rating. The same flow applies to Web and native. Initial inline text identifies cloud/on-device recognition; privacy details remain in the account panel and post-recording confirmation. A synthetic browser fixture verified the single-tap record/stop/confirmation flow without recording a person or using a live provider.


Transcript preview: the recognized English appears above the microphone in a compact preview. On-device interim recognition updates it during capture, with late events ignored after cancellation; cloud recognition in Expo Go/Web supplies the preview only after stop/upload (no repeated-chunk API requests were added). Transcript/assessment confirmation is opened explicitly instead of automatically covering the preview. Provider authentication failures and provider usage limits now have separate safe client errors; only fixed diagnostic codes are recorded, without provider response bodies, audio or transcript. A synthetic production transcription succeeded after the operator replaced an invalidated API key on Render.

Release verification (2026-11-11): backend 352, Web/DB 321, native 26 tests passed (699 total), Web build/lint and native typecheck passed. Good/Bad display was checked in the isolated voice-feedback-fixture.html; proof remains local in exports/voice-feedback/ui.png. Live provider verification follows deployment.

### Live Luna verification (2026-11-11)

Implementation commit `44ae858` was pushed and Render's API service reported it successfully deployed. The anonymous public evaluation attempt was rejected with `voice_quota`, so the following synthetic cases used the configured development API key and the same VoiceService/provider prompt. No user cards, recordings, or account data were used. The temporary measurement adapter does not persist history or operation metrics; this verifies actual Luna output, not authenticated production quotas or end-to-end recording latency.

| Task / answer | Actual grade and explanation | Seconds | Input/output tokens |
| --- | --- | --- | --- |
| 結局バスに乗った / I took the bus in the end. | Good: 最終的にはバスに乗った、と結果を表しています。 | 4.02 | 646 / 43 |
| 以前は働いていなかった / I used to work. | Bad: 以前は働いていた、という肯定の意味です。 / 否定形の「I didn't use to work.」にしましょう。 | 3.15 | 639 / 60 |
| 窓を開けていただけますか / Can you open the window? | Good: 窓を開けてほしいと、直接的に依頼しています。 | 2.78 | 649 / 45 |

All three called gpt-6-luna once, returned the expected grades, and provided the appropriate short fields. Output was 43–60 tokens; the 256-token setting is only a maximum. This small sample does not establish accuracy across all learner responses. No prompt changes were needed after these checks.
