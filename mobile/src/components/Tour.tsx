import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { uiText as t, useUiLanguage } from "../lib/uiLanguage";
import { TOUR_KEY, tourBeats, tourCaptions, tourDays, tourEnd, tourNext, tourPhrase, tourProgress, tourRest, tourScenes, tourTranslated, tourTyped } from "../../../shared/tour";
import type { TourScene } from "../../../shared/tour";
import { designTokens as tokens } from "../../../shared/designTokens";
import { ControlIcon } from "./ControlIcon";
import { Button, LinkButton, colors, radius } from "./ui";
import { setHintsCovered } from "../lib/contextHints";

const native = Platform.OS !== "web";
const listeners = new Set<() => void>();
/** Plays the tour again. */
export const openTour = () => listeners.forEach((open) => open());

/** Mounted once at the root. Shown on the first launch, then only when asked for. */
export function TourGate() {
  const [shown, setShown] = useState<{ still: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    // Nothing moves by itself with Reduce Motion or VoiceOver. Asked for here, because the app's setting starts cautious.
    const show = () =>
      void Promise.all([
        AccessibilityInfo.isReduceMotionEnabled().catch(() => true),
        // A browser cannot tell and always answers yes.
        native ? AccessibilityInfo.isScreenReaderEnabled().catch(() => true) : false,
      ]).then(([reduced, spoken]) => { if (alive) { setHintsCovered(true); setShown({ still: reduced || spoken }); } });
    void AsyncStorage.getItem(TOUR_KEY)
      .then((value) => { if (!alive) return; if (value !== "seen") show(); else setHintsCovered(false); })
      .catch(() => { setHintsCovered(false); /* Without the note it would return on every launch, so it is left out. */ });
    listeners.add(show);
    return () => { alive = false; listeners.delete(show); };
  }, []);
  if (!shown) return null;
  return <Tour still={shown.still} onClose={() => {
    setShown(null);
    setHintsCovered(false);
    void AsyncStorage.setItem(TOUR_KEY, "seen").catch(() => {});
  }} />;
}

function Tour({ still, onClose }: { still: boolean; onClose: () => void }) {
  useUiLanguage();
  const [position, setPosition] = useState(() => (still ? tourRest(tourScenes[0]) : 0)),
    [paused, setPaused] = useState(false);
  const insets = useSafeAreaInsets();
  const { scene, beat, ms } = tourBeats[position], last = scene === tourScenes[tourScenes.length - 1];
  useEffect(() => {
    if (still || paused || position >= tourEnd) return;
    const timer = setTimeout(() => setPosition((value) => value + 1), ms);
    return () => clearTimeout(timer);
  }, [still, paused, position, ms]);
  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose} supportedOrientations={["portrait"]}>
      <View accessibilityViewIsModal style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.bars} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {tourScenes.map((item) => <Bar key={item} value={tourProgress(position, item)} ms={item === scene && !still && !paused ? ms : 0} />)}
        </View>
        <View style={styles.top}>
          {!still && !last ? <ControlIcon name={paused ? "play.fill" : "pause.fill"} fallback={paused ? "▶" : "Ⅱ"} label={t(paused ? "再生" : "一時停止")} onPress={() => setPaused(!paused)} /> : <View />}
          {!last && <LinkButton label={t("スキップ")} onPress={onClose} />}
        </View>
        <Enter key={scene} still={still}>
          <View style={styles.stage} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Scene scene={scene} beat={beat} still={still} /></View>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.4} style={styles.caption}>{t(tourCaptions[scene])}</Text>
        </Enter>
        <Button quiet={!last} label={t(last ? "はじめる" : "次へ")} onPress={() => { if (last) onClose(); else { setPaused(false); setPosition(tourNext(position, still)); } }} />
      </View>
    </Modal>
  );
}

