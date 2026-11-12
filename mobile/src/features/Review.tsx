import {practicePresentation} from '../../../shared/domain/practicePresentation';
import {answerTarget,targetGuide,answerGuide} from '../../../shared/domain/answerTarget';
import {voiceNuance,voiceFeedbackDetails,voiceGradeColor,type VoiceAssessment} from '../../../shared/voice';
import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Crypto from "expo-crypto";
import { extendReviewDeck } from "../lib/reviewDeck";
import VoiceAnswer from "./VoiceAnswer";
import { applyVoiceRating } from "../../../shared/voice";
import {
  createInitialState,
  practiceReducer,
  MAX_ATTEMPTS,
} from "../../../shared/domain/practiceModel";
import type {
  PracticeState,
  BinaryRating,
} from "../../../shared/domain/practiceModel";
import type { StoredPhrase } from "../../../shared/domain/phraseStorage";
import { nativeAttemptRecords } from "../../../shared/domain/nativeHistory";
import { dueCards } from "../../../shared/domain/reviewQueue";
import { reviewSaveFailure } from "../../../shared/domain/reviewSaveFailure";
import {
  getCheckpoint,
  restoreCheckpoint,
  setCheckpoint,
  removeCheckpoint,
} from "../lib/checkpoint";
import { useLibrary } from "../lib/library";
import { Button, LinkButton, Notice, ui, colors } from "../components/ui";

