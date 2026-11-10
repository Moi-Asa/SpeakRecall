import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-screens/experimental";

export function ScreenFrame({ children }: { children: ReactNode }) {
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
  screen: { flex: 1, backgroundColor: "#0c0c0e" },
  content: {
    flex: 1,
    width: "100%",
    maxWidth: 900,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
  },
});
