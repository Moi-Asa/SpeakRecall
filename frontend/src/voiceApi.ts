import {sessionHeaders} from './session.ts'
import {requireAiConsent} from './aiConsent.ts'
import type {VoiceAccess,VoiceAssessment,DemoVoiceQuestion} from '../../shared/voice.ts'
export class VoiceError extends Error{
 code?:string
 constructor(message:string,code?:string){super(message);this.code=code}
}
export function createVoiceApi(owner:string,headers=sessionHeaders,fetcher:typeof fetch=fetch,base=(import.meta.env?.VITE_API_BASE_URL||'http://127.0.0.1:8000'),demoQuestion?:DemoVoiceQuestion){
 async function request<T>(path:string,signal:AbortSignal,body?:object|ArrayBuffer):Promise<T>{
  const demo=owner==='local'&&!!demoQuestion
  const auth=demo?{}:await headers(owner)
  if(!demo&&!auth.Authorization)throw new VoiceError('音声の利用にはログインが必要です。')
  const controller=new AbortController(),cancel=()=>controller.abort(),timer=setTimeout(cancel,65000)
  if(signal.aborted)cancel();else signal.addEventListener('abort',cancel,{once:true})
  try{
   const audio=body instanceof ArrayBuffer
   const response=await fetcher(base.replace(/\/$/,'')+'/api/v1/'+path,{method:body?'POST':'GET',signal:controller.signal,headers:{...auth,Accept:'application/json',...(body?{'Content-Type':audio?'audio/wav':'application/json'}:{})},...(body?{body:audio?body:JSON.stringify(body)}:{})})
   const data=await response.json().catch(()=>null)
   if((!demo&&!((await headers(owner)).Authorization))||controller.signal.aborted)throw new VoiceError('ログイン状態または接続が変わりました。')
   if(!response.ok){
    const code=typeof data?.detail?.code==='string'?data.detail.code:undefined
    const messages:Record<string,string>={voice_provider_auth:'音声認識のAPIキーが無効です。管理者に設定更新を依頼してください。通常の復習は続けられます。',voice_provider_limit:'音声認識サービスの利用枠に達しています。通常の復習は続けられます。',voice_pro_required:'音声・AI評価は有料ユーザー向けです。通常の復習は続けられます。',voice_quota:'音声・AI評価の利用枠に達しました。デモは同じ接続元で1日6処理（録音と評価で2処理）までです。',voice_budget:'現在の音声利用上限に達しています。通常の復習は続けられます。',voice_rate_limit:'操作が集中しています。少し待ってお試しください。',voice_request_used:'処理済みの送信です。録音し直すか英文を編集してください。',voice_busy:'処理中です。少し待ってから再試行してください。',invalid_audio:'録音を読み取れません。15秒以内で録音し直してください。',voice_provider_failed:'音声・AI評価に接続できません。通常の復習へ戻れます。',voice_input_too_large:'録音・回答を短くしてください。'}
    throw new VoiceError(messages[code??'']??(response.status===401?'ログインし直してください。':response.status===404?'音声機能を準備中です。通常の復習は利用できます。':'音声処理を完了できません。通常の復習へ戻れます。'),code)
   }
   return data
  }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
 }
 return {
  access:(signal:AbortSignal)=>request<VoiceAccess>(demoQuestion&&owner==='local'?'demo/voice/access':'review/voice/access',signal),
  async transcribe(card:string,exercise:string,id:string,audio:ArrayBuffer,signal:AbortSignal){
   await requireAiConsent()
   const data=await request<{transcript:string}>(demoQuestion&&owner==='local'?`demo/voice/transcriptions/${encodeURIComponent(id)}`:`cards/${encodeURIComponent(card)}/voice/transcriptions/${encodeURIComponent(id)}?exercise_id=${encodeURIComponent(exercise)}`,signal,audio)
   if(typeof data?.transcript!=='string'||!data.transcript.trim()||data.transcript.length>500)throw new VoiceError('認識した英文を確認できません。録音し直してください。')
   return data
  },
  async evaluate(card:string,exercise:string,id:string,transcript:string,signal:AbortSignal){
   await requireAiConsent()
   const value=await request<VoiceAssessment>(demoQuestion&&owner==='local'?'demo/voice/evaluations':`cards/${encodeURIComponent(card)}/voice/evaluations`,signal,{request_id:id,exercise_id:exercise,transcript,...(demoQuestion&&owner==='local'?{question:demoQuestion}:{})})
   if(!value||!['correct','incorrect','uncertain'].includes(value.meaning)||!['correct','needs_work','uncertain'].includes(value.grammar)||!['used','missing','not_required','uncertain'].includes(value.target)||!['high','low'].includes(value.confidence)||typeof value.feedback!=='string'||value.feedback.length>100||typeof value.label!=='string'||![null,'recalled','not_yet'].includes(value.recommended_rating))throw new VoiceError('評価の形式を確認できません。通常の復習へ戻れます。')
   if((value.mistake!==undefined&&(typeof value.mistake!=='string'||value.mistake.length>32))||(value.improvement!==undefined&&(typeof value.improvement!=='string'||value.improvement.length>48))||(value.nuance!==undefined&&(typeof value.nuance!=='string'||value.nuance.length>60)))throw new VoiceError('評価の形式を確認できません。通常の復習へ戻れます。')
   return value
  }
 }
}
export type WebVoiceApi=ReturnType<typeof createVoiceApi>
