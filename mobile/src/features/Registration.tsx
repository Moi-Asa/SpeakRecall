import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useRef, useState } from "react";
import { Keyboard, ScrollView, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import { registrationPlan,registrationActionLabel } from "../../../shared/domain/registrationLanguage";
import type { InputLanguage } from "../../../shared/domain/registrationLanguage";
import { selectedInsight } from "../../../shared/domain/expressionInsight";
import type { ExpressionOption } from "../../../shared/domain/apiTypes";
import { useLibrary } from "../lib/library";
import { Button, Field, LinkButton, Notice, Sheet, ui } from "../components/ui";

export default function Registration() {
 useUiLanguage();
  const lib = useLibrary(),
    [language, setLanguage] = useState<InputLanguage>("auto"),
    [input, setInput] = useState(""),
    [context, setContext] = useState(""),
    [jp, setJp] = useState(""),
    [en, setEn] = useState(""),
    [manual, setManual] = useState(lib.demo),
    [savedStatus, setSavedStatus] = useState(""),
    [stage, setStage] = useState<"input" | "confirm" | "saved">("input"),
    [options, setOptions] = useState<ExpressionOption[]>([]),
    [selected, setSelected] = useState<ExpressionOption>(),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [details, setDetails] = useState(false),
    [reviewed, setReviewed] = useState(false);
  const operation = useRef(false),
    id = useRef(Crypto.randomUUID()),
    origin = useRef(""),
    fromEnglish = useRef(false);
  const quota = lib.usage
    ? Math.max(0, lib.usage.limit - lib.usage.used)
    : null;
  async function run(name: string, task: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true;
    setBusy(name);
    setError("");
    Keyboard.dismiss();
    try {
      await task();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "接続を確認して再試行してください。",
      );
    } finally {
      operation.current = false;
      setBusy("");
    }
  }
  function changed() {
    id.current = Crypto.randomUUID();
    setReviewed(false);
  }
  function reset() {
    setInput("");
    setJp("");
    setEn("");
    setContext("");
    setOptions([]);
    setSelected(undefined);
    setStage("input");
    changed();
  }
  async function prepare() {
    await run("prepare", async () => {
      if (manual) {
        if (!jp.trim()) throw Error("日本語欄を入力してください。");
        if (!en.trim())
          throw Error(
            lib.demo
              ? "デモでは英訳を生成しません。英語欄にも英文を入力してください。"
              : "手動登録ではEnglish欄にも英文を入力してください。",
          );
        setStage("confirm");
        return;
      }
      const plan = registrationPlan(input, language);
      fromEnglish.current = plan.fromEnglish;
      origin.current = plan.english;
      setReviewed(false);
      if (plan.operation === "confirm") {
        setJp(plan.japanese);
        setEn(plan.english);
        setOptions([]);
        setSelected(undefined);
      } else if (plan.operation === "reverse") {
        const result = await lib.api.japanese(
          plan.english,
          context,
          id.current,
        );
        setJp(result.japanese);
        setEn(plan.english);
        setOptions([]);
        setSelected({ english: plan.english, explanation: result.explanation });
      } else {
        const result = await lib.api.suggest(
          plan.japanese,
          context,
          id.current,
        );
        setJp(plan.japanese);
        setEn(result.main.english);
        setOptions([result.main, ...result.alternatives]);
        setSelected(result.main);
      }
      setStage("confirm");
    });
  }
  async function save() {
    await run("save", async () => {
      const japanese = jp.trim(),
        english = en.trim();
      if (!japanese || !english)
        throw Error("日本語と英語を入力してください。");
      if (japanese.length > 1000 || english.length > 2000)
        throw Error("日本語は1000文字、英語は2000文字以内で入力してください。");
      if (
        !manual &&
        fromEnglish.current &&
        english !== origin.current &&
        !reviewed
      )
        throw Error("変更した英語と日本語の対応を確認してください。");
      if (manual)
        await lib.create(
          {
            japanese,
            english,
            context: context.trim(),
            explanation: "",
            materials: null,
            source: "manual",
          },
          id.current,
        );
      else {
        const card = await lib.queue({
          japanese,
          english,
          context: context.trim(),
          generationId: id.current,
          insight: selectedInsight(selected, english),
        });
        setSavedStatus(card.materialStatus ?? "");
      }
      setStage("saved");
    });
  }
  return (
    <View style={ui.page}>
      <Text style={ui.title}>{t("フレーズ追加")}</Text>
      {stage === "saved" ? (
        <>
          <Text style={ui.text}>{t("保存しました")}</Text>
          <Text style={ui.text}>{jp}</Text>
          <Text style={ui.text}>{en}</Text>
          <Text style={ui.note}>
            {manual
              ? t("Reviewから声に出して練習できます。")
              : savedStatus === "failed"
                ? t("フレーズは保存済みですが、教材を準備できませんでした。Phrasesから再試行できます。")
                : savedStatus === "ready"
                  ? t("教材の準備ができています。Reviewから練習できます。")
                  : t("教材はバックグラウンドで準備します。元のフレーズはすぐに練習できます。")}
          </Text>
          <Button label={t("別のフレーズを追加")} onPress={reset} />
        </>
      ) : (
        <>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={ui.scroll}
          >
            {manual && (
              <Text style={ui.note}>
                {lib.demo
                  ? t("デモは手動登録です。日本語と英語の両方を入力してください。AI英訳はログイン後に利用できます。")
                  : t("手動登録 · 日本語と英語の両方を入力してください。")}
              </Text>
            )}
            {stage === "input" && !manual ? (
              <Field
                label={t("覚えたいフレーズ · 日本語 / 英語")}
                placeholder="結局行かなかった"
                value={input}
                maxLength={2000}
                editable={!busy}
                onChangeText={(value) => {
                  setInput(value);
                  changed();
                }}
              />
            ) : (
              <>
                <Field
                  label={t("日本語")}
                  value={jp}
                  maxLength={1000}
                  editable={!busy}
                  onChangeText={(value) => {
                    setJp(value);
                    changed();
                  }}
                />
                <Field
                  label={manual ? t("英語 · 英文を入力") : t("英語")}
                  value={en}
                  maxLength={2000}
                  editable={!busy}
                  onChangeText={(value) => {
                    setEn(value);
                    changed();
                  }}
                />
                {manual && jp.trim() && !en.trim() ? (
                  <Text accessibilityLiveRegion="polite" style={ui.note}>
                    {t("英語欄の入力が必要です。")}</Text>
                ) : null}
              </>
            )}
            {stage === "confirm" &&
              !manual &&
              fromEnglish.current &&
              en.trim() !== origin.current && (
                <LinkButton
                  label={
                    reviewed
                      ? t("✓ 日本語との対応を確認済み")
                      : t("日本語と英語の意味が対応していることを確認")
                  }
                  onPress={() => setReviewed(!reviewed)}
                />
              )}
            {stage === "confirm" && selected && (
              <View style={ui.card}>
                <Text style={ui.note}>{t("表現のポイント")}</Text>
                <Text style={ui.text}>{selected.explanation}</Text>
                {selectedInsight(selected, en.trim()) && (
                  <>
                    <Text style={ui.note}>{t("コアイメージ")}</Text>
                    <Text style={ui.text}>{selected.insight?.coreImage}</Text>
                    <Text style={ui.note}>{t("学習する表現")}</Text>
                    <Text style={ui.text}>
                      {selected.insight?.keyExpression}
                    </Text>
                  </>
                )}
              </View>
            )}
          </ScrollView>
          <Notice message={t(error)} />
          <Button
            label={
              stage === "input"
                ? manual
                  ? t("日英ペアを確認")
                  : t(registrationActionLabel(input,language))
                : manual
                  ? t("保存する")
                  : t("保存して教材を準備")
            }
            loading={!!busy}
            disabled={
              !lib.canWrite ||
              (!manual && quota === 0) ||
              (manual && (!jp.trim() || !en.trim()))
            }
            onPress={() => {
              void (stage === "input" ? prepare() : save());
            }}
          />
          <View style={ui.row}>
            <LinkButton
              label={
                stage === "confirm" && options.length > 1
                  ? t("別の表現・登録設定")
                  : t("登録方法・場面")
              }
              disabled={!!busy}
              onPress={() => setDetails(true)}
            />
            {stage === "confirm" && (
              <LinkButton
                label={t("入力を編集")}
                disabled={!!busy}
                onPress={() => setStage("input")}
              />
            )}
          </View>
        </>
      )}
      <Sheet
        visible={details}
        title={t("登録設定")}
        onClose={() => setDetails(false)}
      >
        {!manual && (
          <>
            <Text style={ui.note}>{t("入力の言語")}</Text>
            {(["auto", "ja", "en"] as const).map((value) => (
              <Button
                key={value}
                quiet
                label={
                  { auto: t("自動判定"), ja: t("日本語"), en: t("英語") }[value] +
                  (language === value ? " ✓" : "")
                }
                disabled={!!busy}
                onPress={() => {
                  setLanguage(value);
                  setStage("input");
                  changed();
                }}
              />
            ))}
          </>
        )}
        <Text style={ui.note}>
          {lib.demo
            ? t("デモはこの端末だけに保存されます。AI生成はログイン後に利用できます。")
            : quota === null
              ? t("AI利用枠を確認中")
              : `${quota} generations left`}
        </Text>
        <Button
          quiet
          label={manual ? t("手動登録 ✓") : t("手動登録にする")}
          disabled={!!busy}
          onPress={() => {
            setManual(true);
            setStage("input");
            changed();
            setDetails(false);
          }}
        />
        {!lib.demo && (
          <Button
            quiet
            label={!manual ? t("AIで教材を作る ✓") : t("AIで教材を作る")}
            disabled={!!busy}
            onPress={() => {
              setManual(false);
              setStage("input");
              changed();
              setDetails(false);
            }}
          />
        )}
        <Field
          label={t("使う場面（任意）")}
          value={context}
          maxLength={2000}
          editable={!busy}
          onChangeText={(value) => {
            setContext(value);
            changed();
          }}
        />
        {stage === "confirm" &&
          options.map((option, index) => (
            <Button
              key={index}
              quiet
              label={option.english}
              disabled={!!busy}
              onPress={() => {
                setEn(option.english);
                setSelected(option);
                changed();
                setDetails(false);
              }}
            />
          ))}
      </Sheet>
    </View>
  );
}
