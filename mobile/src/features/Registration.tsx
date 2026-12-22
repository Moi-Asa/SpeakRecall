import {GlassButton} from '../components/GlassButton';
import {AmbientResponse,MotionText} from '../components/MotionText';
import {ChatGptButton} from '../components/ChatGptButton';
import {ContextHint} from '../components/ContextHint';
import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useRef, useState } from "react";
import { Keyboard, Pressable, ScrollView, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import { detectLanguage,englishInput,registrationPlan,registrationActionLabel,wordInput } from "../../../shared/domain/registrationLanguage";
import { setCardInput, type ParaphraseSet } from "../../../shared/domain/paraphraseSet";
import type { InputLanguage,ParaphraseLevel,PromptLanguage } from "../../../shared/domain/registrationLanguage";
import { paraphraseLevels } from "../../../shared/domain/registrationLanguage";
import { selectedInsight } from "../../../shared/domain/expressionInsight";
import type { ExpressionOption } from "../../../shared/domain/apiTypes";
import { useLibrary } from "../lib/library";
import { demoSuggestion } from "../lib/demo";
import { spentQuota } from "../../../shared/aiQuota";
import { QuotaNote } from "../components/QuotaNote";
import { ThinkingCapsule, useThinking } from "../components/Thinking";
import { Segmented } from "../components/Segmented";
import { MenuChoice } from "../components/MenuChoice";
import { Button, Field, LinkButton, Notice, Sheet, ui } from "../components/ui";
import { GuideRing } from "../components/GuideRing";
import { openPro, suggestPro } from "../lib/proEntry";
import { store } from "../lib/store";

export default function Registration() {
 useUiLanguage();
  const lib = useLibrary(),
    [language, setLanguage] = useState<InputLanguage>("auto"),
    // English input still makes a Japanese question by default; English and paraphrase are chosen per card.
    [promptLanguage, setPromptLanguage] = useState<PromptLanguage>("ja"),
    [cardLanguage, setCardLanguage] = useState<PromptLanguage>("ja"),
    [level, setLevel] = useState<ParaphraseLevel>("b1"),
    [cardLevel, setCardLevel] = useState<ParaphraseLevel>("b1"),
    [input, setInput] = useState(""),
    [context, setContext] = useState(""),
    [jp, setJp] = useState(""),
    [en, setEn] = useState(""),
    [manual, setManual] = useState(false),
    [savedStatus, setSavedStatus] = useState(""),
    [stage, setStage] = useState<"input" | "confirm" | "saved">("input"),
    [options, setOptions] = useState<ExpressionOption[]>([]),
    [selected, setSelected] = useState<ExpressionOption>(),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [upgrade, setUpgrade] = useState(false),
    [details, setDetails] = useState(false),
    [reviewed, setReviewed] = useState(false),
    // Paraphrase set: upgrade candidates for a plain word; each chosen word is saved as its own card.
    [set, setSet] = useState<ParaphraseSet>(),
    [chosen, setChosen] = useState<string[]>([]);
  const operation = useRef(false),
    id = useRef(Crypto.randomUUID()),
    origin = useRef(""),
    fromEnglish = useRef(false),
    setIds = useRef(new Map<string, string>());
  // The demo shows the AI flow with one fixed sample; nothing is sent or generated.
  const sample = lib.demo && !manual,
    aiInput = sample ? demoSuggestion.japanese : input;
  const quota = lib.usage
    ? Math.max(0, lib.usage.limit - lib.usage.used)
    : null;
  const spent = lib.demo || manual ? null : spentQuota(lib.usage),
    offerManual = !!spent && stage === "input";
  // Only the AI suggestion. Checking a manual pair and saving are not AI.
  // The question-language choice applies only when AI makes a question from English input.
  const canChooseQuestion = !manual && !sample && englishInput(aiInput, language),
    english = !manual && cardLanguage !== "ja";
  const asking = busy === "prepare" && !manual && !sample,
    thinking = useThinking(asking);
  async function run(name: string, task: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true;
    setBusy(name);
    setError("");
    setUpgrade(false);
    Keyboard.dismiss();
    try {
      await task();
    } catch (cause) {
      setUpgrade(suggestPro(cause, lib.usage));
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
    setIds.current.clear();
    setReviewed(false);
  }
  // Keeps what was typed when AI creation is unavailable.
  function useManual() {
    const text = input.trim(),
      english = (language === "auto" ? detectLanguage(text).language : language) === "en";
    if (!jp && !en && text.length <= (english ? 2000 : 1000)) {
      if (english) setEn(text);
      else setJp(text);
    }
    setManual(true);
    setError("");
    changed();
  }
  function reset() {
    setInput("");
    setJp("");
    setEn("");
    setContext("");
    setOptions([]);
    setSelected(undefined);
    setCardLanguage("ja");
    setSet(undefined);
    setChosen([]);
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
      if (sample) {
        fromEnglish.current = false;
        setJp(demoSuggestion.japanese);
        setEn(demoSuggestion.main.english);
        setOptions([demoSuggestion.main, ...demoSuggestion.alternatives]);
        setSelected(demoSuggestion.main);
        setStage("confirm");
        return;
      }
      const plan = registrationPlan(input, language);
      const next = plan.operation === "reverse" ? promptLanguage : "ja";
      setCardLanguage(next);
      setCardLevel(level);
      setSet(undefined);
      fromEnglish.current = plan.fromEnglish;
      origin.current = plan.english;
      setReviewed(false);
      if (plan.operation === "confirm") {
        setJp(plan.japanese);
        setEn(plan.english);
        setOptions([]);
        setSelected(undefined);
      } else if (plan.operation === "reverse" && next === "paraphrase" && wordInput(plan.english, language)) {
        const result = await lib.api.paraphraseSet(plan.english, context, id.current, level);
        setSet(result);
        setChosen([result.options[0].word]);
        setJp("");
        setEn(plan.english);
        setOptions([]);
        setSelected(undefined);
      } else if (plan.operation === "reverse" && next !== "ja") {
        const result = await lib.api.englishPrompt(
          plan.english,
          context,
          id.current,
          undefined,
          next === "paraphrase" ? level : undefined,
        );
        setJp(result.prompt);
        setEn(plan.english);
        setOptions([]);
        setSelected({ english: plan.english, explanation: result.explanation });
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
      if (set && !manual) {
        if (!chosen.length) throw Error("覚える語を選んでください。");
        if (quota !== null && chosen.length > quota) throw Error("AI枠が足りません。選ぶ語を減らしてください。");
        let status = "";
        for (const option of set.options.filter((item) => chosen.includes(item.word))) {
          // One id per word keeps a retried save from creating the same card twice.
          if (!setIds.current.has(option.word)) setIds.current.set(option.word, Crypto.randomUUID());
          const card = await lib.queue({
            ...setCardInput(set, option),
            context: context.trim(),
            generationId: setIds.current.get(option.word)!,
            promptLanguage: "paraphrase",
            paraphraseLevel: cardLevel,
          });
          status = card.materialStatus ?? status;
        }
        setJp(`${set.base} → ${chosen.join(" / ")}`);
        setEn("");
        setSavedStatus(status);
        setStage("saved");
        return;
      }
      const japanese = jp.trim(),
        english = en.trim();
      if (!japanese || !english)
        throw Error(cardLanguage === "paraphrase" && !manual ? "言い換えの問題を入力してください。" : cardLanguage === "en" && !manual ? "英語の設問を入力してください。" : "日本語と英語を入力してください。");
      if (japanese.length > 1000 || english.length > 2000)
        throw Error("日本語は1000文字、英語は2000文字以内で入力してください。");
      if (
        !manual &&
        fromEnglish.current &&
        english !== origin.current &&
        !reviewed
      )
        throw Error("変更した英語と日本語の対応を確認してください。");
      if (manual || sample)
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
          promptLanguage: cardLanguage,
          ...(cardLanguage === "paraphrase" ? { paraphraseLevel: cardLevel } : {}),
        });
        setSavedStatus(card.materialStatus ?? "");
      }
      setStage("saved");
    });
  }
  return (
    <View style={ui.page}>
      <View style={[ui.row,{justifyContent:"space-between",flexWrap:"wrap"}]}>
        <Text accessibilityRole="header" style={ui.title}>{t("フレーズ追加")}</Text>
        {stage !== "confirm" && <View><ChatGptButton /><GuideRing id="chatgpt" /></View>}
      </View>
      {stage === "saved" ? (
        <>
          <AmbientResponse signal={1}/><MotionText live><Text style={ui.text}>{t("保存しました")}</Text></MotionText><ContextHint id="generation" enabled={!manual&&!sample}/>
          <Text style={ui.text}>{jp}</Text>
          <Text style={ui.text}>{en}</Text>
          <Text style={ui.note}>
            {manual || sample
              ? t("「復習」から声に出して練習できます。")
              : savedStatus === "failed"
                ? t("フレーズは保存済みですが、教材を準備できませんでした。「フレーズ一覧」から再試行できます。")
                : savedStatus === "ready"
                  ? t("教材の準備ができています。「復習」から練習できます。")
                  : t("教材はバックグラウンドで準備します。元のフレーズはすぐに練習できます。")}
          </Text>
          <Button label={t("別のフレーズを追加")} onPress={reset} />
        </>
      ) : (
        <>
          {stage === "input" && (
            <View>
            <Segmented
              label={t("登録方法")}
              value={manual ? "manual" : "ai"}
              options={[
                { value: "ai", label: t("AIで作成") },
                { value: "manual", label: t("手動で登録") },
              ]}
              disabled={!!busy}
              onChange={(value) => {
                setManual(value === "manual");
                setError("");
                changed();
              }}
            />
            <GuideRing id="mode" /></View>
          )}
          {spent && <QuotaNote quota={spent} />}
          {spent && store.available && lib.usage?.plan !== 'pro' && <LinkButton label={t("Proにする")} onPress={openPro} />}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={ui.scroll}
          >
            {manual && (
              <Text style={ui.note}>
                {lib.demo
                  ? t("日本語と英語を入力してください。")
                  : t("日本語と英語を入力してください。")}
              </Text>
            )}
            {stage === "input" && !manual ? (
              <Field
                mark={<GuideRing id="input" inset={0} radius={12} />}
                label={t("覚えたいフレーズ · 日本語 / 英語")}
                placeholder="結局行かなかった"
                value={aiInput}
                maxLength={2000}
                editable={!busy && !sample}
                onChangeText={(value) => {
                  setInput(value);
                  changed();
                }}
              />
            ) : set && !manual ? (
              <View accessibilityLabel={t("{base} の言い換え", { base: set.base })} style={{ gap: 8 }}>
                <Text style={ui.note}>{t("{base} の言い換え", { base: set.base })}</Text>
                {set.options.map((option) => {
                  const on = chosen.includes(option.word);
                  return (
                    <Pressable
                      key={option.word}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on, disabled: !!busy }}
                      disabled={!!busy}
                      onPress={() => setChosen((list) => (on ? list.filter((w) => w !== option.word) : [...list, option.word]))}
                      style={[ui.card, { flexDirection: "row", gap: 12, alignItems: "flex-start", opacity: on ? 1 : 0.7 }]}
                    >
                      <Text style={[ui.text, { fontWeight: "700" }]}>{on ? "✓" : "○"}</Text>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[ui.text, { fontWeight: "700" }]}>{option.word}</Text>
                        <Text style={ui.note}>{option.nuance}</Text>
                        <Text style={ui.note}>{option.example}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <>
                <Field
                  label={cardLanguage === "paraphrase" && !manual ? t("言い換えの問題") : english ? t("英語の設問") : t("日本語")}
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
            {stage === "input" && canChooseQuestion && (
              // One row: question type, plus a compact level menu only for paraphrase.
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <GuideRing id="kind" inset={0} />
                <View style={{ flex: 1 }}>
                  <Segmented
                    label={t("設問の言語")}
                    value={promptLanguage}
                    options={[
                      { value: "ja", label: t("日本語") },
                      { value: "en", label: t("英語") },
                      { value: "paraphrase", label: t("言い換え") },
                    ]}
                    disabled={!!busy}
                    onChange={(value) => {
                      setPromptLanguage(value);
                      changed();
                    }}
                  />
                </View>
                {promptLanguage === "paraphrase" && (
                  <MenuChoice
                    label={t("言い換えのレベル")}
                    value={level}
                    options={paraphraseLevels.map((item) => ({ value: item.value, label: t(item.label) }))}
                    disabled={!!busy}
                    onChange={(value) => {
                      setLevel(value);
                      changed();
                    }}
                  />
                )}
              </View>
            )}
            {sample && stage === "input" && (
              <Text style={ui.note}>{t("デモの教材は見本です。追加したフレーズにはAI生成を行いません。本番のアカウントやフレーズには影響しません。")}</Text>
            )}
            {stage === "confirm" &&
              !manual &&
              fromEnglish.current &&
              en.trim() !== origin.current && (
                <LinkButton
                  label={
                    reviewed
                      ? t(english ? "✓ 設問との対応を確認済み" : "✓ 日本語との対応を確認済み")
                      : t(english ? "変更した英語と設問の対応を確認" : "日本語と英語の意味が対応していることを確認")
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
          {upgrade && !!error && <LinkButton label={t("Proにする")} onPress={openPro} />}
          {thinking ? <ThinkingCapsule label={t("準備中…")}/> : <View><GlassButton primary
            label={
              offerManual
                ? t("手動で登録")
                : stage === "input"
                ? manual
                  ? t("日英ペアを確認")
                  : canChooseQuestion && promptLanguage === "paraphrase" && wordInput(aiInput, language)
                    ? t("言い換えの候補を作る")
                    : t(registrationActionLabel(aiInput,language,"",canChooseQuestion?promptLanguage:"ja"))
                : manual || sample
                  ? t("保存する")
                  : set
                    ? t("{count}枚を保存して教材を準備", { count: chosen.length })
                    : t("保存して教材を準備")
            }
            loading={!!busy && !asking}
            disabled={
              asking ||
              !lib.canWrite ||
              (!manual && quota === 0 && !offerManual) ||
              (manual && (!jp.trim() || !en.trim()))
            }
            onPress={() => {
              if (offerManual) useManual();
              else void (stage === "input" ? prepare() : save());
            }}
          /><GuideRing id="submit" radius={34} /></View>}
          <View style={ui.row}>
            <LinkButton
              label={
                stage === "confirm" && options.length > 1
                  ? t("別の表現・登録設定")
                  : t("登録設定")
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
      <Sheet dismissible={!busy}
        visible={details}
        title={t("登録設定")}
        onClose={() => setDetails(false)}
      >
        {!manual && (
          <>
            <Text style={ui.note}>{t("入力の言語")}</Text>
            <Segmented
              label={t("入力の言語")}
              value={language}
              options={[
                { value: "auto", label: t("自動判定") },
                { value: "ja", label: t("日本語") },
                { value: "en", label: t("英語") },
              ]}
              disabled={!!busy}
              onChange={(value) => {
                setLanguage(value);
                setStage("input");
                changed();
              }}
            />
          </>
        )}
        <Text style={ui.note}>
          {lib.demo
            ? t("デモはこの端末だけに保存されます。AI生成はログイン後に利用できます。")
            : quota === null
              ? t("AI利用枠を確認中")
              : t("今月あと{count}枚作れます",{count:quota})}
        </Text>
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
