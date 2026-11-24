import {colors,space} from "./ui";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-screens/experimental";

/** `bleed` lets a native scroll view run beneath the system glass tab bar. */
export function ScreenFrame({ children, bleed = false }: { children: ReactNode; bleed?: boolean }) {
  if (bleed && Platform.OS === "ios")
    return <View style={styles.screen}>{children}</View>;
  const content = <View style={styles.content}>{children}</View>;
  // Native screen insets include the system tab bar, not just the home indicator.
  return Platform.OS === "ios" ? (
    <SafeAreaView edges={{ bottom: true }} style={styles.screen}>
      {content}
    </SafeAreaView>
  ) : (
    content
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flex: 1,
    width: "100%",
    maxWidth: 900,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
});
