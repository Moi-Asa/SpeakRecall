import {resetContextHints} from '../lib/contextHints';
import LanguagePicker from '../components/LanguagePicker';
import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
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
import ChatGptPanel from "./ChatGptPanel";
import ProPanel from "./ProPanel";
import { store } from "../lib/store";
import { onOpenPro } from "../lib/proEntry";
import { aiConsent } from "../lib/aiConsent";
import { appleDeletionCode } from "../lib/appleCode";
import { usesApple } from "../../../shared/appleLogin";
import { aiConsentText } from "../../../shared/aiConsent";
import { AppleLoginButton } from "../components/AppleLoginButton";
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
  colors, LoadingState, space,
} from "../components/ui";
import type { ReactNode } from "react";
import { CelebrationLayer } from "../components/Celebration";
import { openTour } from "../lib/guide";
import { GuideRing } from "../components/GuideRing";
import { ControlIcon } from "../components/ControlIcon";
import { LearningRing } from "../components/LearningRing";

export default function NativeApp({ children }: { children: ReactNode }) {
 useUiLanguage();
  const { session, ready, error: sessionError } = useSession(),
    lib = useLibrary(),
    [panel, setPanel] = useState(""),
    [deleteConfirm,setDeleteConfirm]=useState(false),
    [deleteMessage,setDeleteMessage]=useState(""),
    [appleStuck,setAppleStuck]=useState(false),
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
  const statsReady = lib.demo || remoteStats?.owner === lib.owner;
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
  /** People who sign in with Apple confirm there first, so the server can end that link too. Being unable to never blocks the deletion. */
  async function deleteAccount(owner: string, withApple: boolean) {
    let code: string | undefined;
    if (withApple) {
      const confirmed = await appleDeletionCode().catch((cause) => {
        setAppleStuck(true);
        throw cause;
      });
      if (confirmed.state === "cancelled") {
        setAppleStuck(true);
        throw Error("Appleの確認を中止しました。まだ何も削除していません。");
      }
      if (confirmed.state === "confirmed") code = confirmed.code;
    }
    const result = await lib.deleteAccount(owner, code).catch((cause) => {
      if (code) setAppleStuck(true);
      throw cause;
    });
    setDeleteConfirm(false);
    setPanel("");
    setDeleteMessage("");
    setAppleStuck(false);
    await supabase!.auth.signOut({ scope: "local" });
    router.replace("/");
    // The sheet has to leave first, or iOS drops the message with it.
    setTimeout(() => Alert.alert(
      t("アカウントを削除しました。"),
      result.apple === "manual" ? t("Appleとの連携は残っています。iPhoneの設定で自分の名前を開き、「Appleでサインイン」からSpeakRecallを解除してください。") : undefined,
    ), 600);
  }
  const signedIn = !!session || lib.demo;
  const account = session?.user.id, refreshLibrary = lib.refresh, api = lib.api;
  useEffect(() => onOpenPro(() => setPanel("pro")), []);
  // Renewals and purchases interrupted before the server saw them reach the server while the app runs.
  useEffect(() => {
    if (!store.available || !account || lib.demo) return;
    return store.watch(async (signed) => { const status = await api.verifyPurchase(signed); void refreshLibrary(); return status; });
  }, [account, lib.demo, api, refreshLibrary]);
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
      <View style={styles.frame}>
        <View style={styles.header}>
          <Text style={styles.brand}>SpeakRecall</Text>
          <View style={styles.icons}>
            {signedIn && (
              <>
                <View><ControlIcon
                  label={t("学習記録")}
                  name={stats.today_completed ? "flame.fill" : "flame"}
                  fallback="♨"
                  active={stats.today_completed}
                  onPress={() => setPanel("stats")}
                /><GuideRing id="streak" inset={3} /></View>
                {pending.length + failed.length > 0 && <ControlIcon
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
                />}
              </>
            )}
            <View><ControlIcon
              label={t("アカウント")}
              name="person.crop.circle"
              fallback="◎"
              onPress={() => setPanel("account")}
            /><GuideRing id="account" inset={3} /></View>
          </View>
        </View>
        {!ready || (signedIn && !lib.ready) ? (
          <View style={styles.center}>
            <LoadingState/>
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
            <AppleLoginButton disabled={busy} onPress={(task) => void run(task)} />
            {(isExpoGo || Platform.OS === "web") && (
              <Text style={ui.note}>
                {t("ログインは開発ビルドまたはTestFlight配布版で利用します。今はデモで学習画面を試せます。")}</Text>
            )}
            <Button
              quiet
              label={t("デモで試す")}
              onPress={() => {
                lib.enterDemo();
              }}
            />
            <View style={styles.legal}>
              <LinkButton label={t("利用規約")} onPress={() => { void Linking.openURL("https://speakrecall.onrender.com/about/terms.html"); }} />
              <LinkButton label={t("プライバシー")} onPress={() => { void Linking.openURL("https://speakrecall.onrender.com/about/privacy.html"); }} />
            </View>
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
        <Sheet half
          visible={panel === "account"}
          title={t("アカウント")}
          onClose={() => setPanel("")}
        >
          <Text style={ui.text}>
            {session?.user.email ??
              (lib.demo ? t("デモアカウント") : t("ログインしていません"))}
          </Text>
          <LanguagePicker/><LinkButton label={t('操作ヒントをもう一度表示')} onPress={()=>{resetContextHints();setPanel('')}}/>
          {lib.usage && (
            <Text style={ui.note}>
              {t("今月あと{count}枚作れます",{count:Math.max(0, lib.usage.limit - lib.usage.used)})}
            </Text>
          )}
          {!lib.demo && lib.allowed && <LinkButton label={t("SpeakRecall Pro")} onPress={() => setPanel("pro")} />}
          <LinkButton label={t("プライバシー・アカウント削除")} onPress={()=>{setDeleteConfirm(false);setDeleteMessage('');setAppleStuck(false);setPanel('privacy');}}/>
          {!lib.demo && lib.allowed && <LinkButton label={t("ChatGPT連携")} onPress={() => setPanel("chatgpt")} />}
          <LinkButton label={t("使い方")} onPress={() => setPanel("tutorial")} />
          {__DEV__ && <LinkButton
            label={t("接続を確認")}
            onPress={() => {
              setPanel("");
              router.push("/diagnostics");
            }}
          />}
          {signedIn && (
            <Button
              quiet
              label={lib.demo ? t("デモを終了") : t("ログアウト")}
              loading={busy}
              onPress={() => {
                void run(async () => {
                  if (lib.demo) lib.leaveDemo();
                  else {
                    await lib.logout(async () => {
                      const result = await supabase!.auth.signOut({
                        scope: "local",
                      });
                      if (result.error)
                        throw Error(t("ログアウトできませんでした。"));
                    });
                  }
                  setPanel("");
                  router.replace("/");
                });
              }}
            />
          )}
          <Notice message={t(error)} />
        </Sheet>
        <Sheet visible={panel === "pro"} title={t("SpeakRecall Pro")} onClose={() => setPanel("")}>
          <ProPanel key={lib.owner} />
        </Sheet>
        <Sheet half visible={panel === "chatgpt"} title={t("ChatGPT連携")} onClose={() => setPanel("")}>
          <ChatGptPanel key={lib.owner} />
        </Sheet>
        <Sheet visible={panel==='privacy'} title={t("プライバシー")} onClose={()=>setPanel('')}>
          <Text style={ui.text}>{t("認証と学習データはSupabase、サーバーはRender、教材生成とAI評価はOpenAIを利用します。登録フレーズ・教材・自己評価・日時・利用量を保存します。")}</Text>
          <Text style={ui.note}>{t("通常の自己評価は録音しません。音声で答えるときは端末内で文字にし、文字にした英文と問題だけを、サーバー経由でOpenAIへ送信します。音声は送りません。評価は再送対策で最大15分保持する場合があります。外部サービスの保持は各社の方針に従います。")}</Text>
          <Text style={ui.note}>{t("デモの学習履歴は端末内に保存します。匿名音声デモの回数管理には、匿名化した接続元識別子・日時・処理種別・利用量を保存します。機密情報や個人情報を教材や音声に含めないでください。")}</Text>
          <LinkButton label={t("プライバシーポリシー")} onPress={()=>{void Linking.openURL('https://speakrecall.onrender.com/about/privacy.html');}}/>
          <LinkButton label={t("OpenAIのデータ取り扱い")} onPress={()=>{void Linking.openURL('https://developers.openai.com/api/docs/guides/your-data');}}/>
          {session&&!lib.demo&&<>
            <LinkButton label={t(aiConsentText.withdraw)} disabled={busy} onPress={()=>{void run(async()=>{await aiConsent.withdraw(session.user.id);setDeleteMessage(t(aiConsentText.withdrawn));});}}/>
            <Text style={ui.note}>{t("アカウントと関連するクラウド学習データは、すぐに削除されます。外部サービスの運用ログ・バックアップは各社の保持方針に従います。Appleでログインした場合は、削除の前にAppleの確認画面が出ます。SpeakRecallとの連携も解除するためです。")}</Text>
            {!deleteConfirm?<LinkButton label={t("アカウントを削除")} onPress={()=>setDeleteConfirm(true)}/>:<>
              <Text style={ui.text}>{t("アカウント、フレーズ、教材、学習履歴をすべて削除します。元に戻せません。")}</Text>
              <Button quiet label={t("すべて削除する")} loading={busy} disabled={busy} onPress={()=>{void run(()=>deleteAccount(session.user.id,usesApple(session.user)));}}/>
              {appleStuck&&<LinkButton label={t("Appleの連携を解除せずに削除")} disabled={busy} onPress={()=>{void run(()=>deleteAccount(session.user.id,false));}}/>}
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
          {/* The sheet has to leave first: iOS shows one at a time. */}
          <LinkButton label={t("はじめの案内をもう一度見る")} onPress={() => { setPanel(""); setTimeout(openTour, 600); }} />
          <Text style={ui.text}>
            {t("「フレーズ追加」で日本語と英語を保存します。「復習」では問題を見て声に出し、答えを確認して「まだ」「言えた」を選びます。1フレーズ最大4問です。")}</Text>
          <Text style={ui.text}>
            {t("「フレーズ一覧」では検索・個別練習・編集・削除と学習履歴の確認ができます。")}</Text>
          {lib.demo && (
            <Text style={ui.note}>
              {t("デモの教材は見本です。追加したフレーズにはAI生成を行いません。本番のアカウントやフレーズには影響しません。")}</Text>
          )}
        </Sheet>
        <Sheet half
          visible={panel === "materials"}
          title={t("教材")}
          onClose={() => setPanel("")}
        >
          <Text style={ui.text}>
            {t("準備中 {pending} · 失敗 {failed}",{pending:pending.length,failed:failed.length})}
          </Text>
          {[...pending, ...failed].map((card) => (
            <View key={card.id} style={ui.card}>
              <Text style={ui.text}>{card.japanese}</Text>
              <Text style={ui.note}>
                {card.materialStatus === "failed"
                  ? t("準備できませんでした。「フレーズ一覧」から再試行できます。")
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
        <Sheet half
          visible={panel === "stats"}
          title={t("学習記録")}
          onClose={() => setPanel("")}
        >
          <Notice message={t(statsError)} />
          <LearningRing counts={counts} streak={statsReady ? stats.current_streak : null} todayDone={stats.today_completed}/>
          {statsReady && (
            <Text style={ui.note}>
              {lib.demo ? t("この端末の記録") : t("保存済みの学習履歴")} ·{" "}
              {stats.today_completed
                ? t("今日は学習済み")
                : t("今日の学習を始めましょう")}
            </Text>
          )}
          <Text style={ui.note}>
            {t("最長")}{stats.longest_streak} {t("日 · 学習した日")}{stats.active_days} {t("日")}</Text>
        </Sheet>
      </View>
      <CelebrationLayer/>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  frame: { flex: 1, width: "100%", alignSelf: "center" },
  header: {
    minHeight: 56,
    width: "100%",
    maxWidth: 940,
    alignSelf: "center",
    paddingHorizontal: 20,
    gap: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: { fontSize: 17, letterSpacing: -0.3, flexShrink: 1, fontWeight: "700", color: colors.text },
  icons: { flexDirection: "row", gap: 6 },
  body: { flex: 1 },
  legal: { flexDirection: "row", justifyContent: "center", gap: 16 },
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
    paddingHorizontal: space.xl,
    color: colors.muted,
    fontSize: 10,
    letterSpacing: 1,
    paddingVertical: 2,
  },
});
