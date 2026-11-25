import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import { SymbolView } from "expo-symbols";
import { GlassSurface } from "./GlassSurface";
import { colors, control, radius, typography } from "./ui";
import { openChatGpt } from "../lib/openChatGpt";
import { uiText as t, useUiLanguage } from "../lib/uiLanguage";

/** Our own speech bubble and the plain name. OpenAI's logo needs permission, so it is not used. */
export function ChatGptButton() {
  useUiLanguage();
  const [focused, setFocused] = useState(false);
  return (
    <GlassSurface style={styles.surface}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("ChatGPTで話す")}
        onPress={() => { void openChatGpt(); }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [styles.button, pressed && styles.pressed, focused && styles.focused]}
      >
        {Platform.OS === "ios" && <SymbolView name="ellipsis.bubble" size={20} tintColor={colors.text} style={styles.symbol} />}
        <Text maxFontSizeMultiplier={1.3} style={styles.label}>ChatGPT</Text>
      </Pressable>
    </GlassSurface>
  );
}
const styles = StyleSheet.create({
  surface: { borderRadius: radius.pill, overflow: "hidden" },
  button: { minHeight: control.minimum, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 2, borderColor: "transparent", borderRadius: radius.pill },
  pressed: { backgroundColor: colors.pressed },
  focused: { borderColor: colors.focus },
  symbol: { width: 20, height: 20 },
  label: { ...typography.caption, fontWeight: "600", color: colors.text },
});
