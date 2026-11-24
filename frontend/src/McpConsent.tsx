import {useEffect,useState} from 'react'
import {supabase} from './auth'
import {watchSession} from './authSession'
import {sessionHeaders} from './session'
import {browserConsentStorage,clearConsent} from './mcpConsentRoute'
import AuthScreen from './AuthScreen'
import LanguagePicker from './LanguagePicker'
import CapturePreferences from './CapturePreferenceSettings'
import {uiText as t,useUiLanguage} from './uiLanguage'

const callbacks:Record<string,string>={ChatGPT:'https://chatgpt.com/connector_platform_oauth_redirect',Claude:'https://claude.ai/api/mcp/auth_callback'}
export default function McpConsent({requestId}:{requestId:string}){
 useUiLanguage()
 const [owner,setOwner]=useState<string|null>(null),[ready,setReady]=useState(!supabase),[email,setEmail]=useState('')
 const [client,setClient]=useState<string|null>(null),[confirmed,setConfirmed]=useState<string|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const base=(import.meta.env.VITE_API_BASE_URL||'http://127.0.0.1:8000').replace(/\/$/,'')
 useEffect(()=>{
  if(!supabase)return
  return watchSession(supabase.auth,id=>{setOwner(id);setConfirmed(null);setEmail('');setReady(true)},()=>setMessage('ログイン状態を確認できませんでした。もう一度ログインしてください。'))
 },[])
 useEffect(()=>{
  if(!owner)return
  let active=true
  const controller=new AbortController()
  void (async()=>{
   try{
    const result=await fetch(`${base}/api/v1/mcp/consent/${requestId}`,{headers:await sessionHeaders(owner),signal:controller.signal,cache:'no-store'})
    if(!result.ok)throw new Error()
    const data=await result.json()
    if(data.scope!=='phrases:write'||!Object.hasOwn(callbacks,data.client_name)||data.redirect_uri!==callbacks[data.client_name])throw new Error()
    const session=await supabase?.auth.getSession()
    if(active){setClient(data.client_name);setConfirmed(owner);setEmail(session?.data.session?.user.email??'');setMessage('')}
   }catch{if(active)setMessage('接続要求を確認できません。有効期限切れの場合は、元のアプリから接続し直してください。')}
  })()
  return()=>{active=false;controller.abort()}
 },[owner,requestId,base])
 function leave(){clearConsent(browserConsentStorage());window.location.assign(window.location.origin)}
 async function decide(approve:boolean){
  if(!owner||!client||busy||confirmed!==owner)return
  setBusy(true);setMessage('')
  try{
   const response=await fetch(`${base}/api/v1/mcp/consent`,{method:'POST',headers:{'Content-Type':'application/json',...await sessionHeaders(owner)},body:JSON.stringify({request_id:requestId,approve})})
   if(!response.ok)throw new Error()
   const {redirect_url}=await response.json(),url=new URL(redirect_url)
   if(url.origin+url.pathname!==callbacks[client]||url.searchParams.get('iss')!==base)throw new Error()
   clearConsent(browserConsentStorage());window.location.assign(url.href)
  }catch{setMessage('接続を完了できませんでした。元のアプリから接続し直してください。');setBusy(false)}
 }
 return <main className="mcp-consent"><LanguagePicker/><h1>SpeakRecall{client?` × ${client}`:''}</h1>
  {!ready?<p role="status">{t('確認中…')}</p>:!owner?<><p>{t('保存先のSpeakRecallアカウントでログインしてください。')}</p><AuthScreen/></>:<>
   <h2>{client?t('{client}からフレーズを保存',{client}):t('確認中…')}</h2><p className="form-note">{email}</p>
   <p>{t('指定した表現や、会話終了時に選んだ学習フレーズを追加できます。短い発言の抜粋と学習ポイントも保存します。')}</p>
   <p className="form-note">{t('会話全文や音声は保存しません。既存フレーズ・履歴の閲覧、編集、削除は許可しません。')}</p>
   <p className="form-note">{t('明示保存は1件、会話終了時は最大3件。1日100件まで。接続は1時間で切れます。新規保存は英語・日本語・場面をOpenAIへ送り、通常の月間AI枠を使って教材をバックグラウンド生成します。上限時も元フレーズは保存します。')}</p>
   <CapturePreferences key={owner} owner={owner}/>
   <div className="actions"><button className="button button-primary" disabled={busy||confirmed!==owner} onClick={()=>void decide(true)}>{busy?t('処理中…'):t('許可して{client}に戻る',{client:client??''})}</button><button className="button button-secondary" disabled={busy||confirmed!==owner} onClick={()=>void decide(false)}>{t('許可しない')}</button></div>
   <button className="text-button" disabled={busy} onClick={()=>void supabase?.auth.signOut()}>{t('別のアカウントでログイン')}</button>
  </>}
  {message&&<p role="alert" className="form-error">{t(message)}</p>}<button className="text-button" disabled={busy} onClick={leave}>{t('SpeakRecallに戻る')}</button>
 </main>
}
