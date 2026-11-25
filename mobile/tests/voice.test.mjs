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
test("only the recognised English is sent, with the user's credentials and after consent", async () => {
  const calls = [];
  let agreed = 0;
  const api = createNativeApi(
    "https://api.example",
    async () => ({ owner: "owner", accessToken: "user-token" }),
    async (url, options) => {
      calls.push({ url, options });
      return new Response("{}", { status: 200 });
    },
    async () => {
      agreed++;
    },
  );
  assert.equal("transcribe" in api, false);
  assert.equal("demoTranscribe" in api, false);
  await api.evaluateVoice("card", "card-a1", "evaluate", "I stayed home in the end.");
  assert.equal(agreed, 1);
  assert.equal(calls[0].options.headers.Authorization, "Bearer user-token");
  assert.equal(calls[0].options.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    request_id: "evaluate",
    exercise_id: "card-a1",
    transcript: "I stayed home in the end.",
  });
  const declined = createNativeApi(
    "https://api.example",
    async () => ({ owner: "owner", accessToken: "user-token" }),
    async () => {
      throw Error("must not be sent");
    },
    async () => {
      throw Error("declined");
    },
  );
  for (const send of [
    () => declined.evaluateVoice("c", "e", "r", "t"),
    () => declined.retry("c"),
    () => declined.queue({ japanese: "a", english: "b", context: "", generationId: "g" }),
    () => declined.suggest("a", "", "g"),
    () => declined.japanese("a", "", "g"),
  ])
    await assert.rejects(send(), /declined/);
});
