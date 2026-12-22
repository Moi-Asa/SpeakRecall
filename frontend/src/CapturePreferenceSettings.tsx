import {useEffect,useState} from 'react'
import {readCapturePreference,writeCapturePreference} from './capturePreferences'
import {uiText as t,useUiLanguage} from './uiLanguage'
import {chatgptSteps} from '../../shared/chatgptLink'

export default function CapturePreferences({owner}:{owner:string}){
 useUiLanguage()
 const [enabled,setEnabled]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 useEffect(()=>{
  let active=true
  const controller=new AbortController()
  void readCapturePreference(owner,controller.signal).then(value=>{if(active){setEnabled(value);setMessage('')}})
   .catch(()=>{if(active)setMessage('自動登録の設定を取得できませんでした。画面を開き直してください。')})
  return()=>{active=false;controller.abort()}
 },[owner])
 async function change(value:boolean){
  if(busy||enabled===null)return
  setBusy(true);setMessage('')
  try{setEnabled(await writeCapturePreference(owner,value));setMessage('自動登録の設定を保存しました。')}
  catch{
   // A lost response may follow a committed update. Never present the old
   // checkbox value as authoritative without reading the server again.
   try{setEnabled(await readCapturePreference(owner));setMessage('通信を確認できなかったため、現在の設定を再取得しました。')}
   catch{setEnabled(null);setMessage('保存結果を確認できません。画面を開き直して設定を確認してください。')}
  }
  finally{setBusy(false)}
 }
 return <section className="capture-preferences" aria-label={t('ChatGPT英会話の設定')}>
  <ol>{chatgptSteps.map(step=><li key={step}>{t(step)}</li>)}</ol>
  <label><input type="checkbox" checked={enabled===true} disabled={busy||enabled===null} onChange={e=>void change(e.target.checked)}/>{t('会話終了時の自動登録')}</label>
  <p className="form-note">{t('ONにすると、SpeakRecallを選んだ英会話は「今日はここまで」で最大3件を自動登録します。毎回の依頼は不要です。会話中に取り消した場合は保存しません。')}</p>
  {enabled===null&&!message&&<p className="form-note" role="status">{t('設定を確認中…')}</p>}
  {message&&<p className="form-note" role="status">{t(message)}</p>}
 </section>
}
