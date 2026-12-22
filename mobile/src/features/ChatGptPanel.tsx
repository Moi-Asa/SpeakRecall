import { useEffect, useRef, useState } from "react";
import { Linking, Switch, Text, View } from "react-native";
import { uiText as t, useUiLanguage } from "../lib/uiLanguage";
import { useLibrary } from "../lib/library";
import { CHATGPT_APP_URL, chatgptSteps } from "../../../shared/chatgptLink";
import { LinkButton, Notice, colors, ui } from "../components/ui";

/** The saving setting belongs to the account, so the server's answer is the only thing shown as on or off. */
function SaveSetting() {
  useUiLanguage();
  const { api } = useLibrary();
  const [enabled, setEnabled] = useState<boolean | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    void api.capturePreference(controller.signal)
      .then((value) => { if (alive.current) setEnabled(value); })
      .catch(() => { if (alive.current) setMessage("自動登録の設定を取得できませんでした。画面を開き直してください。"); });
    return () => { alive.current = false; controller.abort(); };
  }, [api]);
  async function change(value: boolean) {
    if (busy || enabled === null) return;
    setBusy(true);
    setMessage("");
    let next: boolean | null = null, note = "";
    try {
      next = await api.setCapturePreference(value);
    } catch {
      // The update may have been stored even though the answer was lost.
      try {
        next = await api.capturePreference();
        note = "通信を確認できなかったため、現在の設定を再取得しました。";
      } catch {
        note = "保存結果を確認できません。画面を開き直して設定を確認してください。";
      }
    }
    if (!alive.current) return;
    setEnabled(next);
    setMessage(note);
    setBusy(false);
  }
  return (
    <View style={{ gap: 6 }}>
      <View style={[ui.row, { justifyContent: "space-between", minHeight: 44 }]}>
        <Text style={[ui.text, { flex: 1 }]}>{t("会話終了時の自動登録")}</Text>
        <Switch accessibilityLabel={t("会話終了時の自動登録")} value={enabled === true} disabled={busy || enabled === null}
          trackColor={{ true: colors.muted }} onValueChange={(value) => { void change(value); }} />
      </View>
      <Text style={ui.note}>{t("ONにすると、SpeakRecallを選んだ英会話は「今日はここまで」で最大3件を自動登録します。毎回の依頼は不要です。会話中に取り消した場合は保存しません。")}</Text>
      <Notice message={t(message)} />
    </View>
  );
}

export default function ChatGptPanel() {
  useUiLanguage();
  const library = useLibrary();
  return (
    <>
      {CHATGPT_APP_URL
        ? <LinkButton label={t("ChatGPTにSpeakRecallを追加")} onPress={() => { void Linking.openURL(CHATGPT_APP_URL).catch(() => {}); }} />
        : <Text style={ui.note}>{t("会話からの保存は、ChatGPTにSpeakRecallを接続した人だけが使えます。")}</Text>}
      <View style={{ gap: 10 }}>
        {chatgptSteps.map((step, index) => <View key={step} accessible accessibilityLabel={`${index + 1}. ${t(step)}`} style={[ui.row, { gap: 12, alignItems: "flex-start" }]}>
          <Text style={[ui.text, { fontWeight: "700", minWidth: 16 }]}>{index + 1}</Text><Text style={[ui.text, { flex: 1 }]}>{t(step)}</Text>
        </View>)}
      </View>
      <SaveSetting key={library.owner} />
    </>
  );
}
