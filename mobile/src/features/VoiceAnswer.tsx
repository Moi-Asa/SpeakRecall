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
import { useLibrary } from "../lib/library";
import { Button, Field, LinkButton, Notice, Sheet, ui } from "../components/ui";
import { ControlIcon } from "../components/ControlIcon";
import type { BinaryRating } from "../../../shared/domain/practiceModel";
import type { VoiceAccess, VoiceAssessment, DemoVoiceQuestion } from "../../../shared/voice";
import { voiceGradeColor } from "../../../shared/voice";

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
  onRate,
}: {
  cardId: string;
  exerciseId: string;
  demoQuestion?: DemoVoiceQuestion;
  disabled: boolean;
  onRate: (rating: BinaryRating) => void;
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
  const [access, setAccess] = useState<VoiceAccess | null>(null),
    [open, setOpen] = useState(false),
    [phase, setPhase] = useState("access"),
    [text, setText] = useState(""),
    [liveText,setLiveText]=useState(""),
    [result, setResult] = useState<VoiceAssessment | null>(null),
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
      setOpen(false);
      setText("");
      setLiveText("");
      setResult(null);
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
      if (active.current)
        setError(
          cause instanceof Error ? cause.message : "接続を確認してください。",
        );
    } finally {
      locked.current = false;
      if (active.current) setPhase("idle");
    }
  }
  function controller() {
    request.current?.abort();
    const value = new AbortController();
    request.current = value;
    return value;
  }
  useEffect(()=>{
    const value=new AbortController();let alive=true;setPhase('access');
    void (lib.demo?lib.api.demoVoiceAccess(value.signal):lib.api.voiceAccess(value.signal)).then(result=>{
      if(alive){setAccess(result);setPhase('idle');}
    }).catch(()=>{if(alive){setAccess(null);setPhase('idle');setError('音声の利用権限を確認できません。通常の復習は続けられます。');}});
    return()=>{alive=false;value.abort();};
  },[lib.api,lib.demo,cardId,exerciseId]);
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
          setResult(null);
          id.current = Crypto.randomUUID();
        }
      } finally {
        discard();
      }
    });
  }
  async function start(cloud=false) {
    await run(async () => {
      const generation = epoch.current;
      setPhase("starting");
      setOpen(false);
      setText("");
      setLiveText("");
      setResult(null);
      setDenied(false);
      if (Platform.OS !== "ios")
        throw Error("音声回答はiPhoneで利用してください。");
      if (!access?.enabled || !lib.canWrite)
        throw Error("音声の利用権限と接続を確認してください。");
      const module=cloud?null:deviceSpeechModule();
      if(module){
        const finishLocal=(value:string)=>{
          if(!active.current||generation!==epoch.current)return;
          deviceCapture.current=null;capture.current=false;setText(value);setLiveText(value);setPhase('idle');id.current=Crypto.randomUUID();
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
  async function evaluate() {
    const generation = epoch.current;
    await run(async () => {
      setPhase("evaluating");
      const value = await (lib.demo && demoQuestion ? lib.api.demoEvaluateVoice(id.current,text.trim(),demoQuestion,controller().signal) : lib.api.evaluateVoice(
        cardId,
        exerciseId,
        id.current,
        text.trim(),
        controller().signal,
      ));
      if (active.current && generation === epoch.current) setResult(value);
    });
  }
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
          disabled={disabled||busy||!access?.enabled}
          active={phase==='recording'}
          name={phase==='recording'?'stop.fill':'mic'}
          fallback={phase==='recording'?'■':'♩'}
          label={t(phase==='recording'?'録音を停止':'録音を開始')}
          onPress={() => {
            if(disabled||busy)return;
            if(phase==='recording')void finish();else void start();
          }}
        />
        <Text style={ui.note} accessibilityLiveRegion="polite">{t(phase==='recording'?'録音中 · 最大15秒':phase==='transcribing'?'送信・文字起こし中…':phase==='access'?'利用権限を確認中…':deviceSpeechModule()?'最大15秒 · 端末内認識':'最大15秒 · 音声はOpenAIへ送信')}</Text>
        {!busy&&!access?.enabled&&<Text style={ui.note}>{t(reason)}</Text>}
        {!!text&&!busy&&phase!=='recording'&&<LinkButton label={t('回答を確認・評価')} onPress={()=>setOpen(true)}/>}
        {!open&&<Notice message={error}/>}
        {!open&&denied&&<LinkButton label={t('マイクの設定を開く')} onPress={()=>{void Linking.openSettings();}}/>}
      </View>
      <Sheet
        visible={open}
        title={t("回答を確認")}
        onClose={() => {
          void cancel();
        }}
      >
        <Text style={ui.note}>
          {t("対応するiOSアプリ版では端末内で英語を認識し、録音を送信しません。Expo Goやクラウド認識では音声をOpenAIへ送信し、録音は処理後に削除。転写・評価は再送対策でサーバーのメモリに最大15分保持し、永続保存しません。OpenAI側の保持は同社の方針に従います。履歴には自己評価だけを保存します。")}</Text>
        <LinkButton
          label={t("データの取り扱い（OpenAI）")}
          onPress={() => {
            void Linking.openURL(
              "https://developers.openai.com/api/docs/guides/your-data",
            );
          }}
        />
        {access?.enabled ? (
          <>
            {!busy && phase!=="recording" && deviceSpeechModule() && <LinkButton label={t("クラウド認識で録音（利用枠を使用）")} disabled={disabled} onPress={()=>{void start(true);}}/>}
            {phase === "recording" && (
              <>
                <Text accessibilityLiveRegion="polite" style={ui.text}>
                  {t("録音中 · 最大15秒")}</Text>
                <Button
                  label={t("録音を終了して文字起こし")}
                  onPress={() => {
                    void finish();
                  }}
                />
              </>
            )}
            {phase === "transcribing" && (
              <Text accessibilityLiveRegion="polite" style={ui.note}>
                {t("送信・文字起こし中…")}</Text>
            )}
            {text && (
              <>
                <Field
                  label={t("認識した英文 · 誤認識があれば修正")}
                  maxLength={500}
                  value={text}
                  editable={!busy}
                  onChangeText={(value) => {
                    setText(value);
                    setLiveText(value);
                    setResult(null);
                    id.current = Crypto.randomUUID();
                  }}
                />
                <Button
                  label={t("この英文を評価")}
                  loading={phase === "evaluating"}
                  disabled={busy || !text.trim()}
                  onPress={() => {
                    void evaluate();
                  }}
                />
                <LinkButton
                  label={t("録音し直す")}
                  disabled={busy}
                  onPress={() => {
                    void start();
                  }}
                />
              </>
            )}
            {lib.demo && <Text style={ui.note}>{t("デモは同じ接続元で1日6処理まで（文字起こし＋評価で2処理）。回数制限に匿名化した接続元識別子を使います。")}</Text>}
            {result && (
              <>
                <Text style={[ui.section, { color: voiceGradeColor(result.label) }]}>AI: {t(result.label)}</Text>
                <Text style={ui.note}>
                  {t("意味:")}{" "}
                  {result.meaning === "correct"
                    ? "OK"
                    : result.meaning === "incorrect"
                      ? t("要確認")
                      : t("判断不能")}{" "}
                  {t("· 文法:")}{" "}
                  {result.grammar === "correct"
                    ? "OK"
                    : result.grammar === "needs_work"
                      ? t("もう一歩")
                      : t("判断不能")}{" "}
                  {t("· 対象表現:")}{" "}
                  {result.target === "used"
                    ? t("使えている")
                    : result.target === "missing"
                      ? t("未使用")
                      : result.target === "not_required"
                        ? t("指定なし")
                        : t("判断不能")}
                </Text>
                <Text style={ui.text}>{t(result.feedback)}</Text>
                <Text style={ui.note}>
                  {result.recommended_rating === null
                    ? t("AIでは確定しません。自分で選ぶか、通常の復習へ戻れます。")
                    : t("提案は変更できます。結果を選ぶと履歴を保存します。")}
                </Text>
                <Button
                  quiet={result.recommended_rating !== "recalled"}
                  label={t("言えたとして保存")}
                  disabled={disabled || busy}
                  onPress={() => {
                    onRate("recalled");
                    void cancel();
                  }}
                />
                <Button
                  quiet={result.recommended_rating !== "not_yet"}
                  label={t("まだとして保存")}
                  disabled={disabled || busy}
                  onPress={() => {
                    onRate("not_yet");
                    void cancel();
                  }}
                />
              </>
            )}
          </>
        ) : (
          <Text style={ui.text}>{busy ? t("利用権限を確認中…") : reason}</Text>
        )}
        <Notice message={t(error)} />
        {denied && (
          <LinkButton
            label={t("マイクの設定を開く")}
            onPress={() => {
              void Linking.openSettings();
            }}
          />
        )}
        <Button
          quiet
          label={t("通常の復習へ戻る")}
          onPress={() => {
            void cancel();
          }}
        />
      </Sheet>
    </>
  );
}