export function Practice({
  card,
  scheduled,
  onDone,
}: {
  card: StoredPhrase;
  scheduled: boolean;
  onDone: () => void;
}) {
 useUiLanguage();
  const library = useLibrary(),
    owner = library.owner!,
    kind = scheduled ? "review" : "individual";
  const [voiceResult,setVoiceResult]=useState<{key:string;result:VoiceAssessment;text:string}|null>(null);
  const [state, setState] = useState<PracticeState | null>(null),
    [busy, setBusy] = useState(true),
    [error, setError] = useState("");
  const sid = useRef(Crypto.randomUUID()),
    locked = useRef(false),
    pending = useRef<PracticeState | null>(null),
    active = useRef(true);
  const cardSnapshot = useRef(card).current,
    callbacks = useRef({ library, onDone });
  callbacks.current = { library, onDone };
  async function persist(next: PracticeState) {
    await setCheckpoint(
      owner,
      kind,
      cardSnapshot,
      scheduled,
      sid.current,
      next,
    );
    await callbacks.current.library.attempts(
      cardSnapshot,
      nativeAttemptRecords(next, sid.current),
      next.phase === "complete",
      scheduled,
    );
    if (!active.current) return;
    pending.current = null;
    setState(next);
    setError("");
    if (next.phase === "complete") {
      await removeCheckpoint(owner, kind).catch(() => {});
      if (active.current) callbacks.current.onDone();
    }
  }
  useEffect(() => {
    active.current = true;
    let alive = true;
    void (async () => {
      try {
        const raw = await getCheckpoint(owner, kind);
        if (!alive) return;
        const restored = restoreCheckpoint(
            raw,
            owner,
            kind,
            [cardSnapshot],
            scheduled,
          ),
          initial =
            restored?.state ??
            createInitialState("flashcard", cardSnapshot, scheduled);
        if (restored) sid.current = restored.sessionId;
        setState(initial);
        if (initial.attempts.length) {
          pending.current = initial;
          await persist(initial);
        }
      } catch (cause) {
        if (alive) setError(reviewSaveFailure(cause).message);
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
      active.current = false;
    };
  }, [owner, card.id, scheduled]);
  async function rate(value: BinaryRating, fromVoice = false) {
    if (locked.current || pending.current || !state || !library.canWrite)
      return;
    locked.current = true;
    setBusy(true);
    setError("");
    const practicedAt = new Date().toISOString();
    const next = fromVoice
      ? applyVoiceRating(state, value, practicedAt)
      : practiceReducer(state, {
          type: "rate",
          value,
          practicedAt,
        });
    pending.current = next;
    try {
      await persist(next);
    } catch (cause) {
      if (active.current) {
        const fail = reviewSaveFailure(cause);
        setError([fail.message, fail.detail].filter(Boolean).join(" "));
      }
    } finally {
      locked.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function retry() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      if (pending.current) await persist(pending.current);
      else {
        const raw = await getCheckpoint(owner, kind),
          restored = restoreCheckpoint(
            raw,
            owner,
            kind,
            [cardSnapshot],
            scheduled,
          );
        const next =
          restored?.state ??
          createInitialState("flashcard", cardSnapshot, scheduled);
        if (restored) sid.current = restored.sessionId;
        setState(next);
        if (next.attempts.length) {
          pending.current = next;
          await persist(next);
        }
        setError("");
      }
    } catch (cause) {
      if (active.current) setError(reviewSaveFailure(cause).message);
    } finally {
      locked.current = false;
      if (active.current) setBusy(false);
    }
  }
  if (!state)
    return (
      <View style={ui.page}>
        {busy && <ActivityIndicator color={colors.text} />}
        <Notice message={t(error)} />
        {Boolean(error) && (
          <Button
            label={t("再読み込み")}
            onPress={() => {
              void retry();
            }}
          />
        )}
      </View>
    );
  const exercise = state.exercise;
  const presentation=practicePresentation(state.kind,exercise,card.context);
  const focus=answerTarget(exercise.reference,state.lesson.manual?undefined:exercise.structure,card.materials?.target_forms,card.materials?.practice_type==='pattern');
  return (
    <View style={ui.page}>
      <Text style={ui.note}>
        {Math.min(state.attempts.length + 1, MAX_ATTEMPTS)} /{" "}
        {state.lesson.manual ? 1 : MAX_ATTEMPTS}
        {scheduled ? "" : t(" · 個別練習")}
      </Text>
      <ScrollView
        contentContainerStyle={styles.question}
        automaticallyAdjustKeyboardInsets
      >
        <Text style={ui.note}>{t("問題")}</Text>
        <Text style={ui.note}>{t(presentation.instruction)}</Text>
        {!!presentation.context&&<Text style={ui.note}>{presentation.context}</Text>}
        {Boolean(exercise.partner) && (
          <>
            <Text style={ui.text}>{exercise.partner}</Text>
          </>
        )}
        <Text accessibilityRole="header" style={styles.prompt}>
          {exercise.prompt}
        </Text>
      </ScrollView>
      {/* Voice assists scheduled Review; the existing binary flow remains available. */}
      {scheduled && state.phase === "prompt" && (
        <VoiceAnswer
          key={state.exercise.id}
          cardId={card.id}
          exerciseId={state.exercise.id}
          demoQuestion={library.demo?{prompt:exercise.prompt,reference:exercise.reference,target:exercise.structure,forms:card.materials?.target_forms??[],practice_type:card.materials?.practice_type??'pattern',context:exercise.context,partner:exercise.partner??''}:undefined}
          disabled={busy || !!pending.current || !library.canWrite}
          onAssessment={(result,text)=>{
            setVoiceResult({key:`${state.attempts.length}-${exercise.id}`,result,text});
            const next=practiceReducer(state,{type:"reveal"});setState(next);
            void setCheckpoint(owner,kind,cardSnapshot,scheduled,sid.current,next).catch(()=>{if(active.current)setError(t("中断位置を端末に保存できません。"));});
          }}
        />
      )}
      {state.phase === "revealed" && (
        <View style={ui.card}>
          {voiceResult?.key===`${state.attempts.length}-${exercise.id}`&&<><Text style={[ui.section,{color:voiceGradeColor(voiceResult.result.label)}]}>AI: {t(voiceResult.result.label)}</Text><Text style={ui.note}>{voiceResult.text}</Text><VoiceFeedback result={voiceResult.result}/></>}
          <Text style={ui.note}>{t("模範英文")}</Text>
          <Text style={ui.text}>{focus.parts.map((part,index)=>part.target?<Text key={index} style={{fontWeight:"700",textDecorationLine:"underline"}}>{part.text}</Text>:part.text)}</Text>
          {focus.label&&<Text style={ui.note}>{t("今回の表現")}: {focus.label}</Text>}
          <Text style={ui.note}>{t(focus.label?targetGuide:answerGuide)}</Text>
        </View>
      )}
      <Notice message={t(error)} />
      {pending.current && Boolean(error) ? (
        <Button
          label={t("履歴の保存を再試行")}
          loading={busy}
          disabled={!library.canWrite}
          onPress={() => {
            void retry();
          }}
        />
      ) : state.phase === "prompt" ? (
        <Button
          label="Show answer"
          disabled={busy || !library.canWrite}
          onPress={() => {
            const next = practiceReducer(state, { type: "reveal" });
            setState(next);
            void setCheckpoint(
              owner,
              kind,
              cardSnapshot,
              scheduled,
              sid.current,
              next,
            ).catch(() => {
              if (active.current) setError(t("中断位置を端末に保存できません。"));
            });
          }}
        />
      ) : state.phase === "revealed" ? (
        <View style={ui.row}>
          <View style={ui.fill}>
            <Button
              label={t("まだ")}
              quiet
              loading={busy}
              disabled={busy || !library.canWrite}
              onPress={() => {
                void rate("not_yet");
              }}
            />
          </View>
          <View style={ui.fill}>
            <Button
              label={t("言えた")}
              loading={busy}
              disabled={busy || !library.canWrite}
              onPress={() => {
                void rate("recalled");
              }}
            />
          </View>
        </View>
      ) : (
        <Text style={ui.text}>{t("保存済み")}</Text>
      )}
      {state.kind !== "original" && (
        <LinkButton
          label={t("別の問題に切り替える")}
          disabled={busy || !!pending.current}
          onPress={() => {
            const next = practiceReducer(state, { type: "change-question" });
            setState(next);
            void setCheckpoint(
              owner,
              kind,
              cardSnapshot,
              scheduled,
              sid.current,
              next,
            ).catch(() => {
              if (active.current) setError(t("中断位置を保存できません。"));
            });
          }}
        />
      )}
    </View>
  );
}
export default function Review({ onAdd }: { onAdd: () => void }) {
 useUiLanguage();
  const library = useLibrary(),
    [ids, setIds] = useState<string[] | null>(null),
    [index, setIndex] = useState(0),
    [error, setError] = useState(""),
    [reload, setReload] = useState(0);
  const latestCards = useRef(library.cards),
    finished = useRef(new Set<string>());
  latestCards.current = library.cards;
  useEffect(() => {
    let active = true;
    void getCheckpoint(library.owner!, "review")
      .then((raw) => {
        if (!active) return;
        const cards = dueCards(latestCards.current),
          resume = restoreCheckpoint(
            raw,
            library.owner!,
            "review",
            latestCards.current,
            true,
          );
        setIds(
          resume
            ? [
                resume.card.id,
                ...cards
                  .filter((c) => c.id !== resume.card.id)
                  .map((c) => c.id),
              ]
            : cards.map((c) => c.id),
        );
      })
      .catch(() => {
        if (active) setError("中断位置を読み込めません。");
      });
    return () => {
      active = false;
    };
  }, [library.owner, reload]);
  useEffect(() => {
    setIds((previous) =>
      previous === null
        ? null
        : extendReviewDeck(previous, library.cards, finished.current),
    );
  }, [library.cards, ids]);
  if (error)
    return (
      <View style={ui.page}>
        <Notice message={t(error)} />
        <Button
          label={t("中断位置を再読み込み")}
          onPress={() => {
            setError("");
            setReload((n) => n + 1);
          }}
        />
      </View>
    );
  if (!ids) return <ActivityIndicator color={colors.text} />;
  const card = ids
    .slice(index)
    .map((id) => library.cards.find((c) => c.id === id))
    .find(Boolean);
  if (!card)
    return (
      <View style={ui.page}>
        <Text style={ui.title}>
          {library.cards.length ? "All done!" : t("最初のフレーズを追加")}
        </Text>
        <Text style={ui.note}>
          {library.cards.length
            ? t("今日の復習は完了です。")
            : t("日本語と英語を保存して、声に出す練習を始めましょう。")}
        </Text>
        <Button label="＋ Add Phrase" onPress={onAdd} />
      </View>
    );
  return (
    <View style={ui.page}>
      <Text style={ui.note}>
        {
          ids
            .slice(index)
            .filter((id) => library.cards.some((c) => c.id === id)).length
        }{" "}
        {ids.slice(index).filter((id) => library.cards.some((c) => c.id === id))
          .length === 1
          ? "phrase left"
          : "phrases left"}
      </Text>
      <Practice
        key={card.id}
        card={card}
        scheduled
        onDone={() => {
          finished.current.add(card.id);
          setIndex(ids.indexOf(card.id) + 1);
        }}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  question: {
    flexGrow: 1,
    justifyContent: "center",
    gap: 12,
    paddingVertical: 16,
  },
  prompt: {
    fontSize: 30,
    lineHeight: 43,
    fontWeight: "600",
    color: colors.text,
  },
});

function VoiceFeedback({result}:{result:VoiceAssessment}){
 const details=voiceFeedbackDetails(result);
 const nuance=voiceNuance(result);
 return details?<View style={{gap:4}}><Text style={ui.note}>{t('違い')}: {details.mistake}</Text><Text style={ui.note}>{t('改善')}: {details.improvement}</Text></View>:nuance?<Text style={ui.note}>{t("ニュアンス")}: {nuance}</Text>:<Text style={ui.note}>{t(result.feedback)}</Text>;
}
