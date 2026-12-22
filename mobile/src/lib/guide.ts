import type { GuideId } from "../../../shared/tour.ts";

/** What the first-run guide shares with the controls it points at. Each control draws its own outline, so nothing is measured. */
let active: GuideId | null = null;
let shown: ReadonlySet<GuideId> = new Set();
const listeners = new Set<() => void>(), openers = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
export const subscribeGuide = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const guideActive = () => active;
export const guideShown = () => shown;
export function setGuideActive(id: GuideId | null) { if (active !== id) { active = id; tell(); } }
/** A control calls this while it is on screen. */
export function showGuideTarget(id: GuideId) {
  shown = new Set(shown).add(id);
  tell();
  return () => { const rest = new Set(shown); rest.delete(id); shown = rest; tell(); };
}
/** Starts the guide again. */
export const openTour = () => openers.forEach((open) => open());
export const onOpenTour = (open: () => void) => { openers.add(open); return () => { openers.delete(open); }; };
