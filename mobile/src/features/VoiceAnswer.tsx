import {NativeApiError} from '../lib/apiClient';
import { GuideRing } from "../components/GuideRing";
import {openPro,suggestPro} from '../lib/proEntry';
import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useEffect, useRef, useState } from "react";
import { AppState, Linking, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import { useIsFocused } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {forgetVoiceAccess,knownVoiceAccess,rememberVoiceAccess,savedVoiceAccess,voiceAccessKey} from "../../../shared/voiceAccessCache";
import { useLibrary } from "../lib/library";
import { aiConsent } from "../lib/aiConsent";
import { Button, LinkButton, Notice, ui, colors } from "../components/ui";
import { ControlIcon } from "../components/ControlIcon";
import { AnimatedSymbol } from "../components/AnimatedSymbol";
import { ThinkingDots, ThinkingText, useThinking } from "../components/Thinking";
import type { VoiceAccess, VoiceAssessment, DemoVoiceQuestion } from "../../../shared/voice";
import {deviceSpeechModule,DeviceSpeechCapture,SPEECH_PERMISSION} from '../lib/onDeviceSpeech';

type Props = {
  cardId: string;
  exerciseId: string;
  demoQuestion?: DemoVoiceQuestion;
  disabled: boolean;
  onAssessment: (result: VoiceAssessment, transcript: string) => void;
};
/** Speech is recognised on the device. Only the recognised English is sent, never the voice. */
export default function VoiceAnswer(props: Props) {
  useUiLanguage();
  const [module] = useState(deviceSpeechModule);
  if (!module)
    return <Text style={[ui.note,{textAlign:'center'}]}>{t("この端末では音声認識を使えません。声に出して、自分で評価してください。")}</Text>;
  return <View><DeviceVoiceAnswer {...props} module={module} /><GuideRing id="voice" radius={24} /></View>;
}
function DeviceVoiceAnswer({
  cardId,
  exerciseId,
  demoQuestion,
  disabled,
  onAssessment,
  module,
}: Props & { module: NonNullable<ReturnType<typeof deviceSpeechModule>> }) {
  const lib = useLibrary(),
    focused = useIsFocused();
  const owner=lib.owner!,[known]=useState(()=>knownVoiceAccess(owner));
  const [access, setAccess] = useState<VoiceAccess | null>(known?.value??null),
    [phase, setPhase] = useState<"access"|"idle"|"starting"|"recording"|"evaluating">(known?"idle":"access"),
    [text, setText] = useState(""),
    [liveText,setLiveText]=useState(""),
    [error, setError] = useState(""),
    [upgrade, setUpgrade] = useState(false);
  const epoch = useRef(0),
    active = useRef(true),
    locked = useRef(false),
    capture = useRef<DeviceSpeechCapture | null>(null),
    request = useRef<AbortController | null>(null),
    id = useRef(Crypto.randomUUID());
  function cancel() {
    epoch.current++;
    pendingAssessment.current=null;
    capture.current?.cancel();
    capture.current = null;
    request.current?.abort();
    if (active.current) {
      setText("");
      setLiveText("");
      setPhase("idle");
    }
  }
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      cancel();
    };
  }, []);
  useEffect(() => {
    if (!focused) cancel();
  }, [focused]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" || (state !== "active" && capture.current))
        cancel();
    });
    return () => sub.remove();
  }, []);
  const pendingAssessment=useRef<{answer:string;generation:number}|null>(null);
  async function evaluatePending(){const pending=pendingAssessment.current;pendingAssessment.current=null;if(pending&&active.current&&pending.generation===epoch.current)await run(()=>assess(pending.answer,pending.generation));}
  async function run(task: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setError("");
    try {
      await task();
    } catch (cause) {
      if(cause instanceof NativeApiError&&['voice_provider_failed','voice_provider_auth','voice_provider_limit','voice_request_used'].includes(cause.code??''))id.current=Crypto.randomUUID();
      capture.current?.cancel();capture.current=null;
      if(active.current)setUpgrade(suggestPro(cause,lib.usage));
      if(cause instanceof NativeApiError&&cause.code==='voice_pro_required'){forgetVoiceAccess(owner);void AsyncStorage.removeItem(voiceAccessKey(owner)).catch(()=>{});if(active.current)setAccess(null);}
      if (active.current)
        setError(
          cause instanceof Error ? cause.message : "接続を確認してください。",
        );
    } finally {
      locked.current = false;
      if (active.current) setPhase(capture.current ? "recording" : "idle");
      if(pendingAssessment.current)void evaluatePending();
    }
  }
  useEffect(()=>{
    // Never interrupts an answer that started from the remembered result.
    const value=new AbortController(),checked=()=>setPhase(current=>current==='access'?'idle':current);
    let alive=true,shown=Boolean(knownVoiceAccess(owner)),answered=false;
    if(knownVoiceAccess(owner)?.fresh)return;
    if(!shown&&!lib.demo)void AsyncStorage.getItem(voiceAccessKey(owner)).then(raw=>{
      const saved=savedVoiceAccess(owner,raw);
      if(alive&&saved&&!answered){shown=true;setAccess(saved);checked();}
    }).catch(()=>{});
    void (lib.demo?lib.api.demoVoiceAccess(value.signal):lib.api.voiceAccess(value.signal)).then(result=>{
      if(!alive)return;
      answered=true;const raw=rememberVoiceAccess(owner,result);
      if(raw&&!lib.demo)void AsyncStorage.setItem(voiceAccessKey(owner),raw).catch(()=>{});
      setAccess(result);checked();
    }).catch(()=>{if(alive&&!shown){answered=true;setAccess(null);checked();setError('音声の利用権限を確認できません。通常の復習は続けられます。');}});
    return()=>{alive=false;value.abort();};
  },[lib.api,lib.demo,owner,cardId,exerciseId]);
  /** Discards what was heard and listens again, before anything is sent. */
  async function restart() {
    if (phase !== "recording") return;
    cancel();
    setError("");
    // Lets the recognizer close the previous session first.
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (active.current) await start();
  }
  async function start() {
    await run(async () => {
      const generation = epoch.current;
      // Asked before listening, not after the learner has spoken.
      await aiConsent.require(owner);
      if (!active.current || generation !== epoch.current) return;
      setPhase("starting");
      setText("");
      setLiveText("");
      if (!access?.enabled || !lib.canAnswer)
        throw Error("音声の利用権限と接続を確認してください。");
      const finish=(value:string)=>{
        if(!active.current||generation!==epoch.current)return;
        capture.current=null;setText(value);setLiveText(value);setPhase('idle');id.current=Crypto.randomUUID();
        pendingAssessment.current={answer:value,generation};
        if(!locked.current)void evaluatePending();
      };
      const local=new DeviceSpeechCapture(module,finish,message=>{
        if(!active.current||generation!==epoch.current)return;
        capture.current=null;setError(message);setPhase('idle');
      },partial=>{if(active.current&&generation===epoch.current)setLiveText(partial);});
      capture.current=local;
      await local.start();
      if(!active.current||generation!==epoch.current)local.cancel();
    });
  }
  async function assess(answer:string,generation:number) {
    if(!answer.trim())throw Error("認識した英文がありません。もう一度お試しください。");
    setPhase("evaluating");
    request.current?.abort();
    const controller=new AbortController();request.current=controller;
    const value=await (lib.demo&&demoQuestion?lib.api.demoEvaluateVoice(id.current,answer.trim(),demoQuestion,controller.signal):lib.api.evaluateVoice(cardId,exerciseId,id.current,answer.trim(),controller.signal));
    if(active.current&&generation===epoch.current)onAssessment(value,answer);
  }
  const thinking = useThinking(phase === "evaluating"),
    busy = phase === "access" || phase === "starting" || phase === "evaluating";
  return (
    <View style={{ alignItems: "center", gap:4 }}>
      {!!liveText&&<Text style={[ui.note,{fontSize:13,textAlign:'center',maxHeight:60}]} numberOfLines={3} accessibilityLiveRegion="polite">{liveText}</Text>}
      <View style={{flexDirection:"row",alignItems:"center",gap:20}}>
      {/* Same width on both sides keeps the microphone centred. */}
      <View style={{width:44}}>{phase==='recording'&&<ControlIcon name="arrow.counterclockwise" fallback="↺" label={t("言い直す")} onPress={()=>{void restart();}}/>}</View>
      <ControlIcon
        size={72}
        loading={busy}
        busyContent={thinking?<ThinkingDots size={28}/>:undefined}
        disabled={disabled||busy||(phase!=='recording'&&!access?.enabled)}
        active={phase==='recording'}
        name={phase==='recording'?'stop.fill':'mic'}
        fallback={phase==='recording'?'■':'♩'}
        label={t(phase==='recording'?'音声入力を止める':'音声で答える')}
        onPress={() => {
          if(disabled||busy)return;
          if(phase==='recording')capture.current?.stop();else void start();
        }}
      />
      <View style={{width:44}}/>
      </View>
      <View style={{flexDirection:"row",alignItems:"center",gap:6}}>{phase==="recording"&&<AnimatedSymbol name="mic.fill" size={14} color={colors.active} effect="breathe" fallback={null}/>}{thinking?<ThinkingText style={ui.note}>{t('AI評価中…')}</ThinkingText>:<Text style={[ui.note,{flexShrink:1}]} accessibilityLiveRegion="polite">{t(phase==='recording'?'聞き取り中 · 最大15秒':phase==='evaluating'?'AI評価中…':phase==='access'?'利用権限を確認中…':'最大15秒 · 端末内認識')}</Text>}</View>
      {!busy&&!error&&!access?.enabled&&<Text style={ui.note}>{t("音声・AI評価は今は使えません。通常の復習は続けられます。")}</Text>}
      {!!text&&!busy&&!!error&&<><Button label={t("この英文を評価")} onPress={()=>{void run(()=>assess(text,epoch.current));}}/><LinkButton label={t("言い直す")} onPress={()=>{setError("");void start();}}/></>}
      <Notice message={t(error)}/>
      {upgrade&&!!error&&<LinkButton label={t('Proにする')} onPress={openPro}/>}
      {error===SPEECH_PERMISSION&&<LinkButton label={t('マイクの設定を開く')} onPress={()=>{void Linking.openSettings();}}/>}
    </View>
  );
}
