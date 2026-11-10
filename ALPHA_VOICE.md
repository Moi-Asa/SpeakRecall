# Web α: voice review

Review supports opt-in Pro microphone answers, editable transcription and gpt-6-luna assessment. Add Phrase and ordinary self-rating are unchanged. AI recommendations require user confirmation; uncertain results never save automatically.

Browser recordings are limited to 30 seconds, converted to mono 16 kHz PCM WAV, and sent through the authenticated ASA-71 API. Microphone permission is requested only after Record. Closing the dialog or backgrounding cancels capture. Audio is not persisted; server transcript/result cache expires within 15 minutes. History stores the existing binary rating only.

Production API requires VOICE_ENABLED=true, VOICE_MONTHLY_BUDGET_MICROUSD=1000000 and OPENAI_VOICE_EVALUATION_MODEL=gpt-6-luna. Existing per-user Pro entitlement and monthly limits apply. No new migration or browser dependencies.

Validation: Web/DB 306 tests, backend 320 tests, TypeScript/Vite build and ESLint passed. Synthetic browser fixture verified transcription, editable text, separate assessment dimensions, manual override and uncertain-result confirmation. Real iPhone microphone verification remains a user-device check.
