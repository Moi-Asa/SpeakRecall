import { useEffect, useRef, useSyncExternalStore } from "react";
import { Animated, Easing, Platform, StyleSheet } from "react-native";
import type { GuideId } from "../../../shared/tour.ts";
import { guideActive, showGuideTarget, subscribeGuide } from "../lib/guide";
import { useAppearance } from "./Appearance";
import { colors } from "./ui";

/** Put inside the View that wraps a control. It is part of that View, so it scrolls and resizes with it. */
export function GuideRing({ id, inset = 5, radius = 30 }: { id: GuideId; inset?: number; radius?: number }) {
  useEffect(() => showGuideTarget(id), [id]);
  const on = useSyncExternalStore(subscribeGuide, guideActive, guideActive) === id;
  return on ? <Ring inset={inset} radius={radius} /> : null;
}
function Ring({ inset, radius }: { inset: number; radius: number }) {
  const { reduceMotion } = useAppearance(), appear = useRef(new Animated.Value(0)).current, glow = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduceMotion) { appear.setValue(1); return; }
    const to = (value: Animated.Value, toValue: number, duration: number) => Animated.timing(value, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== "web" });
    const enter = to(appear, 1, 300), pulse = Animated.loop(Animated.sequence([to(glow, .4, 1100), to(glow, 1, 1100)]));
    enter.start();
    pulse.start();
    return () => { enter.stop(); pulse.stop(); };
  }, [appear, glow, reduceMotion]);
  return <Animated.View pointerEvents="none" style={[styles.ring, { top: -inset, left: -inset, right: -inset, bottom: -inset, borderRadius: radius, opacity: Animated.multiply(appear, glow) }]} />;
}
const styles = StyleSheet.create({ ring: { position: "absolute", borderWidth: 3, borderColor: colors.text } });
