import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { ReactNode } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { GlassView } from "expo-glass-effect";
import Constants from "expo-constants";
import { Redirect, router } from "expo-router";
import { useAppearance } from "../components/Appearance";
import { useSession } from "../lib/session";
import { apiUrl, configReady, isExpoGo, supabase } from "../lib/supabase";
import { googleLogin } from "../lib/googleLogin";
import { createNativeApi } from "../lib/apiClient";
import type { Bootstrap } from "../lib/apiClient";

function Action({
  title,
  onPress,
  disabled,
  busy,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
 useUiLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      onPress={onPress}
      disabled={disabled || busy}
      style={[styles.button, (disabled || busy) && styles.disabled]}
    >
      {busy && <ActivityIndicator color="#0c0c0e" />}
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

function Surface({ children, glass }: { children: ReactNode; glass: boolean }) {
 useUiLanguage();
  return glass ? (
    <GlassView style={styles.panel} glassEffectStyle="regular">
      {children}
    </GlassView>
  ) : (
    <View style={[styles.panel, styles.solid]}>{children}</View>
  );
}
/** Developer screen. Released builds send anyone who opens the link to the start. */
export default function DiagnosticsRoute() {
  return __DEV__ ? <Diagnostics /> : <Redirect href="/" />;
}
function Diagnostics() {
 useUiLanguage();
  const { session, ready, error: sessionError } = useSession(),
    [error, setError] = useState(""),
    [operation, setOperation] = useState(""),
    [health, setHealth] = useState("未確認"),
    [data, setData] = useState<Bootstrap | null>(null);
  const { glass } = useAppearance();
  const api = useMemo(
    () =>
      createNativeApi(apiUrl, async () => {
        const { data, error } = await supabase!.auth.getSession();
        return !error && data.session
          ? {
              accessToken: data.session.access_token,
              owner: data.session.user.id,
            }
          : null;
      }),
    [],
  );
  useEffect(() => {
    setData(null);
    if (!session) return;
    const controller = new AbortController();
    void api
      .bootstrap(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "ログイン後のAPI取得に失敗しました。「学習データを取得」で再試行できます。",
          );
      });
    return () => controller.abort();
  }, [api, session?.user.id]);
  async function perform(name: string, task: () => Promise<void>) {
    if (operation) return;
    setOperation(name);
    setError("");
    try {
      await task();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "処理できませんでした。",
      );
    } finally {
      setOperation("");
    }
  }
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Action title={t("学習画面に戻る")} onPress={() => router.back()} />
        <Text style={styles.brand}>SpeakRecall</Text>
        <Text style={styles.heading}>{t("iOS 接続確認")}</Text>
        <Surface glass={glass}>
          <Text style={styles.section}>{t("実行環境")}</Text>
          <Text style={styles.text}>
            {Platform.OS} {String(Platform.Version)} · Expo SDK 58
          </Text>
          <Text style={styles.text}>
            {Platform.OS === "web"
              ? t("ブラウザ確認（実機ではありません）")
              : isExpoGo
                ? "Expo Go"
                : t("開発ビルド／アプリ")}
          </Text>
          <Text style={styles.note}>
            Liquid Glass: {glass ? t("利用可能") : t("標準パネルで表示")}
          </Text>
          <Text style={styles.note}>
            {Constants.expoConfig?.ios?.bundleIdentifier ??
              "com.moiasa.speakrecall"}
          </Text>
        </Surface>
        {!configReady && (
          <Text accessibilityRole="alert" style={styles.error}>
            {t("接続設定が未完了です。mobile/.env.localに公開用の設定3項目を入力してください。秘密キーは入力しません。")}</Text>
        )}
        <Surface glass={glass}>
          <Text style={styles.section}>API</Text>
          <Text style={styles.text}>{t("接続:")}{t(health)}</Text>
          <Text style={styles.note}>{apiUrl || t("URL未設定")}</Text>
          <Action
            title={t("接続を確認")}
            disabled={!configReady || !!operation}
            busy={operation === "health"}
            onPress={() => {
              void perform("health", async () => {
                const result = await api.health();
                setHealth(
                  result.status === "healthy" ? "OK" : t("応答を確認してください"),
                );
              });
            }}
          />
        </Surface>
        <Surface glass={glass}>
          <Text style={styles.section}>{t("アカウント")}</Text>
          {!ready ? (
            <ActivityIndicator color="#f5f5f7" />
          ) : session ? (
            <>
              <Text style={styles.text}>
                {session.user.email ?? t("ログイン中")}
              </Text>
              <Text style={styles.note}>
                {t("セッションは端末の安全な保存領域で復元します。")}</Text>
              <Action
                title={t("学習データを取得")}
                disabled={!!operation}
                busy={operation === "bootstrap"}
                onPress={() => {
                  void perform("bootstrap", async () =>
                    setData(await api.bootstrap()),
                  );
                }}
              />
              <Action
                title={t("ログアウト")}
                disabled={!!operation}
                busy={operation === "logout"}
                onPress={() => {
                  void perform("logout", async () => {
                    const { error } = await supabase!.auth.signOut({
                      scope: "local",
                    });
                    if (error) throw new Error(t("ログアウトできませんでした。"));
                    setData(null);
                  });
                }}
              />
            </>
          ) : (
            <>
              <Text style={styles.note}>
                {isExpoGo || Platform.OS === "web"
                  ? t("GoogleログインはiOS開発ビルドで確認します。")
                  : t("招待されたGoogleアカウントでログインしてください。")}
              </Text>
              <Action
                title={t("Googleでログイン")}
                disabled={
                  !configReady ||
                  isExpoGo ||
                  Platform.OS === "web" ||
                  !!operation
                }
                busy={operation === "google"}
                onPress={() => {
                  void perform("google", googleLogin);
                }}
              />
            </>
          )}
          {data &&
            (data.access.allowed ? (
              <>
                <Text style={styles.text}>{t("API認証: OK")}</Text>
                <Text style={styles.text}>
                  {t("保存フレーズ:")}{data.cards.length}{t("件")}</Text>
                <Text style={styles.note}>
                  {t("今月のAI枠:")}{" "}
                  {data.usage
                    ? `${data.usage.used} / ${data.usage.limit}`
                    : t("未取得")}
                </Text>
              </>
            ) : (
              <Text style={styles.error}>
                {t("このアカウントの招待を確認してください。")}</Text>
            ))}
        </Surface>
        {Boolean(error || sessionError) && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error || sessionError}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0c0c0e" },
  content: {
    padding: 24,
    gap: 16,
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
  },
  brand: { color: "#f5f5f7", fontSize: 21, fontWeight: "700" },
  heading: { color: "#f5f5f7", fontSize: 30, fontWeight: "700", marginTop: 12 },
  note: { color: "#a3a3ad", fontSize: 13, lineHeight: 20 },
  text: { color: "#f5f5f7", fontSize: 16, lineHeight: 24 },
  section: { color: "#f5f5f7", fontSize: 17, fontWeight: "600" },
  panel: { padding: 20, borderRadius: 24, gap: 12, overflow: "hidden" },
  solid: { backgroundColor: "#19191d", borderWidth: 1, borderColor: "#38383f" },
  button: {
    minHeight: 48,
    borderRadius: 24,
    padding: 12,
    backgroundColor: "#f5f5f7",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  buttonText: { color: "#0c0c0e", fontSize: 15, fontWeight: "600" },
  disabled: { opacity: 0.45 },
  error: { color: "#ffb4ac", fontSize: 14, lineHeight: 22 },
});
