import test from "node:test";
import assert from "node:assert/strict";
import { applyVoiceRating } from "../../shared/voice.ts";
import { createInitialState } from "../../shared/domain/practiceModel.ts";
import { demoCards } from "../src/lib/demo.ts";
import { createNativeApi } from "../src/lib/apiClient.ts";
test("confirmed voice recommendation uses existing binary history and a manual card ends in one question", () => {
  const initial = createInitialState("flashcard", demoCards()[1], true),
    next = applyVoiceRating(initial, "recalled", "2026-11-10T00:00:00Z");
  assert.equal(initial.attempts.length, 0);
  assert.equal(next.attempts.length, 1);
  assert.equal(next.phase, "complete");
  assert.equal(next.attempts[0].rating, "recalled");
  assert.equal(applyVoiceRating(next, "not_yet", "2026-11-10T00:00:01Z"), next);
});
test("audio uploads send only WAV bytes and authenticated user credentials, separate from text evaluation", async () => {
  const calls = [],
    api = createNativeApi(
      "https://api.example",
      async () => ({ owner: "owner", accessToken: "user-token" }),
      async (url, options) => {
        calls.push({ url, options });
        return new Response(
          JSON.stringify({ transcript: "I stayed home in the end." }),
          { status: 200 },
        );
      },
    );
  const bytes = new ArrayBuffer(10);
  await api.transcribe("card", "card-a1", "request", bytes);
  assert.equal(calls[0].options.body, bytes);
  assert.equal(calls[0].options.headers["Content-Type"], "audio/wav");
  assert.equal(calls[0].options.headers.Authorization, "Bearer user-token");
  await api.evaluateVoice(
    "card",
    "card-a1",
    "evaluate",
    "I stayed home in the end.",
  );
  const payload = JSON.parse(calls[1].options.body);
  assert.equal(payload.transcript, "I stayed home in the end.");
  assert.equal(payload.exercise_id, "card-a1");
  assert.equal("reference" in payload, false);
});
