import LanguagePicker from '../components/LanguagePicker';
import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useSession } from "../lib/session";
import { useLibrary } from "../lib/library";
import { configReady, isExpoGo, supabase } from "../lib/supabase";
import { googleLogin } from "../lib/googleLogin";
import {
  masteryCounts,
  localLearningStats,
} from "../../../shared/domain/learningStats";
import type { LearningStats } from "../../../shared/domain/learningStats";
import {
  Button,
  LinkButton,
  Notice,
  Sheet,
  ui,
  colors,
} from "../components/ui";
import type { ReactNode } from "react";
import { ControlIcon } from "../components/ControlIcon";

export default function NativeApp({ children }: { children: ReactNode }) {
 useUiLanguage();
  const { session, ready, error: sessionError } = useSession(),
    lib = useLibrary(),
    [panel, setPanel] = useState(""),
    [deleteConfirm,setDeleteConfirm]=useState(false),
    [deleteMessage,setDeleteMessage]=useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [remoteStats, setRemoteStats] = useState<{
      owner: string;
      stats: LearningStats;
    } | null>(null),
    [statsError, setStatsError] = useState("");
  const locked = useRef(false),
    counts = masteryCounts(lib.cards),
    stats = lib.demo
      ? localLearningStats(lib.cards)
      : remoteStats?.owner === lib.owner
        ? remoteStats.stats
        : localLearningStats([]),
    pending = lib.cards.filter((c) =>
      ["pending", "processing"].includes(c.materialStatus ?? ""),
    ),
    failed = lib.cards.filter((c) => c.materialStatus === "failed");
  const completed = lib.cards.reduce(
    (n, c) => n + (c.completedSessions?.length ?? 0),
    0,
  );
  useEffect(() => {
    if (!lib.owner || lib.demo) return;
    const owner = lib.owner,
      controller = new AbortController();
    setStatsError("");
    void lib.api
      .learningStats(controller.signal)
      .then((stats) => {
        if (!controller.signal.aborted) setRemoteStats({ owner, stats });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setStatsError(
            "学習記録を取得できません。接続を確認して開き直してください。",
          );
      });
    return () => controller.abort();
  }, [lib.owner, lib.demo, panel, completed]);
  async function run(task: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "操作を完了できませんでした。",
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const signedIn = !!session || lib.demo;
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
      <View style={styles.frame}>
        <View style={styles.header}>
          <Text style={styles.brand}>SpeakRecall</Text>
          <View style={styles.icons}>
            {signedIn && (
              <>
                <ControlIcon
                  label={t("学習記録")}
                  name={stats.today_completed ? "flame.fill" : "flame"}
                  fallback="♨"
                  active={stats.today_completed}
                  onPress={() => setPanel("stats")}
                />
                <ControlIcon
                  label={t("教材の準備状況")}
                  name={
                    failed.length
                      ? "exclamationmark.circle"
                      : pending.length
                        ? "clock"
                        : "checkmark"
                  }
                  fallback={failed.length ? "!" : pending.length ? "◌" : "✓"}
                  badge={pending.length + failed.length}
                  onPress={() => setPanel("materials")}
                />
              </>
            )}
            <ControlIcon
              label={t("アカウント")}
              name="person.crop.circle"
              fallback="◎"
              onPress={() => setPanel("account")}
            />
          </View>
        </View>
        {!ready || (signedIn && !lib.ready) ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.text} />
          </View>
        ) : !signedIn ? (
          <View style={styles.login}>
            <Text style={ui.title}>{t("言いたい言葉を、")}{"\n"}{t("自分のものに。")}</Text>
            <Text style={ui.text}>
              {t("フレーズを保存して、声に出して練習しましょう。")}</Text>
            <Button
              label={t("Googleでログイン")}
              disabled={!configReady || isExpoGo || Platform.OS === "web"}
              loading={busy}
              onPress={() => {
                void run(googleLogin);
              }}
            />
            {(isExpoGo || Platform.OS === "web") && (
              <Text style={ui.note}>
                {t("Googleログインは開発ビルドまたはTestFlight配布版で利用します。今はデモで学習画面を試せます。")}</Text>
            )}
            <Button
              quiet
              label={t("デモで試す")}
              onPress={() => {
                lib.enterDemo();
              }}
            />
            <Notice message={error || sessionError} />
          </View>
        ) : (
          <>
            {lib.demo && (
              <Text style={styles.demo}>{t("DEMO · この端末だけに保存")}</Text>
            )}
            {Boolean(lib.error) && (
              <View>
                <Notice message={t(lib.error)} />
                <LinkButton
                  label={t("接続を再確認")}
                  onPress={() => {
                    void lib.refresh();
                  }}
                />
              </View>
            )}
            <View key={lib.owner} style={styles.body}>
              {children}
            </View>
          </>
        )}
        <Sheet
          visible={panel === "account"}
          title={t("アカウント")}
          onClose={() => setPanel("")}
        >
          <Text style={ui.text}>
            {session?.user.email ??
              (lib.demo ? t("デモアカウント") : t("ログインしていません"))}
          </Text>
          <LanguagePicker/>
          {lib.usage && (
            <Text style={ui.note}>
              {Math.max(0, lib.usage.limit - lib.usage.used)} generations left
            </Text>
          )}
          <LinkButton label={t("プライバシー・アカウント削除")} onPress={()=>{setDeleteConfirm(false);setDeleteMessage('');setPanel('privacy');}}/>
          <LinkButton label={t("使い方")} onPress={() => setPanel("tutorial")} />
          <LinkButton
            label={t("接続を確認")}
            onPress={() => {
              setPanel("");
              router.push("/diagnostics");
            }}
          />
          {signedIn && (
            <Button
              quiet
              label={lib.demo ? t("デモを終了") : t("ログアウト")}
              loading={busy}
              onPress={() => {
                void run(async () => {
                  if (lib.demo) lib.leaveDemo();
                  else {
                    const result = await supabase!.auth.signOut({
                      scope: "local",
                    });
                    if (result.error)
                      throw Error(t("ログアウトできませんでした。"));
                  }
                  setPanel("");
                  router.replace("/");
                });
              }}
            />
          )}
          <Notice message={t(error)} />
        </Sheet>
        <Sheet visible={panel==='privacy'} title={t("プライバシー")} onClose={()=>setPanel('')}>
          <Text style={ui.text}>{t("認証と学習データはSupabase、サーバーはRender、教材生成とAI評価はOpenAIを利用します。登録フレーズ・教材・自己評価・日時・利用量を保存します。")}</Text>
          <Text style={ui.note}>{t("通常の自己評価は録音しません。対応するiOS配布ビルドでは端末内で音声を文字起こしし、確認した英文と問題をLunaへ送信します。クラウド認識を選ぶ場合やExpo Goでは最大15秒の音声もOpenAIへ送信します。録音は処理後に削除し、サーバーに永続保存しません。転写・評価は再送対策で最大15分保持する場合があります。外部サービスの保持は各社の方針に従います。")}</Text>
          <Text style={ui.note}>{t("デモの学習履歴は端末内に保存します。匿名音声デモの回数管理には、匿名化した接続元識別子・日時・処理種別・利用量を保存します。機密情報や個人情報を教材や音声に含めないでください。")}</Text>
          <LinkButton label={t("OpenAIのデータ取り扱い")} onPress={()=>{void Linking.openURL('https://developers.openai.com/api/docs/guides/your-data');}}/>
          {session&&!lib.demo&&<>
            <Text style={ui.note}>{t("削除依頼後、管理者がアカウントと関連するクラウド学習データを削除します。外部サービスの運用ログ・バックアップは各社の保持方針に従います。")}</Text>
            {!deleteConfirm?<LinkButton label={t("アカウントとデータの削除を依頼")} onPress={()=>setDeleteConfirm(true)}/>:<>
              <Text style={ui.text}>{t("アカウントと保存済みの学習データの削除を依頼しますか？")}</Text>
              <Button label={t("削除を依頼する")} loading={busy} disabled={busy||!!deleteMessage} onPress={()=>{void run(async()=>{await lib.api.requestDeletion();setDeleteMessage(t("削除依頼を受け付けました。管理者が対応します。"));setDeleteConfirm(false);});}}/>
              <LinkButton label={t("キャンセル")} disabled={busy} onPress={()=>setDeleteConfirm(false)}/>
            </>}
          </>}
          {!!deleteMessage&&<Text accessibilityRole="alert" style={ui.note}>{t(deleteMessage)}</Text>}
          <Notice message={t(error)}/>
        </Sheet>
        <Sheet
          visible={panel === "tutorial"}
          title={t("使い方")}
          onClose={() => setPanel("")}
        >
          <Text style={ui.text}>
            {t("Add Phraseで日本語と英語を保存します。Reviewでは問題を見て声に出し、答えを確認して「まだ」「言えた」を選びます。1フレーズ最大3問です。")}</Text>
          <Text style={ui.text}>
            {t("Phrasesでは検索・個別練習・編集・削除と学習履歴の確認ができます。")}</Text>
          {lib.demo && (
            <Text style={ui.note}>
              {t("デモの教材は見本です。追加したフレーズにはAI生成を行いません。本番のアカウントやフレーズには影響しません。")}</Text>
          )}
        </Sheet>
        <Sheet
          visible={panel === "materials"}
          title={t("教材")}
          onClose={() => setPanel("")}
        >
          <Text style={ui.text}>
            {pending.length} preparing · {failed.length} failed
          </Text>
          {[...pending, ...failed].map((card) => (
            <View key={card.id} style={ui.card}>
              <Text style={ui.text}>{card.japanese}</Text>
              <Text style={ui.note}>
                {card.materialStatus === "failed"
                  ? t("準備できませんでした。Phrasesから再試行できます。")
                  : t("準備中 · 元のフレーズは練習できます。")}
              </Text>
            </View>
          ))}
          {pending.length + failed.length === 0 && (
            <Text style={ui.note}>{t("準備中の教材はありません。")}</Text>
          )}
          <Button
            quiet
            label={t("状態を更新")}
            loading={busy}
            onPress={() => {
              void run(lib.refresh);
            }}
          />
        </Sheet>
        <Sheet
          visible={panel === "stats"}
          title={t("学習記録")}
          onClose={() => setPanel("")}
        >
          <Notice message={t(statsError)} />
          {!lib.demo && remoteStats?.owner !== lib.owner ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <>
              <Text style={ui.title}>{stats.current_streak} day streak</Text>
              <Text style={ui.note}>
                {lib.demo ? t("この端末の記録") : t("保存済みの学習履歴")} ·{" "}
                {stats.today_completed
                  ? t("今日は学習済み")
                  : t("今日の学習を始めましょう")}
              </Text>
            </>
          )}
          {(Object.keys(counts) as (keyof typeof counts)[]).map(
            (name, index) => (
              <View key={name} style={{ gap: 6 }}>
                <View style={ui.row}>
                  <Text style={ui.text}>{name}</Text>
                  <Text style={ui.note}>{counts[name]}</Text>
                </View>
                <View style={styles.track}>
                  <View
                    style={{
                      height: 7,
                      width: `${lib.cards.length ? (100 * counts[name]) / lib.cards.length : 0}%`,
                      backgroundColor: [
                        "#777780",
                        "#f6bd60",
                        "#85b7ef",
                        "#85c7a1",
                      ][index],
                    }}
                  />
                </View>
              </View>
            ),
          )}
          <Text style={ui.note}>
            {t("最長")}{stats.longest_streak} {t("日 · 学習した日")}{stats.active_days} {t("日")}</Text>
        </Sheet>
      </View>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  frame: { flex: 1, width: "100%", alignSelf: "center" },
  header: {
    minHeight: 58,
    width: "100%",
    maxWidth: 940,
    alignSelf: "center",
    paddingHorizontal: 20,
    gap: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: { fontSize: 19, flexShrink: 1, fontWeight: "700", color: colors.text },
  icons: { flexDirection: "row", gap: 6 },
  body: { flex: 1 },
  login: {
    flex: 1,
    justifyContent: "center",
    gap: 24,
    padding: 24,
    width: "100%",
    maxWidth: 700,
    alignSelf: "center",
  },
  center: { flex: 1, justifyContent: "center" },
  demo: {
    paddingHorizontal: 20,
    color: colors.muted,
    fontSize: 10,
    letterSpacing: 1,
    paddingVertical: 2,
  },
  track: {
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
});