function Bar({ value, ms }: { value: number; ms: number }) {
  const fill = useRef(new Animated.Value(ms ? 0 : value)).current;
  useEffect(() => {
    const run = Animated.timing(fill, { toValue: value, duration: ms, easing: Easing.linear, useNativeDriver: native });
    run.start();
    return () => run.stop();
  }, [fill, value, ms]);
  return <View style={styles.bar}><Animated.View style={[styles.fill, { transformOrigin: "left", transform: [{ scaleX: fill }] }]} /></View>;
}
/** Runs once when `on` becomes true. */
function useStep(on: boolean, still: boolean, duration: number = tokens.motion.wipe) {
  const value = useRef(new Animated.Value(still && on ? 1 : 0)).current;
  useEffect(() => {
    if (still) { value.setValue(on ? 1 : 0); return; }
    const run = Animated.timing(value, { toValue: on ? 1 : 0, duration, easing: Easing.bezier(.2, .8, .2, 1), useNativeDriver: native });
    run.start();
    return () => run.stop();
  }, [value, on, still, duration]);
  return value;
}
function Enter({ still, children }: { still: boolean; children: ReactNode }) {
  const value = useStep(true, still);
  return <Animated.View style={[styles.body, { opacity: value, transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [still ? 0 : 28, 0] }) }] }]}>{children}</Animated.View>;
}
function Scene({ scene, beat, still }: { scene: TourScene; beat: number; still: boolean }) {
  if (scene === "write") return <Write beat={beat} still={still} />;
  if (scene === "recall") return <Recall beat={beat} still={still} />;
  if (scene === "rate") return <Rate beat={beat} />;
  return <Done beat={beat} still={still} />;
}
function Write({ beat, still }: { beat: number; still: boolean }) {
  const shown = tourTranslated(beat), value = useStep(shown, still);
  return <>
    <View style={styles.paper}><Text maxFontSizeMultiplier={1.2} style={styles.phrase}>{tourTyped(beat)}{!shown && <Text style={styles.caret}>│</Text>}</Text></View>
    <Animated.Text maxFontSizeMultiplier={1.2} style={[styles.english, { opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }] }]}>{tourPhrase.english}</Animated.Text>
  </>;
}
function Recall({ beat, still }: { beat: number; still: boolean }) {
  const open = useStep(beat >= 2, still), { width } = useWindowDimensions();
  return <>
    <Text maxFontSizeMultiplier={1.2} style={styles.phrase}>{tourPhrase.japanese}</Text>
    <View style={styles.voice}>{beat === 1 && <Voice still={still} />}</View>
    <View style={styles.answer}>
      <Text maxFontSizeMultiplier={1.2} style={styles.english}>{tourPhrase.english}</Text>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cover, { transform: [{ translateX: open.interpolate({ inputRange: [0, 1], outputRange: [0, width] }) }] }]} />
    </View>
  </>;
}
/** A voice, drawn with the same five bars as the recorder. */
function Voice({ still }: { still: boolean }) {
  const wave = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const run = Animated.loop(Animated.timing(wave, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: native }));
    run.start();
    return () => run.stop();
  }, [wave, still]);
  const turn = [0, .25, .5, .75, 1];
  return <>{[.45, .8, 1, .8, .45].map((peak, index) => {
    const low = peak * .4, levels = index % 2 ? [peak, low, peak, low, peak] : [low, peak, low, peak, low];
    return <Animated.View key={index} style={[styles.voiceBar, { transform: [{ scaleY: still ? peak : wave.interpolate({ inputRange: turn, outputRange: levels }) }] }]} />;
  })}</>;
}
function Rate({ beat }: { beat: number }) {
  return <>
    <View style={styles.choices}>
      <View style={[styles.choice, beat >= 1 && styles.dim]}><Text maxFontSizeMultiplier={1.2} style={styles.choiceText}>{t("まだ")}</Text></View>
      <View style={[styles.choice, beat >= 1 && styles.chosen]}><Text maxFontSizeMultiplier={1.2} style={[styles.choiceText, beat >= 1 && styles.chosenText]}>{beat >= 1 ? "✓ " : ""}{t("言えた")}</Text></View>
    </View>
    <View style={styles.days}>{tourDays.map((day, index) => <View key={day} style={styles.day}>
      <View style={[styles.dot, beat >= index + 2 && styles.dotOn, { width: 14 + index * 8, height: 14 + index * 8, borderRadius: 20 }]} />
      <Text maxFontSizeMultiplier={1.2} style={[styles.dayText, beat >= index + 2 && { color: colors.text }]}>{t(day)}</Text>
    </View>)}</View>
  </>;
}
function Done({ beat, still }: { beat: number; still: boolean }) {
  const ring = useStep(true, still, 600), check = useStep(beat >= 1, still);
  return <Animated.View style={[styles.ring, { opacity: ring, transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [.6, 1] }) }] }]}>
    <Animated.View style={{ opacity: check, transform: [{ scale: check.interpolate({ inputRange: [0, 1], outputRange: [.4, 1] }) }] }}>
      {Platform.OS === "ios" ? <SymbolView name="checkmark" size={84} weight="bold" tintColor={colors.text} /> : <Text style={styles.check}>✓</Text>}
    </Animated.View>
  </Animated.View>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 20, gap: 12 },
  bars: { flexDirection: "row", gap: 6 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.border, overflow: "hidden" },
  fill: { flex: 1, backgroundColor: colors.text },
  top: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  body: { flex: 1 },
  stage: { flex: 1, justifyContent: "center", alignItems: "center", gap: 20, width: "100%", maxWidth: 480, alignSelf: "center" },
  caption: { fontSize: 28, lineHeight: 37, fontWeight: "700", letterSpacing: -.6, color: colors.text, textAlign: "center", paddingVertical: 20 },
  paper: { width: "100%", minHeight: 132, borderRadius: 24, backgroundColor: colors.surface, padding: 22 },
  phrase: { fontSize: 30, lineHeight: 42, fontWeight: "700", color: colors.text },
  caret: { color: colors.muted, fontWeight: "300" },
  english: { fontSize: 24, lineHeight: 34, fontWeight: "600", color: colors.text, textAlign: "center" },
  voice: { height: 64, flexDirection: "row", alignItems: "center", gap: 8 },
  voiceBar: { width: 7, height: 60, borderRadius: 4, backgroundColor: colors.text },
  answer: { width: "100%", height: 112, borderRadius: 28, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  cover: { borderRadius: 28, backgroundColor: colors.text },
  choices: { width: "100%", flexDirection: "row", gap: 12 },
  choice: { flex: 1, minHeight: 60, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.controlBorder, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  chosen: { backgroundColor: colors.text, borderColor: colors.text },
  dim: { opacity: .45 },
  choiceText: { fontSize: 18, lineHeight: 26, fontWeight: "600", color: colors.text },
  chosenText: { color: colors.background },
  days: { flexDirection: "row", gap: 36, marginTop: 24, alignItems: "flex-end" },
  day: { alignItems: "center", gap: 10, minWidth: 44 },
  dot: { borderWidth: 2, borderColor: colors.controlBorder },
  dotOn: { backgroundColor: colors.text, borderColor: colors.text },
  dayText: { fontSize: 16, lineHeight: 22, color: colors.muted },
  ring: { width: 190, height: 190, borderRadius: 95, borderWidth: 10, borderColor: colors.text, alignItems: "center", justifyContent: "center" },
  check: { fontSize: 84, lineHeight: 100, fontWeight: "700", color: colors.text },
});
