import { useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform, Text, View } from "react-native";
import {
  AudioQuality,
  IOSOutputFormat,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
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

const recording = {
  ...RecordingPresets.HIGH_QUALITY,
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
  const lib = useLibrary(),
    focused = useIsFocused(),
    recorder = useAudioRecorder(recording);
  const [access, setAccess] = useState<VoiceAccess | null>(null),
    [open, setOpen] = useState(false),
    [phase, setPhase] = useState("idle"),
    [text, setText] = useState(""),
    [result, setResult] = useState<VoiceAssessment | null>(null),
    [error, setError] = useState(""),
    [denied, setDenied] = useState(false);
  const epoch = useRef(0),
    active = useRef(true),
    locked = useRef(false),
    capture = useRef(false),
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
      capture.current = false;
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
  async function show() {
    setText("");
    setOpen(true);
    setResult(null);
    setError("");
    await run(async () => {
      setPhase("access");
      setAccess(await (lib.demo ? lib.api.demoVoiceAccess(controller().signal) : lib.api.voiceAccess(controller().signal)));
    });
  }
  async function finish() {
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
          setResult(null);
          id.current = Crypto.randomUUID();
        }
      } finally {
        discard();
      }
    });
  }
  async function start() {
    await run(async () => {
      const generation = epoch.current;
      setText("");
      setResult(null);
      setDenied(false);
      if (Platform.OS !== "ios")
        throw Error("音声回答はiPhoneで利用してください。");
      if (!access?.enabled || !lib.canWrite)
        throw Error("音声の利用権限と接続を確認してください。");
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
      recorder.record({ forDuration: 29.5 });
      capture.current = true;
      setPhase("recording");
      timer.current = setTimeout(() => {
        void finish();
      }, 30000);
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
      phase === "access" || phase === "transcribing" || phase === "evaluating",
    reason =
      access?.reason === "demo"
        ? "デモの利用枠を確認してください。"
        : "音声・AI評価は準備中、または有料の利用権限がありません。通常の復習は続けられます。";
  return (
    <>
      <View style={{ alignItems: "center" }}>
        <ControlIcon
          size={72}
          disabled={disabled}
          name="mic"
          fallback="♩"
          label={lib.demo ? "音声で回答 · デモ" : "音声で回答 · Pro"}
          onPress={() => {
            if (!disabled) void show();
          }}
        />
      </View>
      <Sheet
        visible={open}
        title="音声で回答"
        onClose={() => {
          void cancel();
        }}
      >
        <Text style={ui.note}>
          音声はOpenAIへ送信します。端末の録音は処理後に削除。転写・評価は再送対策でサーバーのメモリに最大15分保持し、永続保存しません。OpenAI側の保持は同社の方針に従います。履歴には自己評価だけを保存します。
        </Text>
        <LinkButton
          label="データの取り扱い（OpenAI）"
          onPress={() => {
            void Linking.openURL(
              "https://developers.openai.com/api/docs/guides/your-data",
            );
          }}
        />
        {access?.enabled ? (
          <>
            {!text && phase !== "recording" && (
              <Button
                label="録音を開始"
                loading={busy}
                disabled={disabled || busy}
                onPress={() => {
                  void start();
                }}
              />
            )}
            {phase === "recording" && (
              <>
                <Text accessibilityLiveRegion="polite" style={ui.text}>
                  録音中 · 最大30秒
                </Text>
                <Button
                  label="録音を終了して文字起こし"
                  onPress={() => {
                    void finish();
                  }}
                />
              </>
            )}
            {phase === "transcribing" && (
              <Text accessibilityLiveRegion="polite" style={ui.note}>
                送信・文字起こし中…
              </Text>
            )}
            {text && (
              <>
                <Field
                  label="認識した英文 · 誤認識があれば修正"
                  maxLength={500}
                  value={text}
                  editable={!busy}
                  onChangeText={(value) => {
                    setText(value);
                    setResult(null);
                    id.current = Crypto.randomUUID();
                  }}
                />
                <Button
                  label="この英文を評価"
                  loading={phase === "evaluating"}
                  disabled={busy || !text.trim()}
                  onPress={() => {
                    void evaluate();
                  }}
                />
                <LinkButton
                  label="録音し直す"
                  disabled={busy}
                  onPress={() => {
                    void start();
                  }}
                />
              </>
            )}
            {lib.demo && <Text style={ui.note}>デモは同じ接続元で1日6処理まで（文字起こし＋評価で2処理）。回数制限に匿名化した接続元識別子を使います。</Text>}
            {result && (
              <>
                <Text style={[ui.section, { color: voiceGradeColor(result.label) }]}>AI: {result.label}</Text>
                <Text style={ui.note}>
                  意味:{" "}
                  {result.meaning === "correct"
                    ? "OK"
                    : result.meaning === "incorrect"
                      ? "要確認"
                      : "判断不能"}{" "}
                  · 文法:{" "}
                  {result.grammar === "correct"
                    ? "OK"
                    : result.grammar === "needs_work"
                      ? "もう一歩"
                      : "判断不能"}{" "}
                  · 対象表現:{" "}
                  {result.target === "used"
                    ? "使えている"
                    : result.target === "missing"
                      ? "未使用"
                      : result.target === "not_required"
                        ? "指定なし"
                        : "判断不能"}
                </Text>
                <Text style={ui.text}>{result.feedback}</Text>
                <Text style={ui.note}>
                  {result.recommended_rating === null
                    ? "AIでは確定しません。自分で選ぶか、通常の復習へ戻れます。"
                    : "提案は変更できます。結果を選ぶと履歴を保存します。"}
                </Text>
                <Button
                  quiet={result.recommended_rating !== "recalled"}
                  label="言えたとして保存"
                  disabled={disabled || busy}
                  onPress={() => {
                    onRate("recalled");
                    void cancel();
                  }}
                />
                <Button
                  quiet={result.recommended_rating !== "not_yet"}
                  label="まだとして保存"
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
          <Text style={ui.text}>{busy ? "利用権限を確認中…" : reason}</Text>
        )}
        <Notice message={error} />
        {denied && (
          <LinkButton
            label="マイクの設定を開く"
            onPress={() => {
              void Linking.openSettings();
            }}
          />
        )}
        <Button
          quiet
          label="通常の復習へ戻る"
          onPress={() => {
            void cancel();
          }}
        />
      </Sheet>
    </>
  );
}
