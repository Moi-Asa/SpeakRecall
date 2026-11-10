import type { SavedAttempt } from "../../../shared/domain/phraseStorage.ts";
export type HistoryPage = {
  items: SavedAttempt[];
  offset: number;
  hasMore: boolean;
};
export const emptyHistory = (): HistoryPage => ({
  items: [],
  offset: 0,
  hasMore: false,
});
export function appendHistory(
  previous: HistoryPage,
  rows: SavedAttempt[],
): HistoryPage {
  const items = new Map(previous.items.map((item) => [item.event_id, item]));
  for (const item of rows)
    if (!items.has(item.event_id)) items.set(item.event_id, item);
  return {
    items: [...items.values()],
    offset: previous.offset + rows.length,
    hasMore: rows.length === 50,
  };
}
