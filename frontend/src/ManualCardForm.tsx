import {uiText as t,useUiLanguage} from "./uiLanguage";
import Disclosure from './Disclosure'
import {useState} from 'react'
import type {FormEvent} from 'react'
import type {PhraseDraft,StoredPhrase} from './phraseStorage'
type Props={onSave:(draft:PhraseDraft)=>StoredPhrase|Promise<StoredPhrase>;onPractice:(phrase:StoredPhrase)=>void;onHome:()=>void;initial?:StoredPhrase}
export default function ManualCardForm({onSave,onPractice,onHome,initial}:Props){
 useUiLanguage();
 const [japanese,setJapanese]=useState(initial?.japanese??''),[english,setEnglish]=useState(initial?.english??''),[context,setContext]=useState(initial?.context??'')
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[saved,setSaved]=useState<StoredPhrase|null>(null)
 async function save(event:FormEvent){
  event.preventDefault();if(busy)return
  if(!japanese.trim()||!english.trim()){setError('JapaneseとEnglishを入力してください。');return}
  setBusy(true);setError('')
  try{setSaved(await onSave({japanese:japanese.trim(),english:english.trim(),context:context.trim(),source:'manual',materials:null,explanation:''}))}
  catch{setError('保存できませんでした。入力内容は保持しています。接続や保存設定をご確認ください。')}
  finally{setBusy(false)}
 }
 return <section><button className="back-button" onClick={onHome}>← Review</button><h1 className="small-heading">{saved?'Card saved.':initial?'Edit card':'Create manually'}</h1>{saved?<div className="phrase-form"><div className="phrase-source"><p>{saved.japanese}</p><p lang="en">{saved.english}</p></div><button className="button button-primary" onClick={()=>onPractice(saved)}>Practice now</button><button className="button button-secondary" onClick={onHome}>{t("Reviewに戻る")}</button></div>:<form className="phrase-form" onSubmit={save} noValidate><p className="form-note">{t("AIは使いません。AI利用枠を消費せず、そのまま保存します。")}</p><div className="field"><label htmlFor="manual-japanese">Japanese <span>{t("必須")}</span></label><textarea id="manual-japanese" required maxLength={1000} value={japanese} onChange={e=>setJapanese(e.target.value)} disabled={busy}/></div><div className="field"><label htmlFor="manual-english">English <span>{t("必須")}</span></label><textarea id="manual-english" lang="en" required maxLength={2000} value={english} onChange={e=>setEnglish(e.target.value)} disabled={busy}/></div><Disclosure title={t("会話の場面（任意）")}><div className="field"><label htmlFor="manual-context">Context <span>{t("任意")}</span></label><textarea id="manual-context" maxLength={2000} value={context} onChange={e=>setContext(e.target.value)} disabled={busy}/></div></Disclosure>{initial?.materials&&<p className="form-note">{t("編集後は手動カードとして保存します。AI教材は必要なときに追加できます。")}</p>}{error&&<p className="form-error" role="alert">{t(error)}</p>}<button className="button button-primary" disabled={busy}>{busy?t("保存中…"):'Save card'}</button></form>}</section>
}
