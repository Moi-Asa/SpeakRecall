# Web α: voice review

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
