import { dueCards } from "../../../shared/domain/reviewQueue.ts";
import type { StoredPhrase } from "../../../shared/domain/phraseStorage.ts";

// Keep the active sequence stable while cached cards are replaced by server data.
export function extendReviewDeck(
  ids: string[],
  cards: StoredPhrase[],
  finished: ReadonlySet<string>,
): string[] {
  const known = new Set(ids);
  const added = dueCards(cards)
    .filter((card) => !known.has(card.id) && !finished.has(card.id))
    .map((card) => card.id);
  return added.length ? [...ids, ...added] : ids;
}
