import VoiceFeedback from './VoiceFeedback'
import {uiText as t,useUiLanguage} from "./uiLanguage";
import {useEffect,useMemo,useRef,useState} from 'react'
import LoadingLabel from './LoadingLabel'
import {requireAiConsent} from './aiConsent'
import {ThinkingDots,ThinkingText,useThinking} from './Thinking'
import {BrowserCapture,recordingWave} from './webAudio'
import {createVoiceApi,VoiceError} from './voiceApi'
import type {WebVoiceApi} from './voiceApi'
import type {BinaryRating} from './practiceModel'
import type {VoiceAccess,VoiceAssessment,DemoVoiceQuestion} from '../../shared/voice'
import {voiceGradeColor} from '../../shared/voice'
import {forgetVoiceAccess,knownVoiceAccess,rememberVoiceAccess,savedVoiceAccess,voiceAccessKey} from '../../shared/voiceAccessCache'

type Props={owner:string;card:string;exercise:string;disabled:boolean;demoQuestion?:DemoVoiceQuestion;onAssessment?:(result:VoiceAssessment,transcript:string)=>void;onRate:(value:BinaryRating)=>void}
export default function WebVoiceAnswer(props:Props){
 useUiLanguage();
 return <WebVoiceBody {...props} inline onReturn={()=>{}}/>

}
// Dependency injection lets browser fixtures exercise the real UI without recording a person.
type Capture=Pick<BrowserCapture,'start'|'finish'|'cancel'>
export function WebVoiceBody({owner,card,exercise,disabled,demoQuestion,onAssessment,onRate,onReturn,inline=false,api:injected,captureFactory,wave=recordingWave}:{owner:string;card:string;exercise:string;disabled:boolean;demoQuestion?:DemoVoiceQuestion;onAssessment?:(result:VoiceAssessment,transcript:string)=>void;onRate:(value:BinaryRating)=>void;onReturn:()=>void;inline?:boolean;api?:WebVoiceApi;captureFactory?:(stopped:()=>void,failed:(cause:Error)=>void)=>Capture;wave?:(blob:Blob)=>Promise<ArrayBuffer>}){
 useUiLanguage();
 const questionKey=JSON.stringify(demoQuestion)
 const stableQuestion=useMemo<DemoVoiceQuestion|undefined>(()=>questionKey?JSON.parse(questionKey):undefined,[questionKey])
 const api=useMemo(()=>injected??createVoiceApi(owner,undefined,undefined,undefined,stableQuestion),[injected,owner,stableQuestion])
 // Fixtures inject their own API, and the demo has no account to remember.
 const remembered=!injected&&owner!=='local'
 const [initial]=useState(()=>{
  if(owner==='local'&&!demoQuestion)return {value:{enabled:false,reason:'sign_in_required',max_seconds:15},fresh:true}
  if(!remembered)return null
  try{const saved=savedVoiceAccess(owner,localStorage.getItem(voiceAccessKey(owner)));return knownVoiceAccess(owner)??(saved&&{value:saved,fresh:false})}catch{return knownVoiceAccess(owner)}
 })
 const [access,setAccess]=useState<VoiceAccess|null>(initial?.value??null),[phase,setPhase]=useState(initial?'idle':'access'),[text,setText]=useState(''),[result,setResult]=useState<VoiceAssessment|null>(null),[error,setError]=useState('')
 const generation=useRef(0),active=useRef(true),locked=useRef(false),capture=useRef<Capture|null>(null),request=useRef<AbortController|null>(null),id=useRef(''),converting=useRef(false)
 function cancel(){generation.current++;request.current?.abort();capture.current?.cancel();capture.current=null}
 useEffect(()=>{
  active.current=true;const version=generation.current,controller=new AbortController()
  if(owner==='local'&&!stableQuestion)return()=>{active.current=false;cancel()}
  if(initial?.fresh)return()=>{active.current=false;cancel()}
  const checked=()=>setPhase(current=>current==='access'?'idle':current)
  void api.access(controller.signal).then(value=>{if(remembered){const raw=rememberVoiceAccess(owner,value);try{if(raw)localStorage.setItem(voiceAccessKey(owner),raw)}catch{/* Storage may be disabled. */}}if(active.current&&generation.current===version){setAccess(value);checked()}}).catch(()=>{if(initial)return;if(active.current&&generation.current===version){setError('音声の利用権限を確認できません。通常の復習は続けられます。');checked()}})
  return()=>{active.current=false;controller.abort();cancel()}
 },[api,owner,stableQuestion,initial,remembered])
 useEffect(()=>{
  const stop=()=>{if(document.hidden){cancel();if(active.current){setText('');setResult(null);setPhase('idle');setError('音声を中断しました。通常の復習を利用するか、録音し直してください。')}}}
  const leave=()=>cancel();document.addEventListener('visibilitychange',stop);window.addEventListener('pagehide',leave)
  return()=>{document.removeEventListener('visibilitychange',stop);window.removeEventListener('pagehide',leave)}
 },[])
 function controller(){request.current?.abort();const value=new AbortController();request.current=value;return value}
 async function run(label:string,task:(version:number)=>Promise<void>){
  if(locked.current)return;locked.current=true;setPhase(label);setError('');const version=generation.current
  try{await task(version)}catch(cause){
   if(active.current&&generation.current===version){
    capture.current?.cancel();capture.current=null
    if(cause instanceof VoiceError&&['voice_provider_failed','voice_provider_auth','voice_provider_limit','voice_request_used'].includes(cause.code??''))id.current=crypto.randomUUID()
    if(cause instanceof VoiceError&&cause.code==='voice_pro_required'){forgetVoiceAccess(owner);setAccess({enabled:false,reason:cause.code,max_seconds:15})}
    setError(cause instanceof Error&&/[\u3040-\u30ff\u3400-\u9fff]/u.test(cause.message)?cause.message:'録音・音声処理を完了できません。マイクの許可・接続を確認するか通常の復習へ戻れます。');setPhase('idle')
   }
  }finally{locked.current=false}
 }
 async function transcribe(){
  if(converting.current||!capture.current)return;converting.current=true;const recorder=capture.current
  try{await run('transcribing',async version=>{
   const blob=await recorder.finish(),audio=await wave(blob)
   if(!active.current||version!==generation.current)return
   const value=await api.transcribe(card,exercise,id.current,audio,controller().signal)
   if(active.current&&version===generation.current){setText(value.transcript);setResult(null);id.current=crypto.randomUUID();await assess(value.transcript,version)}
  })}finally{converting.current=false;if(capture.current===recorder){recorder.cancel();capture.current=null}}
 }
 async function start(){
  if(!access?.enabled||disabled)return
  if(!captureFactory&&(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'||typeof AudioContext==='undefined'||typeof OfflineAudioContext==='undefined')){setError('このブラウザでは録音を利用できません。通常の復習は続けられます。');return}
  await run('starting',async version=>{
   // Asked before recording, not after the learner has spoken.
   if(!injected)await requireAiConsent()
   if(!active.current||version!==generation.current)return
   setText('');setResult(null);capture.current?.cancel();id.current=crypto.randomUUID()
   const stopped=()=>{void transcribe()},failed=(cause:Error)=>{if(active.current&&version===generation.current){setError(cause.message);setPhase('idle')}}
   const recorder=captureFactory?captureFactory(stopped,failed):new BrowserCapture(stopped,failed);capture.current=recorder
   await recorder.start()
   if(!active.current||version!==generation.current){recorder.cancel();return}setPhase('recording')
  })
 }
 async function assess(answer:string,version:number){
  if(!answer.trim())throw Error('認識した英文がありません。録音し直してください。')
  setPhase('evaluating');const value=await api.evaluate(card,exercise,id.current,answer.trim(),controller().signal)
  if(active.current&&version===generation.current){setResult(value);setPhase('idle');onAssessment?.(value,answer)}
 }
 async function evaluate(){await run('evaluating',version=>assess(text,version))}
 const thinking=useThinking(phase==='transcribing'||phase==='evaluating')
 const busy=['access','starting','transcribing','evaluating'].includes(phase)
 const response=<>{error&&<p role="alert" className="form-error">{t(error)}</p>} {text&&<><div className="field"><label htmlFor="voice-transcript">{t("認識した英文 · 誤認識があれば修正")}</label><textarea id="voice-transcript" lang="en" value={text} maxLength={500} disabled={busy} onChange={event=>{setText(event.target.value);setResult(null);id.current=crypto.randomUUID()}}/></div><button type="button" className="button button-primary" aria-busy={phase==='evaluating'} disabled={busy||disabled||!text.trim()} onClick={()=>{void evaluate()}}><LoadingLabel busy={phase==='evaluating'}>{t("この英文を評価")}</LoadingLabel></button><button type="button" className="text-button" disabled={busy||disabled} onClick={()=>{void start()}}>{t("録音し直す")}</button></>}
 {result&&<div className="phrase-source" role="status"><h3 style={{color:voiceGradeColor(result.label)}}>AI: {t(result.label)}</h3><p className="form-note">{t("意味:")}{result.meaning==='correct'?'OK':result.meaning==='incorrect'?t("要確認"):t("判断不能")} {t("· 文法:")}{result.grammar==='correct'?'OK':result.grammar==='needs_work'?t("もう一歩"):t("判断不能")} {t("· 対象表現:")}{result.target==='used'?t("使えている"):result.target==='missing'?t("未使用"):result.target==='not_required'?t("指定なし"):t("判断不能")}</p><VoiceFeedback result={result}/><p className="form-note">{result.recommended_rating===null?t("AIでは確定しません。自分で選ぶか通常の復習へ戻れます。"):t("提案は変更できます。自分で選ぶと履歴を保存します。")}</p><div className="voice-ratings"><button type="button" disabled={busy||disabled} className={`button ${result.recommended_rating==='recalled'?'button-primary':'button-secondary'}`} onClick={()=>onRate('recalled')}>{t("言えたとして保存")}</button><button type="button" disabled={busy||disabled} className={`button ${result.recommended_rating==='not_yet'?'button-primary':'button-secondary'}`} onClick={()=>onRate('not_yet')}>{t("まだとして保存")}</button></div></div>} </>
 if(inline)return <div className="web-voice-inline">
  {text&&<p className="voice-preview" lang="en" aria-live="polite">{text}</p>}
  <button type="button" className={`voice-trigger ${phase==='recording'?'is-recording':''} ${thinking?'is-thinking':''}`} disabled={disabled||busy||(phase!=='recording'&&!access?.enabled)} aria-label={t(phase==='recording'?'録音を停止':'録音を開始')} aria-busy={busy} onClick={()=>{if(phase==='recording')void transcribe();else void start();}}>
   {thinking?<ThinkingDots size={28}/>:<LoadingLabel busy={busy}>{phase==='recording'?<svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"/></svg>:<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>}</LoadingLabel>}
  </button>
  <p className="form-note" role="status">{thinking?<ThinkingText>{t(phase==='transcribing'?'送信・文字起こし中…':'AI評価中…')}</ThinkingText>:t(phase==='recording'?'録音中 · 最大15秒':phase==='transcribing'?'送信・文字起こし中…':phase==='evaluating'?'AI評価中…':phase==='access'?'利用権限を確認中…':'最大15秒 · 音声はOpenAIへ送信')}</p>
  {!busy&&!access?.enabled&&<p className="form-note">{t('音声・AI評価は有料ユーザー向けです。利用権限と上限はサーバーで確認します。')}</p>}
  {error&&<p role="alert" className="form-error">{t(error)}</p>}
  {text&&!busy&&<div className="voice-form">{response}</div>}
 </div>
 return <div className="voice-form">{demoQuestion&&owner==='local'&&<p className="form-note">{t("デモは同じ接続元で1日6処理まで（文字起こし＋評価で2処理）。回数制限に匿名化した接続元識別子を使います。")}</p>}<p className="form-note">{t("音声はOpenAIへ送信します。端末の録音はメモリ上だけで扱い、処理後・中断時に破棄します。転写・評価は再送対策でサーバーのメモリに最大15分保持し、永続保存しません。評価モデルはLunaです。")}</p><a className="form-note" href="https://developers.openai.com/api/docs/guides/your-data" target="_blank" rel="noreferrer">{t("OpenAI側のデータの取り扱い")}</a>
 {access?.enabled?<>
 {!text&&phase!=='recording'&&<button type="button" className="button button-primary" disabled={busy||disabled} aria-busy={busy} onClick={()=>{void start()}}><LoadingLabel busy={busy}>{t("録音を開始")}</LoadingLabel></button>}
 {phase==='recording'&&<><p className="form-note" role="status">{t("録音中 · 最大15秒")}</p><button type="button" className="button button-primary" onClick={()=>{void transcribe()}}>{t("録音を終了して文字起こし")}</button></>}
 {phase==='transcribing'&&<p className="form-note" role="status">{t("送信・文字起こし中…")}</p>}
 {response}

 </>:<p className="form-note" role="status">{busy?t("利用権限を確認中…"):owner==='local'?t("音声・AI評価にはログインが必要です。"):t("音声・AI評価は有料ユーザー向けです。利用権限と上限はサーバーで確認します。")}</p>}
 {error&&<p className="form-error" role="alert">{t(error)}</p>}<button type="button" className="button button-secondary" onClick={onReturn}>{t("通常の復習へ戻る")}</button></div>
}
