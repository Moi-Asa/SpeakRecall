import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import type { TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppearance } from "./Appearance";
export const colors = {
  background: "#0c0c0e",
  surface: "#19191d",
  text: "#f5f5f7",
  muted: "#a3a3ad",
  border: "#38383f",
};
export function Button({
  label,
  onPress,
  disabled,
  loading,
  quiet = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  quiet?: boolean;
}) {
 useUiLanguage();
  const { reduceMotion } = useAppearance();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={loading ? t("{label}、処理中",{label:t(label)}) : t(label)}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        ui.button,
        quiet ? ui.secondary : ui.primary,
        (disabled || loading) && ui.disabled,
      ]}
    >
      {loading &&
        (reduceMotion ? (
          <Text style={{ color: quiet ? colors.text : colors.background }}>
            …
          </Text>
        ) : (
          <ActivityIndicator color={quiet ? colors.text : colors.background} />
        ))}
      <Text
        style={[
          ui.buttonLabel,
          { color: quiet ? colors.text : colors.background },
        ]}
      >
        {t(label)}
      </Text>
    </Pressable>
  );
}
export function LinkButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
 useUiLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[ui.link, disabled && ui.disabled]}
    >
      <Text style={ui.note}>{t(label)}</Text>
    </Pressable>
  );
}
export function Field({
  label,
  style,
  ...props
}: TextInputProps & { label: string }) {
 useUiLanguage();
  const { width, height } = useWindowDimensions();
  return (
    <View style={ui.field}>
      <Text style={ui.label}>{t(label)}</Text>
      <TextInput
        accessibilityLabel={t(label)}
        multiline
        textAlignVertical="top"
        autoCapitalize="none"
        placeholderTextColor={colors.muted}
        style={[
          ui.input,
          { minHeight: width >= 700 ? 160 : height < 650 ? 80 : 110 },
          style,
        ]}
        {...props}
      />
    </View>
  );
}
export function Notice({ message }: { message: string }) {
 useUiLanguage();
  return message ? (
    <Text accessibilityRole="alert" style={ui.error}>
      {t(message)}
    </Text>
  ) : null;
}
export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
 useUiLanguage();
  const { reduceMotion } = useAppearance();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "slide"}
      onRequestClose={onClose}
    >
      <View style={ui.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityLabel={t("閉じる")}
          onPress={onClose}
        />
        <SafeAreaView
          edges={["bottom"]}
          style={ui.sheet}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
        >
          <View style={ui.sheetHeader}>
            <Text accessibilityRole="header" style={ui.section}>
              {t(title)}
            </Text>
            <LinkButton label={t("閉じる")} onPress={onClose} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={ui.sheetContent}
          >
            {children}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
export const ui = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, gap: 16 },
  scroll: { gap: 16, paddingBottom: 12 },
  title: { fontSize: 30, fontWeight: "700", color: colors.text },
  section: { fontSize: 17, fontWeight: "600", color: colors.text },
  text: { fontSize: 16, lineHeight: 24, color: colors.text },
  note: { fontSize: 12, lineHeight: 19, color: colors.muted },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  field: { gap: 6 },
  label: { fontSize: 12, color: colors.muted },
  input: {
    minHeight: 96,
    maxHeight: 180,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 17,
    fontSize: 16,
    lineHeight: 23,
    color: colors.text,
    backgroundColor: "#121215",
  },
  button: {
    minHeight: 48,
    padding: 12,
    borderRadius: 999,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  primary: { backgroundColor: colors.text },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  buttonLabel: { fontSize: 15, fontWeight: "600" },
  disabled: { opacity: 0.4 },
  link: { minHeight: 44, justifyContent: "center", paddingVertical: 8 },
  error: {
    padding: 12,
    borderWidth: 1,
    borderColor: "#9b5d59",
    borderRadius: 16,
    color: "#ffb4ac",
    fontSize: 13,
    lineHeight: 21,
  },
  card: {
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    backgroundColor: colors.surface,
    gap: 8,
  },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "#000a" },
  sheet: {
    maxHeight: "90%",
    width: "100%",
    maxWidth: 700,
    alignSelf: "center",
    backgroundColor: colors.surface,
    borderRadius: 24,
    overflow: "hidden",
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  sheetContent: { padding: 20, gap: 16 },
});
