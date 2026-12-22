import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TOUR_KEY, guideFirst, guideFollow, guideSteps, guideWaiting } from "../../../shared/tour.ts";
import type { GuideTab } from "../../../shared/tour.ts";
import { guideShown, onOpenTour, setGuideActive, subscribeGuide } from "../lib/guide";
import { setHintsCovered } from "../lib/contextHints";
import { useLibrary } from "../lib/library";
import { uiText as t, useUiLanguage } from "../lib/uiLanguage";
import { useAppearance } from "./Appearance";
import { LinkButton, colors } from "./ui";

const tabs: GuideTab[] = ["add", "review", "phrases"];
const go = (tab: GuideTab) => router.navigate(`/(tabs)/${tab}`);

/** Wraps the tabs. Opens by itself once, after sign-in or in the demo.
 * The card takes its own space above the screen, so it never hides the question or a button. */
export function Guide({ children }: { children: ReactNode }) {
  useUiLanguage();
  const { allowed, demo } = useLibrary(), usable = allowed || demo;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!usable) return;
    let alive = true;
    const start = () => { if (!alive) return; setHintsCovered(true); setOpen(true); go("add"); };
    void AsyncStorage.getItem(TOUR_KEY)
      .then((value) => { if (!alive) return; if (value === "seen") setHintsCovered(false); else start(); })
      .catch(() => { setHintsCovered(false); /* Without the note it would return on every launch, so it is left out. */ });
    const stop = onOpenTour(start);
    return () => { alive = false; stop(); };
  }, [usable]);
  const path = usePathname(), tab = tabs.find((item) => path.endsWith(`/${item}`));
  return <View style={styles.fill}>
    {open && tab && <GuideCard tab={tab} onClose={(finished) => {
      setOpen(false);
      setHintsCovered(false);
      void AsyncStorage.setItem(TOUR_KEY, "seen").catch(() => {});
      if (finished) go("review");
    }} />}
    <View style={styles.fill}>{children}</View>
  </View>;
}

function GuideCard({ tab, onClose }: { tab: GuideTab; onClose: (finished: boolean) => void }) {
  const { reduceMotion } = useAppearance(), fade = useRef(new Animated.Value(1)).current;
  const shown = useSyncExternalStore(subscribeGuide, guideShown, guideShown), before = useRef(shown);
  const [index, setIndex] = useState(() => guideFirst(tab));
  const step = guideSteps[index], waiting = guideWaiting(index, shown), last = index === guideSteps.length - 1;
  // A tab the learner opens by hand starts that tab's part.
  useEffect(() => setIndex((value) => guideSteps[value].tab === tab ? value : guideFirst(tab)), [tab]);
  useEffect(() => { const old = before.current; before.current = shown; setIndex((value) => guideFollow(value, shown, old)); }, [shown, index]);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setIndex((value) => value + 1), 700);
    return () => clearTimeout(timer);
  }, [waiting]);
  useEffect(() => { setGuideActive(waiting ? null : step.id); return () => setGuideActive(null); }, [step.id, waiting]);
  const line = waiting ? "" : t(step.ios ?? step.text);
  useEffect(() => {
    if (!line) return;
    AccessibilityInfo.announceForAccessibility(line);
    if (reduceMotion) return;
    fade.setValue(0);
    const run = Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== "web" });
    run.start();
    return () => { run.stop(); fade.setValue(1); };
  }, [line, fade, reduceMotion]);
  return (
    <View style={styles.card}>
      {/* Two lines are kept free for every step, so the screen below stays still. */}
      <Animated.View style={[styles.words, { opacity: fade }]}><Text maxFontSizeMultiplier={1.3} style={styles.text}>{line}</Text></Animated.View>
      <View style={styles.actions}>
        <Text accessibilityLabel={`${index + 1} / ${guideSteps.length}`} maxFontSizeMultiplier={1.3} style={styles.count}>{index + 1} / {guideSteps.length}</Text>
        {!last && <LinkButton label={t("スキップ")} onPress={() => onClose(false)} />}
        <Pressable accessibilityRole="button" hitSlop={6} onPress={() => {
          if (last) { onClose(true); return; }
          const next = guideSteps[index + 1];
          setIndex(index + 1);
          if (next.tab !== tab) go(next.tab);
        }} style={({ pressed }) => [styles.next, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={1.3} style={styles.nextText}>{t(last ? "はじめる" : "次へ")}</Text>
        </Pressable>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { marginHorizontal: 20, borderRadius: 22, borderWidth: 1, borderColor: colors.controlBorder, backgroundColor: colors.pressed, paddingLeft: 16, paddingRight: 8, paddingTop: 10, paddingBottom: 6 },
  words: { minHeight: 42, justifyContent: "center", paddingRight: 8 },
  text: { fontSize: 15, lineHeight: 21, fontWeight: "600", color: colors.text },
  actions: { flexDirection: "row", alignItems: "center", gap: 10 },
  count: { flex: 1, fontSize: 13, color: colors.muted, fontVariant: ["tabular-nums"] },
  next: { minHeight: 38, minWidth: 80, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", borderRadius: 19, backgroundColor: colors.text },
  nextText: { fontSize: 15, fontWeight: "700", color: colors.background },
  pressed: { opacity: .7 },
});
