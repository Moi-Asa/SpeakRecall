# ASA-53 verification

Implemented 2026-11-05 using the issue's permitted first-stage scope: minimal operations and visible waiting. Persistent asynchronous/background generation is deferred; no pending/ready/failed database lifecycle is claimed.

- Japanese -> Generate English -> confirm/edit English -> prominent Save. Default flow no longer requires the separate learning-choice screen. It uses the AI classification proposal; optional learning-choice editing remains available before generation. English is never silently replaced.
- Optional context/direct English and alternative expressions use disclosures. Japanese receives focus. Compact mobile text fields and existing black theme retained.
- Supplying English still skips the expression-suggestion API. Manual flow remains available and invokes no AI.
- Save displays classification/material preparation/storage phases with elapsed seconds. Forms prevent concurrent submissions through the existing synchronous pending ref and disabled controls. Failed generation retains input; successful classification/material requests remain cached for matching inputs. No automatic paid retries.
- Card save uses a stable per-payload identity. App forwards it to the existing owner-scoped legacy_id endpoint, backed by unique(user_id,legacy_id); local saves reuse the same identity too. A lost successful-save response can be retried without creating a second card. Changed content/learning choice receives a separate identity.
- Existing AI job ID, monthly Free 30 slots, server token accounting, Supabase authentication/RLS are unchanged. No SQL or environment changes.

Validation: frontend source 101 tests + database 12 tests = 113 passed; build/lint/release secret scan passed. No backend changes or real paid AI calls this task.

Browser mock checks: Japanese-only path; slow generation phase shown; injected failure AFTER storing one card; Save retry reuses classification/material caches (suggestions 1/classifications 1/materials 1/save attempts 2/cards 1); direct English path (suggestions 0/classifications 1/materials 1/cards 1); alternatives and optional learning editor; mobile viewport 390. Mock counters are confined to the development fixture, not product UI. Screenshot frontend/asa53-quick-save.png ignored by Git.

Outstanding acceptance item: real measurements by five alpha testers. ASA53-alpha-measurement.md supplies the protocol and unfilled results table. Automation/mocks do not count as five humans or prove ten-second completion. Previous live Terra generation alone took about nine seconds for one sample; this synchronous first-stage flow cannot promise a ten-second total. Caches and save identities live for the current registration mount; reloading/navigating away does not persist an unfinished form/job. Hosted deployment and real cloud lost-response recovery were not exercised by the local mock.
