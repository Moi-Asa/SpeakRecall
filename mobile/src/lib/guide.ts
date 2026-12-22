import type { ComponentRef } from "react";
import type { View } from "react-native";
import { guideTargets, type GuideRect, type GuideTab, type GuideTarget } from "../../../shared/tour.ts";

type Place = ComponentRef<typeof View>;
const views = new Map<GuideTarget, Place>();
const place = (id: GuideTarget) => (view: Place | null) => { if (view) views.set(id, view); else views.delete(id); };
/** Put on the View around a control so the first-run guide can point at it. The View needs `collapsable={false}`. */
export const guideRef = { add: place("add"), sample: place("sample"), answer: place("answer"), rating: place("rating") };

export const measure = (view: Place) => new Promise<GuideRect>((resolve) => view.measureInWindow((left, top, width, height) => resolve({ left, top, width, height })));
/** The control on this tab that comes next, with its place in the window. */
export async function findGuideTarget(tab: GuideTab): Promise<{ id: GuideTarget; rect: GuideRect } | null> {
  const id = guideTargets[tab].find((item) => views.has(item));
  if (!id) return null;
  const rect = await measure(views.get(id)!);
  return rect.width && rect.height ? { id, rect } : null;
}

const listeners = new Set<() => void>();
/** Starts the guide again. */
export const openTour = () => listeners.forEach((open) => open());
export const onOpenTour = (open: () => void) => { listeners.add(open); return () => { listeners.delete(open); }; };
