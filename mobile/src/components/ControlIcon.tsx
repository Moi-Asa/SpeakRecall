import {useState} from "react";
import type {ReactNode} from "react";
import {colors,control,radius} from "./ui";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import {GlassSurface} from "./GlassSurface";
import { SymbolView } from "expo-symbols";
import type { SFSymbol } from "expo-symbols";
import { useAppearance } from "./Appearance";

export function ControlIcon({
  name,
  label,
  fallback,
  onPress,
  active = false,
  badge,
  size = 44,
  disabled = false,
  loading = false,
  busyContent,
}: {
  name: SFSymbol;
  label: string;
  fallback: string;
  onPress: () => void;
  active?: boolean;
  badge?: number;
  size?: number;
  disabled?: boolean;
  loading?: boolean;
  /** Replaces the spinner, and stays at full strength. */
  busyContent?: ReactNode;
}) {
  const { reduceMotion } = useAppearance();
  const [focused,setFocused]=useState(false);
  size=Math.max(control.minimum,size);
  const icon =
    Platform.OS === "ios" ? (
      <SymbolView
        name={name}
        size={size > control.minimum ? control.largeIcon : control.icon}
        tintColor={active ? colors.active : colors.text}
        style={[styles.symbol, size > 44 && { width: 36, height: 36 }]}
      />
    ) : (
      <Text style={[styles.text, active && styles.active]}>{fallback}</Text>
    );
  const content = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled:disabled||loading, busy:loading }}
      disabled={disabled||loading}
      onPress={onPress}
      onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
      style={({ pressed }) => [
        styles.button,
        { width: size, height: size },
        pressed&&styles.pressed, focused&&styles.focused,
        (disabled||loading)&&!(loading&&busyContent)&&styles.disabled,
      ]}
    >
      {loading ? busyContent ?? (reduceMotion?<Text style={styles.text}>…</Text>:<ActivityIndicator color={colors.text}/>) : icon}
    </Pressable>
  );
  // The glass clips to its circle, so the count sits outside it. The button's label already says what it counts.
  return <View style={{width:size,height:size}}>
    <GlassSurface style={[styles.surface,{borderRadius:size/2}]}>{content}</GlassSurface>
    {!!badge && <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.badge}>
      <Text maxFontSizeMultiplier={1.2} style={styles.badgeText}>{badge > 99 ? "99+" : badge}</Text>
    </View>}
  </View>;
}
const styles = StyleSheet.create({
  surface: { borderRadius: 24, overflow: "hidden" },
  button: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { backgroundColor:colors.pressed },
  focused:{borderWidth:2,borderColor:colors.focus,borderRadius:radius.pill},
  disabled:{opacity:0.45},
  symbol: { width: 23, height: 23 },
  text: { fontSize: 22, color: colors.text },
  active: { color: colors.active },
  badge: {
    position: "absolute",
    top: -5,
    right: -5,
    backgroundColor: colors.text,
    borderRadius: radius.pill,
    minWidth: 20,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 11, lineHeight: 16, fontWeight: "700", fontVariant: ["tabular-nums"], color: colors.background, textAlign: "center" },
});
