import {ContextHint} from '../components/ContextHint';
import {SymbolView} from 'expo-symbols';
import {AnswerCover,AnswerReveal} from '../components/AnswerCover';
import {Celebration} from '../components/Celebration';
import {PracticeProgress} from '../components/PracticeProgress';
import {MotionText,AmbientResponse} from '../components/MotionText';
import {ReviewRating} from '../components/ReviewRating';
import {practicePresentation} from '../../../shared/domain/practicePresentation';
import {answerTarget,targetGuide,answerGuide} from '../../../shared/domain/answerTarget';
import {voiceNuance,voiceFeedbackDetails,voiceGradeColor,type VoiceAssessment} from '../../../shared/voice';
import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useEffect, useRef, useState } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import * as Crypto from "expo-crypto";
import { extendReviewDeck } from "../lib/reviewDeck";
import { openChatGpt } from "../lib/openChatGpt";
import { samplePhrase, SAMPLE_PHRASE_ID } from "../../../shared/samplePhrase";
import VoiceAnswer from "./VoiceAnswer";
import { applyVoiceRating } from "../../../shared/voice";
import {
  createInitialState,
  practiceReducer,
  expectedQuestions,
} from "../../../shared/domain/practiceModel";
import type {
  PracticeState,
  BinaryRating,
} from "../../../shared/domain/practiceModel";
import type { StoredPhrase } from "../../../shared/domain/phraseStorage";
import { nativeAttemptRecords } from "../../../shared/domain/nativeHistory";
import { dueCards } from "../../../shared/domain/reviewQueue";
import { cardKind, filterKind, kindFilterLabels, type KindFilter } from "../../../shared/phraseLibrary";
import { Segmented } from "../components/Segmented";
import { reviewSaveFailure } from "../../../shared/domain/reviewSaveFailure";
import type { ReviewSaveFailure } from "../../../shared/domain/reviewSaveFailure";
import {
  getCheckpoint,
  restoreCheckpoint,
  setCheckpoint,
  removeCheckpoint,
} from "../lib/checkpoint";
import { useLibrary } from "../lib/library";
import { Button, LinkButton, Notice, ui, colors, LoadingState, typography } from "../components/ui";
import { GuideRing } from "../components/GuideRing";
import { promptScale, answerScale } from "../../../shared/promptFit.ts";

