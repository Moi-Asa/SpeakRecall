import test from "node:test";
import assert from "node:assert/strict";
import { extendReviewDeck } from "../src/lib/reviewDeck.ts";
import { appendHistory, emptyHistory } from "../src/lib/historyPage.ts";
import { demoCards } from "../src/lib/demo.ts";
import { createNativeApi, NativeApiError } from "../src/lib/apiClient.ts";
import { cardBody } from "../../shared/domain/cardWire.ts";
import { readPhrases } from "../../shared/domain/phraseStorage.ts";
import { createLesson } from "../../shared/domain/practiceModel.ts";

test("cards arriving after an empty startup appear in Review without changing the active queue", () => {
  const cards = demoCards(),
    finished = new Set(),
    empty = [];
  const loaded = extendReviewDeck(empty, cards, finished);
  assert.equal(loaded.length, 2);
  const active = [loaded[1], loaded[0]],
    changed = cards.map((c) => ({
      ...c,
      nextReviewAt: "2000-01-01T00:00:00Z",
    }));
  assert.equal(extendReviewDeck(active, changed, finished), active);
  finished.add(cards[0].id);
  assert.deepEqual(extendReviewDeck([], cards, finished), [cards[1].id]);
  const tombstone = ["deleted", cards[0].id];
  assert.deepEqual(extendReviewDeck(tombstone, cards, finished), [
    "deleted",
    cards[0].id,
    cards[1].id,
  ]);
});
test("history overlap is deduplicated while the server offset advances by the raw page size", () => {
  const rows = Array.from({ length: 50 }, (_, i) => ({
      event_id: `event-${i}`,
    })),
    first = appendHistory(emptyHistory(), rows);
  const next = appendHistory(first, [
    rows.at(-1),
    ...Array.from({ length: 49 }, (_, i) => ({ event_id: `next-${i}` })),
  ]);
  assert.equal(next.items.length, 99);
  assert.equal(next.offset, 100);
  assert.equal(next.hasMore, true);
  const last = appendHistory(next, []);
  assert.deepEqual(last.items, next.items);
  assert.equal(last.hasMore, false);
});
test("account change while decoding a response never exposes the prior account data", async () => {
  let owner = "first";
  const api = createNativeApi(
    "https://api.example",
    async () => ({ owner, accessToken: "token" }),
    async () => ({
      ok: true,
      status: 200,
      json: async () => {
        owner = "second";
        return { cards: ["private"] };
      },
    }),
  );
  await assert.rejects(api.bootstrap(), /アカウントが切り替わりました/);
});
test("native API normalizes the same saved materials and pending card contract as Web", async () => {
  const cards = demoCards(),
    wire = (card) => ({
      ...cardBody(card),
      id: card.id,
      created_at: card.createdAt,
      material_status: card.materials ? "ready" : undefined,
      next_review_at: card.nextReviewAt,
    });
  const api = createNativeApi(
    "https://api.example",
    async () => ({ owner: "owner", accessToken: "token" }),
    async () =>
      new Response(
        JSON.stringify({
          access: { authenticated: true, allowed: true, private_enabled: true },
          usage: { used: 0, limit: 30 },
          cards: cards.map(wire),
        }),
        { status: 200 },
      ),
  );
  const library = await api.library();
  assert.equal(library.cards.length, 2);
  assert.equal(createLesson(library.cards[0]).variations.length, 5);
  assert.equal(createLesson(library.cards[0]).conversations.length, 2);
  assert.equal(
    readPhrases({
      getItem: () => JSON.stringify({ version: 1, phrases: library.cards }),
      setItem: () => {},
    }).length,
    2,
  );
  const queue = createNativeApi(
    "https://api.example",
    async () => ({ owner: "owner", accessToken: "token" }),
    async () =>
      new Response(
        JSON.stringify({
          ...wire(cards[0]),
          materials: null,
          material_status: "pending",
        }),
        { status: 200 },
      ),
  );
  const pending = await queue.queue({
    japanese: cards[0].japanese,
    english: cards[0].english,
    context: "",
    generationId: cards[0].id,
  });
  assert.equal(pending.materialStatus, "pending");
  assert.equal(createLesson(pending).manual, true);
});
test("failed queued saves can retry the same id without exposing server details or losing inputs", async () => {
  const calls = [],
    input = {
      japanese: "結局行かなかった",
      english: "I ended up not going.",
      context: "",
      generationId: demoCards()[0].id,
    };
  const api = createNativeApi(
    "https://api.example",
    async () => ({ owner: "owner", accessToken: "token" }),
    async (_url, request) => {
      calls.push(JSON.parse(request.body));
      return calls.length === 1
        ? new Response(
            JSON.stringify({
              detail: {
                code: "database_error",
                message: "private database information",
              },
            }),
            { status: 503 },
          )
        : new Response(
            JSON.stringify({
              id: input.generationId,
              japanese: input.japanese,
              english: input.english,
              context: "",
              source: "ai",
              materials: null,
              material_status: "pending",
            }),
            { status: 200 },
          );
    },
  );
  await assert.rejects(
    api.queue(input),
    (error) =>
      error instanceof NativeApiError && !error.message.includes("private"),
  );
  const result = await api.queue(input);
  assert.equal(result.materialStatus, "pending");
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(result.english, input.english);
});

test("the ChatGPT saving setting sends only the choice and never guesses it", async () => {
  const calls = [];
  let answer = { enabled: true, mode: "conversation_end", max_phrases: 3 };
  const api = createNativeApi("https://example.com", async () => ({ owner: "a", accessToken: "t" }), async (url, init) => {
    calls.push([url, init.method, init.body]);
    return { ok: true, status: 200, json: async () => answer };
  });
  assert.equal(await api.setCapturePreference(true), true);
  assert.deepEqual(calls, [["https://example.com/api/v1/mcp/capture-preferences", "PUT", '{"enabled":true}']]);
  answer = { enabled: "true", mode: "conversation_end", max_phrases: 3 };
  await assert.rejects(api.capturePreference());
});

test("account deletion sends Apple's code only when there is one", async () => {
  const bodies = [];
  const api = createNativeApi("https://example.com", async () => ({ owner: "a", accessToken: "t" }), async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return { ok: true, status: 200, json: async () => ({ status: "deleted", apple: "revoked" }) };
  });
  await api.deleteAccount();
  assert.equal((await api.deleteAccount("code")).apple, "revoked");
  assert.deepEqual(bodies, [{ confirm: true }, { confirm: true, apple_code: "code" }]);
});
