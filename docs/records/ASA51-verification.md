# ASA-51 verification

Implemented 2026-11-05.

## Generation and persistence

The explicit materials request after English/learning-choice confirmation uses one Terra Responses request with strict Structured Outputs: five variations and two conversations. All seven contain their own prompt/reference pair. `conversations` is the new array; `conversation_practice` equals its first entry for compatibility. Existing three-variation/single-conversation records remain readable. New five-variation records require two conversations. Missing/duplicate questions and target-expression drift are rejected, never filled by copying the original.

Supabase's existing materials JSON stores both arrays through the existing owner-authenticated card API. No SQL or environment changes are required. Manual registration and review/question switching make zero AI requests. Free quota remains 30 cards/month; the existing single generation job consumes one card slot, regardless of question count. No scheduler changes.

## Practice

Hard selects a saved application question; Good selects a saved conversation question. Random selection excludes the current question when another same-category candidate exists. Again retains the current pair and adds its existing hint. Manual change resets answer visibility and rating, retains category, and does not add an attempt. Selection is locked after choosing a rating until committing it.

Two consecutive Goods or the fifth answer's rating completes the phrase immediately; this implements the ASA-52 termination dependency explicitly specified by ASA-51. Missing requested categories finish safely instead of jumping to another category. Existing cards use their existing pool; explicit regeneration is needed to upgrade to five plus two. No automatic generation on review.

## Validation

- Backend: 111 tests passed, including strict five/two schema, single provider request, all three learning types, missing/duplicate rejection, old save format, ownership, quota and token accounting.
- Frontend: 91 tests; database: 12 tests. 214 total. Covers same-category random selection, pair preservation through local/cloud mocked reload, switch without consuming attempts/API calls, Again, Good streak, five-attempt limit, history and scheduling.
- Build, lint and release secret scan passed.
- Browser mock fixture: Hard -> application; change -> different application with matching Show answer; Good -> conversation; change -> other conversation while remaining on the third attempt. Mobile width 390 also checked. No real Supabase writes. Screenshots are ignored by Git.

## Token/cost observation

Explicit opt-in smoke (`scripts/archive/asa51_live_smoke.py --run-paid-check`) made exactly two provider calls using one synthetic phrase; no user cards or Supabase writes. Luna classification: input 340 / output 85 tokens, 3515ms. Terra materials: input 1636 / output 653 tokens, 9094ms; validated five applications/two conversations and exact confirmed English. Both effort none; existing 3600 output cap and no SDK retries retained. Safe metrics log: backend/logs/asa51_live_smoke.json (ignored).

Previous ASA-49 historical Terra example recorded input 1473 / output 341 tokens; current output is about 1.91x that sample. This is one observational sample, not a controlled or average billing estimate. Existing ai_usage/ai_requests accounting records actual input/output tokens per generation in production; no extra requests per exercise. No additional paid comparisons were run.

Both Render services must finish deploying the same commit. Hosted database persistence and production generation are not asserted from local/mock checks. Natural-language correctness is instructed and structural/target constraints are validated; no extra AI judge is called.
