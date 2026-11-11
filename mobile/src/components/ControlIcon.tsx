import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { GlassView } from "expo-glass-effect";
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
}) {
  const { glass } = useAppearance();
  const icon =
    Platform.OS === "ios" ? (
      <SymbolView
        name={name}
        size={size > 44 ? 32 : 21}
        tintColor={active ? "#ff7357" : "#f5f5f7"}
        style={[styles.symbol, size > 44 && { width: 36, height: 36 }]}
      />
    ) : (
      <Text style={[styles.text, active && styles.active]}>{fallback}</Text>
    );
  const content = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy:loading }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { width: size, height: size },
        (pressed || disabled) && styles.pressed,
      ]}
    >
      {loading ? <ActivityIndicator color="#f5f5f7"/> : icon}
      {!!badge && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      )}
    </Pressable>
  );
  return glass ? (
    <GlassView
      colorScheme="dark"
      glassEffectStyle="regular"
      isInteractive
      style={[styles.surface, { borderRadius: size / 2 }]}
    >
      {content}
    </GlassView>
  ) : (
    <View style={[styles.surface, styles.solid, { borderRadius: size / 2 }]}>
      {content}
    </View>
  );
}
const styles = StyleSheet.create({
  surface: { borderRadius: 24, overflow: "hidden" },
  solid: { backgroundColor: "#19191d", borderWidth: 1, borderColor: "#38383f" },
  button: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.65 },
  symbol: { width: 23, height: 23 },
  text: { fontSize: 22, color: "#f5f5f7" },
  active: { color: "#ff7357" },
  badge: {
    position: "absolute",
    top: 1,
    right: 1,
    backgroundColor: "#f5f5f7",
    borderRadius: 8,
    minWidth: 14,
    paddingHorizontal: 2,
  },
  badgeText: { fontSize: 9, color: "#0c0c0e", textAlign: "center" },
});