export function Practice({
  card,
  scheduled,
  onDone,
  onSkip,
  onRestart,
}: {
  card: StoredPhrase;
  scheduled: boolean;
  onDone: () => void;
  /** Leaves this phrase without saving, when its history cannot be accepted. */
  onSkip: () => void;
  /** Starts this phrase again with the latest card. */
  onRestart?: () => void;
}) {
 useUiLanguage();
 const {height:viewportHeight}=useWindowDimensions();
  const library = useLibrary(),
    owner = library.owner!,
    kind = scheduled ? "review" : "individual";
  const [showGuide,setShowGuide]=useState(false),[ambient,setAmbient]=useState(0);
  const [voiceResult,setVoiceResult]=useState<{key:string;result:VoiceAssessment;text:string}|null>(null);
  const [state, setState] = useState<PracticeState | null>(null),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [action, setAction] = useState<ReviewSaveFailure["action"]>("retry"),
    [retried, setRetried] = useState(false);
  const sid = useRef(Crypto.randomUUID()),
    locked = useRef(false),
    pending = useRef<PracticeState | null>(null),
    active = useRef(true);
  const [cardSnapshot, setCardSnapshot] = useState(card),
    callbacks = useRef({ library, onDone, onSkip, onRestart });
  callbacks.current = { library, onDone, onSkip, onRestart };
  function fail(cause: unknown) {
    const failure = reviewSaveFailure(cause);
    setAction(failure.action);
    setError([t(failure.message), failure.detail].filter(Boolean).join(" "));
  }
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
        if (alive) fail(cause);
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
      active.current = false;
    };
  }, [owner, card.id, scheduled]);
  // A cached card can be replaced by the server's while its first question waits. Answers to the old one would be refused.
  useEffect(() => {
    if (card === cardSnapshot || !state || state.attempts.length || state.phase !== "prompt" || pending.current) return;
    const changed =
      card.japanese !== cardSnapshot.japanese ||
      card.english !== cardSnapshot.english ||
      (!!cardSnapshot.materials && JSON.stringify(card.materials) !== JSON.stringify(cardSnapshot.materials));
    if (!changed) return;
    sid.current = Crypto.randomUUID();
    setCardSnapshot(card);
    setState(createInitialState("flashcard", card, scheduled));
  }, [card, cardSnapshot, state, scheduled]);
  async function leave(restart: boolean) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    // The saved position would bring the same refusal back next time.
    await removeCheckpoint(owner, kind).catch(() => {});
    pending.current = null;
    if (restart) await callbacks.current.library.refresh();
    else void callbacks.current.library.refresh();
    if (active.current) (restart ? callbacks.current.onRestart : callbacks.current.onSkip)?.();
  }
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
      if (active.current) fail(cause);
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
      if (active.current) {
        fail(cause);
        setRetried(true);
      }
    } finally {
      locked.current = false;
      if (active.current) setBusy(false);
    }
  }
  if (!state)
    return (
      <View style={ui.page}>
        {busy && <LoadingState/>}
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
  const questionKey=`${state.attempts.length}-${exercise.id}`;
  const promptBase=viewportHeight<650?styles.compactPrompt:typography.prompt,referenceBase=viewportHeight<650?styles.compactReference:styles.reference;
  const promptSize=promptScale(exercise.prompt,state.phase==='revealed'),referenceSize=answerScale(exercise.reference);
  return (
    <View style={[ui.page,styles.canvas]}>
      <AmbientResponse signal={ambient}/>
      <View style={ui.row}>
        <PracticeProgress current={state.attempts.length+(state.phase==="complete"?0:1)} total={expectedQuestions(state)}/>
        {!scheduled&&<Text style={ui.note}>{t('個別練習')}</Text>}
      </View>
      <ContextHint id="review" enabled={state.phase==='prompt'}/>
      <View style={{flex:1,minHeight:0}}>
      <ScrollView style={{flex:1,minHeight:0}} contentContainerStyle={[styles.question,viewportHeight<650&&styles.compactQuestion]} automaticallyAdjustKeyboardInsets>
        <MotionText key={questionKey}>
          {!!presentation.context&&<Text style={[styles.context,viewportHeight<650&&styles.compactContext]}>{presentation.context}</Text>}
          {!!exercise.partner&&<Text style={[ui.text,styles.partner]}>{exercise.partner}</Text>}
          <Text accessibilityRole="header" style={[styles.prompt,{fontSize:Math.round(promptBase.fontSize*promptSize),lineHeight:Math.round(promptBase.lineHeight*promptSize)}]}>{exercise.prompt}</Text>
        </MotionText>
        {state.phase==='revealed'&&<AnswerReveal key={`answer-${questionKey}`}>
          <View style={[styles.answer,viewportHeight<650&&styles.compactAnswer]} accessibilityLiveRegion="polite">
            {voiceResult?.key===questionKey&&<View style={{gap:4}}><Text style={[ui.section,{color:voiceGradeColor(voiceResult.result.label)}]}>AI: {t(voiceResult.result.label)}</Text><Text style={ui.note}>{voiceResult.text}</Text><VoiceFeedback result={voiceResult.result}/></View>}
            <Text accessibilityLanguage="en-US" accessibilityLabel={`${t('模範英文')}: ${exercise.reference}`} style={[styles.reference,{fontSize:Math.round(referenceBase.fontSize*referenceSize),lineHeight:Math.round(referenceBase.lineHeight*referenceSize)}]}>{focus.parts.map((part,index)=>part.target?<Text key={index} style={styles.target}>{part.text}</Text>:part.text)}</Text>
            {focus.label&&(viewportHeight>=650||showGuide)&&<View style={styles.chip}><Text accessibilityLabel={`${t('今回の表現')}: ${focus.label}`} style={styles.chipText}>{focus.label}</Text></View>}
          </View>
        </AnswerReveal>}
        {showGuide&&<View style={{gap:8}}>
          <Text style={ui.note}>{t(presentation.instruction)}</Text>
          {state.phase==='revealed'&&<Text style={ui.note}>{t(focus.label?targetGuide:answerGuide)}</Text>}
          {state.phase==='revealed'&&!!exercise.hint&&<Text style={ui.note}>{exercise.hint}</Text>}
          {state.kind!=='original'&&<LinkButton label={t('別の問題に切り替える')} disabled={busy||!!pending.current} onPress={()=>{
            const next=practiceReducer(state,{type:'change-question'});setState(next);setShowGuide(false);
            void setCheckpoint(owner,kind,cardSnapshot,scheduled,sid.current,next).catch(()=>{if(active.current)setError(t('中断位置を保存できません。'))});
          }}/>}
        </View>}
      </ScrollView>
      {scheduled&&<GuideRing id="question" inset={8} radius={24}/>}
      </View>
      <View style={styles.dock}>
        <Notice message={t(error)}/>
        {pending.current&&Boolean(error)?<>
          {action==='retry'?<Button label={t('履歴の保存を再試行')} loading={busy} disabled={!library.canWrite} onPress={()=>{void retry()}}/>:action==='restart'&&onRestart?<Button label={t('最新の教材でやり直す')} loading={busy} onPress={()=>{void leave(true)}}/>:null}
          {action==='restart'&&onRestart||action==='retry'&&(retried||!library.canWrite)?<View style={{alignItems:'center'}}><LinkButton label={t(scheduled?'記録せずに次へ':'記録せずに終える')} disabled={busy} onPress={()=>{void leave(false)}}/></View>:action!=='retry'&&<Button label={t(scheduled?'記録せずに次へ':'記録せずに終える')} loading={busy} onPress={()=>{void leave(false)}}/>}
        </>:state.phase==='prompt'?<>
          {scheduled&&<VoiceAnswer key={questionKey} cardId={card.id} exerciseId={exercise.id}
            demoQuestion={library.demo?{prompt:exercise.prompt,reference:exercise.reference,target:exercise.structure,forms:card.materials?.target_forms??[],practice_type:card.materials?.practice_type??'pattern',context:exercise.context,partner:exercise.partner??''}:undefined}
            disabled={busy||!!pending.current||!library.canAnswer} onAssessment={(result,text)=>{
              setVoiceResult({key:questionKey,result,text});const next=practiceReducer(state,{type:'reveal'});setState(next);
              void setCheckpoint(owner,kind,cardSnapshot,scheduled,sid.current,next).catch(()=>{if(active.current)setError(t('中断位置を端末に保存できません。'))});
            }}/>}
          <AnswerCover label={t('答えを見る')} disabled={busy||!library.canAnswer} onReveal={()=>{
            const next=practiceReducer(state,{type:'reveal'});setState(next);
            void setCheckpoint(owner,kind,cardSnapshot,scheduled,sid.current,next).catch(()=>{if(active.current)setError(t('中断位置を端末に保存できません。'))});
          }}/>
        </>:state.phase==='revealed'?<ReviewRating key={questionKey} disabled={busy||!library.canAnswer||!!pending.current} loading={busy||!library.canWrite} onGood={()=>setAmbient(value=>value+1)} onRate={value=>{void rate(value)}}/>:<Text style={ui.note}>{t('保存済み')}</Text>}
        <View style={{alignItems:'center'}}><LinkButton label={t(showGuide?'ヒントを閉じる':'学習のヒント')} disabled={busy} onPress={()=>setShowGuide(value=>!value)}/></View>
      </View>
    </View>
  );
}
export default function Review({ onAdd }: { onAdd: () => void }) {
 useUiLanguage();
  const viewport = useWindowDimensions();
  const library = useLibrary(),
    [ids, setIds] = useState<string[] | null>(null),
    [index, setIndex] = useState(0),
    [error, setError] = useState(""),
    [reload, setReload] = useState(0),
    [round, setRound] = useState(0),
    [skipped, setSkipped] = useState(0),
    [adding, setAdding] = useState(false),
    [addError, setAddError] = useState(""),
    // Words and phrases share one schedule; this only narrows what this session shows.
    [kind, setKind] = useState<KindFilter>("all");
  const latestCards = useRef(library.cards),
    finished = useRef(new Set<string>());
  latestCards.current = library.cards;
  useEffect(() => {
    let active = true;
    void getCheckpoint(library.owner!, "review")
      .then((raw) => {
        if (!active) return;
        const cards = dueCards(filterKind(latestCards.current, kind)),
          resume = restoreCheckpoint(
            raw,
            library.owner!,
            "review",
            latestCards.current,
            true,
          );
        setIndex(0);
        setIds(
          resume && (kind === "all" || cardKind(resume.card) === kind)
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
  }, [library.owner, reload, kind]);
  useEffect(() => {
    setIds((previous) =>
      previous === null
        ? null
        : extendReviewDeck(previous, filterKind(library.cards, kind), finished.current),
    );
  }, [library.cards, ids, kind]);
  async function addSample() {
    if (adding) return;
    setAdding(true);
    setAddError("");
    try {
      await library.create(samplePhrase, SAMPLE_PHRASE_ID);
    } catch {
      setAddError("見本を追加できませんでした。接続を確認してお試しください。");
    } finally {
      setAdding(false);
    }
  }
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
  if (!ids) return <LoadingState/>;
  const card = ids
    .slice(index)
    .map((id) => library.cards.find((c) => c.id === id))
    .find(Boolean);
  const waiting = dueCards(library.cards).filter((c) => !finished.current.has(c.id)),
    words = waiting.filter((c) => cardKind(c) === "word").length,
    mixed = words > 0 && words < waiting.length;
  if (!card && library.cards.length)
    return (
      <View style={ui.page}>
        <ScrollView style={ui.fill} contentContainerStyle={[styles.done,viewport.width>viewport.height&&styles.doneWide]}>
          {(!skipped||finished.current.size>0)&&<Celebration size={Math.min(viewport.width-40,viewport.width>viewport.height?Math.max(96,viewport.height-270):viewport.height*.42,360)} burst={finished.current.size>0}/>}
          <View style={styles.doneText}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={styles.doneTitle}>{skipped&&!finished.current.size?t("復習を記録できませんでした"):t("復習完了")}</Text>
            <Text style={[ui.text,styles.doneNote]}>{skipped?t("記録できなかったフレーズが{count}件あります。",{count:skipped}):t("今日の復習は完了です。")}</Text>
          </View>
        </ScrollView>
        <View style={styles.doneActions}>
          {(!skipped||finished.current.size>0)&&<Button label={t("ChatGPTで話す")} onPress={()=>{void openChatGpt();}}/>}
          {kind !== "all" && waiting.length > 0 && <Button label={t("残り{count}件を復習",{count:waiting.length})} onPress={() => setKind("all")} />}
          <Button quiet={!skipped||finished.current.size>0} label={t("＋ フレーズ追加")} onPress={onAdd} />
        </View>
      </View>
    );
  if (!card)
    return (
      <View style={ui.page}>
        <ScrollView style={ui.fill} contentContainerStyle={styles.first}>
        <Text accessibilityRole="header" style={ui.title}>
          {t("最初のフレーズを追加")}
        </Text>
        <Text style={ui.note}>
          {t("日本語と英語を保存して、声に出す練習を始めましょう。")}
        </Text>
        <View style={styles.sample}>
          <Text style={ui.note}>{t("見本")}</Text>
          <Text style={styles.samplePhrase}>{samplePhrase.japanese}</Text>
        </View>
        </ScrollView>
        <ContextHint id="navigation" enabled/>
        <Notice message={t(addError)} />
        <View style={styles.doneActions}>
          <View><Button label={t("見本で始める")} loading={adding} disabled={!library.canWrite} onPress={()=>{void addSample();}} /><GuideRing id="sample" /></View>
          <Button quiet label={t("＋ フレーズ追加")} disabled={adding} onPress={onAdd} />
        </View>
      </View>
    );
  const remaining = ids.slice(index).filter((id) => library.cards.some((c) => c.id === id)).length;
  return (
    <View style={[ui.page,{gap:4}]}>
      {(mixed || kind !== "all") && (
        <Segmented
          label={t("復習する種類")}
          value={kind}
          options={(["all", "word", "phrase"] as KindFilter[]).map((value) => ({
            value,
            label: `${t(kindFilterLabels[value])} ${value === "all" ? waiting.length : value === "word" ? words : waiting.length - words}`,
          }))}
          onChange={setKind}
        />
      )}
      <View accessible accessibilityLabel={t("残り{count}フレーズ",{count:remaining})} style={styles.remaining}>
        {Platform.OS==="ios"?<SymbolView name="rectangle.stack" size={15} tintColor={colors.muted}/>:<Text style={ui.note}>▤</Text>}
        <Text style={[ui.note,{fontVariant:["tabular-nums"]}]}>{remaining}</Text>
      </View>
      <Practice
        key={`${card.id}:${round}`}
        card={card}
        scheduled
        onRestart={() => setRound((n) => n + 1)}
        onSkip={() => {
          setSkipped((n) => n + 1);
          setIndex(ids.indexOf(card.id) + 1);
        }}
        onDone={() => {
          finished.current.add(card.id);
          setIndex(ids.indexOf(card.id) + 1);
        }}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  doneActions:{gap:10},first:{flexGrow:1,gap:16},sample:{flexGrow:1,justifyContent:"center",gap:8},samplePhrase:{...typography.title,fontWeight:"700",color:colors.text},done:{flexGrow:1,alignItems:'center',justifyContent:'center',gap:16},doneWide:{flexDirection:'row',gap:32},doneText:{alignItems:'center',gap:8,flexShrink:1},
  doneTitle:{fontSize:56,lineHeight:64,fontWeight:'800',letterSpacing:-2,textAlign:'center',color:colors.text},doneNote:{textAlign:'center',color:colors.muted},
  canvas:{backgroundColor:colors.background,gap:8},
  dock:{gap:8},context:{...typography.label,color:colors.muted,marginBottom:12},partner:{marginBottom:16},
  answer:{gap:8,paddingTop:24},reference:{fontSize:27,lineHeight:36,color:colors.text},target:{fontWeight:'800',textDecorationLine:'underline'},
  chip:{alignSelf:'flex-start',borderRadius:999,borderWidth:1,borderColor:colors.controlBorder,paddingHorizontal:12,paddingVertical:5},chipText:{...typography.label,color:colors.text},
  remaining:{flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:6},
  compactQuestion:{paddingVertical:4,gap:6},
  compactContext:{fontSize:12,lineHeight:18,marginBottom:4},compactAnswer:{paddingTop:12,gap:6},compactReference:{fontSize:20,lineHeight:27},
  compactPrompt:{fontSize:26,lineHeight:34},
  question: {
    flexGrow: 1,
    justifyContent: "center",
    gap: 12,
    paddingVertical: 16,
  },
  prompt: {
    ...typography.prompt,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: colors.text,
  },
});

function VoiceFeedback({result}:{result:VoiceAssessment}){
 const details=voiceFeedbackDetails(result);
 const nuance=voiceNuance(result);
 return details?<View style={{gap:4}}><Text style={ui.note}>{t('違い')}: {details.mistake}</Text><Text style={ui.note}>{t('改善')}: {details.improvement}</Text></View>:nuance?<Text style={ui.note}>{t("ニュアンス")}: {nuance}</Text>:<Text style={ui.note}>{t(result.feedback)}</Text>;
}
