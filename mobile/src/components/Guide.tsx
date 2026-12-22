import { useEffect, useRef, useState } from "react";
import type { ComponentRef, ReactNode, RefObject } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TOUR_KEY, guideLine, guideNext, guideTabs, guideTargets } from "../../../shared/tour.ts";
import type { GuideRect, GuideTab, GuideTarget } from "../../../shared/tour.ts";
import { findGuideTarget, measure, onOpenTour } from "../lib/guide";
import { setHintsCovered } from "../lib/contextHints";
import { useLibrary } from "../lib/library";
import { uiText as t, useUiLanguage } from "../lib/uiLanguage";
import { useAppearance } from "./Appearance";
import { LinkButton, colors } from "./ui";

type Layer = ComponentRef<typeof View>;
const go = (tab: GuideTab) => router.navigate(`/(tabs)/${tab}`);

/** Wraps the tabs. Opens by itself once, after sign-in or in the demo; the tab that is open decides what it says.
 * The card takes its own space above the screen, so it never hides the question or a button. */
export function Guide({ children }: { children: ReactNode }) {
  useUiLanguage();
  const { allowed, demo } = useLibrary(), usable = allowed || demo;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!usable) return;
    let alive = true;
    const start = () => { if (!alive) return; setHintsCovered(true); setOpen(true); go(guideTabs[0]); };
    void AsyncStorage.getItem(TOUR_KEY)
      .then((value) => { if (!alive) return; if (value === "seen") setHintsCovered(false); else start(); })
      .catch(() => { setHintsCovered(false); /* Without the note it would return on every launch, so it is left out. */ });
    const stop = onOpenTour(start);
    return () => { alive = false; stop(); };
  }, [usable]);
  const path = usePathname(), tab = guideTabs.find((item) => path.endsWith(`/${item}`));
  const layer = useRef<Layer>(null), shown = open && tab ? tab : null;
  return <View ref={layer} collapsable={false} style={styles.fill}>
    {shown && <GuideCard tab={shown} onClose={(finished) => {
    setOpen(false);
    setHintsCovered(false);
    void AsyncStorage.setItem(TOUR_KEY, "seen").catch(() => {});
    if (finished) go("review");
  }} />}
    <View style={styles.fill}>{children}</View>
    {shown && <GuideRing tab={shown} layer={layer} />}
  </View>;
}

const targetListeners = new Set<(id: GuideTarget | null) => void>();
function GuideCard({ tab, onClose }: { tab: GuideTab; onClose: (finished: boolean) => void }) {
  const [id, setId] = useState<GuideTarget | null>(null);
  useEffect(() => { targetListeners.add(setId); return () => { targetListeners.delete(setId); }; }, []);
  const line = t(guideLine(tab, id && guideTargets[tab].includes(id) ? id : null)), next = guideNext(tab);
  useEffect(() => { AccessibilityInfo.announceForAccessibility(line); }, [line]);
  return (
    <View style={styles.card}>
      <Text accessibilityLabel={`${line} ${guideTabs.indexOf(tab) + 1} / ${guideTabs.length}`} maxFontSizeMultiplier={1.3} style={styles.text}>{line}</Text>
      {next && <LinkButton label={t("スキップ")} onPress={() => onClose(false)} />}
      <Pressable accessibilityRole="button" onPress={() => { if (next) go(next); else onClose(true); }} style={({ pressed }) => [styles.next, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={1.3} style={styles.nextText}>{t(next ? "次へ" : "はじめる")}</Text>
      </Pressable>
    </View>
  );
}

function GuideRing({ tab, layer }: { tab: GuideTab; layer: RefObject<Layer | null> }) {
  const { reduceMotion } = useAppearance(), pulse = useRef(new Animated.Value(1)).current;
  const [found, setFound] = useState<{ tab: GuideTab; rect: GuideRect } | null>(null);
  // Controls appear, move and leave while the learner uses the screen, so their place is read again while the guide is open.
  useEffect(() => {
    let alive = true, last = "";
    const look = async () => {
      if (!layer.current) return;
      const [own, target] = await Promise.all([measure(layer.current), findGuideTarget(tab)]);
      const next = JSON.stringify([own, target]);
      if (!alive || next === last) return;
      last = next;
      setFound(target && { tab, rect: { ...target.rect, top: target.rect.top - own.top, left: target.rect.left - own.left } });
      targetListeners.forEach((tell) => tell(target?.id ?? null));
    };
    void look();
    const timer = setInterval(() => void look(), 250);
    return () => { alive = false; clearInterval(timer); };
  }, [tab, layer]);
  useEffect(() => {
    if (reduceMotion) { pulse.setValue(1); return; }
    const run = Animated.loop(Animated.sequence([.35, 1].map((toValue) => Animated.timing(pulse, { toValue, duration: 800, useNativeDriver: Platform.OS !== "web" }))));
    run.start();
    return () => run.stop();
  }, [pulse, reduceMotion]);
  const rect = found?.tab === tab ? found.rect : null;
  return rect && <Animated.View pointerEvents="none" style={[styles.ring, { opacity: pulse, top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }]} />;
}
const styles = StyleSheet.create({
  ring: { position: "absolute", borderWidth: 3, borderColor: colors.text, borderRadius: 30 },
  fill: { flex: 1 },
  card: { marginHorizontal: 20, borderRadius: 22, borderWidth: 1, borderColor: colors.controlBorder, backgroundColor: colors.pressed, paddingLeft: 16, paddingRight: 8, paddingVertical: 8, gap: 10, flexDirection: "row", alignItems: "center" },
  text: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: "600", color: colors.text },
  next: { minHeight: 44, minWidth: 72, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: colors.text },
  nextText: { fontSize: 15, fontWeight: "700", color: colors.background },
  pressed: { opacity: .7 },
});
