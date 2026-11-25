import {NativeApiError} from '../lib/apiClient';
import {uiText as t,useUiLanguage} from "../lib/uiLanguage";
import { useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform, Text, View } from "react-native";
import {
  AudioQuality,
  IOSOutputFormat,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { File } from "expo-file-system";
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

import {deviceSpeechModule,DeviceSpeechCapture} from '../lib/onDeviceSpeech';

const recording = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
  extension: ".wav",
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 256000,
  ios: {
    extension: ".wav",
    sampleRate: 16000,
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.HIGH,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
};
export default function VoiceAnswer({
  cardId,
  exerciseId,
  demoQuestion,
  disabled,
  onAssessment,
}: {
  cardId: string;
  exerciseId: string;
  demoQuestion?: DemoVoiceQuestion;
  disabled: boolean;
  onAssessment: (result: VoiceAssessment, transcript: string) => void;
}) {
 useUiLanguage();
  const lib = useLibrary(),
    focused = useIsFocused(),
    recorder = useAudioRecorder(recording);
  const recorderState=useAudioRecorderState(recorder,100);
  const lastSound=useRef(0);
  useEffect(()=>{
    if(!capture.current||deviceCapture.current||!recorderState.isRecording)return;
    if((recorderState.metering??-160)>-40)lastSound.current=Date.now();
    else if(lastSound.current&&Date.now()-lastSound.current>=2000)void finish();
  },[recorderState.metering,recorderState.isRecording,recorderState.durationMillis]);
  const owner=lib.owner!,[known]=useState(()=>knownVoiceAccess(owner));
  const [access, setAccess] = useState<VoiceAccess | null>(known?.value??null),
    [phase, setPhase] = useState(known?"idle":"access"),
    [text, setText] = useState(""),
    [liveText,setLiveText]=useState(""),
    [error, setError] = useState(""),
    [denied, setDenied] = useState(false);
  const epoch = useRef(0),
    active = useRef(true),
    locked = useRef(false),
    capture = useRef(false),
    deviceCapture=useRef<DeviceSpeechCapture|null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    request = useRef<AbortController | null>(null),
    file = useRef<string | null>(null),
    id = useRef(Crypto.randomUUID()),
    callbacks = useRef({ recorder });
  callbacks.current = { recorder };
  function discard() {
    if (file.current) {
      try {
        const value = new File(file.current);
        if (value.exists) value.delete();
      } catch {}
      file.current = null;
    }
  }
  async function cancel() {
    epoch.current++;
    pendingAssessment.current=null;
    capture.current = false;
    deviceCapture.current?.cancel();deviceCapture.current=null;
    request.current?.abort();
    if (timer.current) clearTimeout(timer.current);
    try {
      const value = callbacks.current.recorder;
      if (value.isRecording) await value.stop();
      if (value.uri) file.current = value.uri;
    } catch {}
    discard();
    await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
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
      void cancel();
    };
  }, []);
  useEffect(() => {
    if (!focused) void cancel();
  }, [focused]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" || (state !== "active" && capture.current))
        void cancel();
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
      capture.current = false;
      deviceCapture.current?.cancel();deviceCapture.current=null;
      try {
        if (callbacks.current.recorder.isRecording)
          await callbacks.current.recorder.stop();
      } catch {}
      discard();
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if(cause instanceof NativeApiError&&cause.code==='voice_pro_required'){forgetVoiceAccess(owner);void AsyncStorage.removeItem(voiceAccessKey(owner)).catch(()=>{});if(active.current)setAccess(null);}
      if (active.current)
        setError(
          cause instanceof Error ? cause.message : "接続を確認してください。",
        );
    } finally {
      locked.current = false;
      if (active.current) setPhase("idle");
      if(pendingAssessment.current)void evaluatePending();
    }
  }
  function controller() {
    request.current?.abort();
    const value = new AbortController();
    request.current = value;
    return value;
  }
  useEffect(()=>{
    // Never interrupts a recording that started from the remembered answer.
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
  async function finish() {
    if(deviceCapture.current){deviceCapture.current.stop();return;}
    if (!capture.current || locked.current) return;
    capture.current = false;
    if (timer.current) clearTimeout(timer.current);
    await run(async () => {
      const generation = epoch.current;
      setPhase("transcribing");
      if (recorder.isRecording) await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      file.current = recorder.uri;
      if (!file.current)
        throw Error("録音が見つかりません。録音し直してください。");
      try {
        const audio = await new File(file.current).arrayBuffer();
        const value = await (lib.demo ? lib.api.demoTranscribe(id.current,audio,controller().signal) : lib.api.transcribe(
          cardId,
          exerciseId,
          id.current,
          audio,
          controller().signal,
        ));
        if (active.current && generation === epoch.current) {
          setText(value.transcript);
          setLiveText(value.transcript);

          id.current = Crypto.randomUUID();
          await assess(value.transcript,generation);
        }
      } finally {
        discard();
      }
    });
  }
  async function start(cloud=false) {
    await run(async () => {
      const generation = epoch.current;
      // Asked before recording, not after the learner has spoken.
      await aiConsent.require(owner);
      if (!active.current || generation !== epoch.current) return;
      setPhase("starting");
      setText("");
      setLiveText("");

      setDenied(false);
      if (Platform.OS !== "ios")
        throw Error("音声回答はiPhoneで利用してください。");
      if (!access?.enabled || !lib.canAnswer)
        throw Error("音声の利用権限と接続を確認してください。");
      const module=cloud?null:deviceSpeechModule();
      if(module){
        const finishLocal=(value:string)=>{
          if(!active.current||generation!==epoch.current)return;
          deviceCapture.current=null;capture.current=false;setText(value);setLiveText(value);setPhase('idle');id.current=Crypto.randomUUID();
          pendingAssessment.current={answer:value,generation};
          if(!locked.current)void evaluatePending();
        };
        const local=new DeviceSpeechCapture(module,finishLocal,message=>{
          if(!active.current||generation!==epoch.current)return;
          deviceCapture.current=null;capture.current=false;setError(message);setPhase('idle');
        },partial=>{if(active.current&&generation===epoch.current)setLiveText(partial);});
        deviceCapture.current=local;await local.start();
        if(!active.current||generation!==epoch.current){local.cancel();return;}
        capture.current=true;return;
      }
      const permission = await requestRecordingPermissionsAsync();
      if (!active.current || generation !== epoch.current) return;
      if (!permission.granted) {
        setDenied(true);
        throw Error(
          "マイクを利用できません。設定を確認するか通常の復習を利用してください。",
        );
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      file.current = recorder.uri;
      if (!active.current || generation !== epoch.current) {
        await cancel();
        return;
      }
      id.current = Crypto.randomUUID();
      lastSound.current=0;
      recorder.record({ forDuration: 14.5 });
      capture.current = true;
      setPhase("recording");
      timer.current = setTimeout(() => {
        void finish();
      }, 15000);
    });
    if (capture.current) setPhase("recording");
  }
  async function assess(answer:string,generation:number) {
    if(!answer.trim())throw Error("認識した英文がありません。録音し直してください。");
    setPhase("evaluating");
    const value=await (lib.demo&&demoQuestion?lib.api.demoEvaluateVoice(id.current,answer.trim(),demoQuestion,controller().signal):lib.api.evaluateVoice(cardId,exerciseId,id.current,answer.trim(),controller().signal));
    if(active.current&&generation===epoch.current)onAssessment(value,answer);
  }
  const thinking = useThinking(phase === "transcribing" || phase === "evaluating");
  const busy =
      phase === "access" || phase === "starting" || phase === "transcribing" || phase === "evaluating",
    reason =
      access?.reason === "demo"
        ? "デモの利用枠を確認してください。"
        : "音声・AI評価は準備中、または有料の利用権限がありません。通常の復習は続けられます。";
  return (
    <>
      <View style={{ alignItems: "center", gap:4 }}>
        {!!liveText&&<Text style={[ui.note,{fontSize:13,textAlign:'center',maxHeight:60}]} numberOfLines={3} accessibilityLiveRegion="polite">{liveText}</Text>}
        <ControlIcon
          size={72}
          loading={busy}
          busyContent={thinking?<ThinkingDots size={28}/>:undefined}
          disabled={disabled||busy||(phase!=='recording'&&!access?.enabled)}
          active={phase==='recording'}
          name={phase==='recording'?'stop.fill':'mic'}
          fallback={phase==='recording'?'■':'♩'}
          label={t(phase==='recording'?'録音を停止':'録音を開始')}
          onPress={() => {
            if(disabled||busy)return;
            if(phase==='recording')void finish();else void start();
          }}
        />
        <View style={{flexDirection:"row",alignItems:"center",gap:6}}>{phase==="recording"&&<AnimatedSymbol name="mic.fill" size={14} color={colors.active} effect="breathe" fallback={null}/>}{thinking?<ThinkingText style={ui.note}>{t(phase==='transcribing'?'送信・文字起こし中…':'AI評価中…')}</ThinkingText>:<Text style={[ui.note,{flexShrink:1}]} accessibilityLiveRegion="polite">{t(phase==='recording'?'録音中 · 最大15秒':phase==='transcribing'?'送信・文字起こし中…':phase==='evaluating'?'AI評価中…':phase==='access'?'利用権限を確認中…':deviceSpeechModule()?'最大15秒 · 端末内認識':'最大15秒 · 音声はOpenAIへ送信')}</Text>}</View>
        {!busy&&!error&&!access?.enabled&&<Text style={ui.note}>{t(reason)}</Text>}
        {!!text&&!busy&&!!error&&<Button label={t("この英文を評価")} onPress={()=>{void run(()=>assess(text,epoch.current));}}/>}
        <Notice message={error}/>
        {denied&&<LinkButton label={t('マイクの設定を開く')} onPress={()=>{void Linking.openSettings();}}/>}
      </View>
    </>
  );
}
