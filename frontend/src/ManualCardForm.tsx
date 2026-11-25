import {uiText as t,useUiLanguage} from "./uiLanguage";
import Disclosure from './Disclosure'
import ChatGptLink from './ChatGptLink'
import {newId} from './ids'
import {useEffect,useRef,useState} from 'react'
import type {FormEvent} from 'react'
import type {PhraseDraft,StoredPhrase} from './phraseStorage'
type Props={onSave:(draft:PhraseDraft,saveId?:string)=>StoredPhrase|Promise<StoredPhrase>;onPractice:(phrase:StoredPhrase)=>void;onHome:()=>void;initial?:StoredPhrase}
export default function ManualCardForm({onSave,onPractice,onHome,initial}:Props){
 useUiLanguage();
 const [japanese,setJapanese]=useState(initial?.japanese??''),[english,setEnglish]=useState(initial?.english??''),[context,setContext]=useState(initial?.context??'')
 const field=useRef<HTMLTextAreaElement>(null),heading=useRef<HTMLHeadingElement>(null),locked=useRef(false),focusInput=useRef(false)
 const saveIds=useRef(new Map<string,string>())
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[saved,setSaved]=useState<StoredPhrase|null>(null)
 useEffect(()=>{if(saved)heading.current?.focus({preventScroll:true});else if(focusInput.current){focusInput.current=false;field.current?.focus({preventScroll:true})}},[saved])
 async function save(event:FormEvent){
  event.preventDefault();if(locked.current)return
  if(!japanese.trim()||!english.trim()){setError('日本語と英語を入力してください。');return}
  locked.current=true;setBusy(true);setError('')
  const draft={japanese:japanese.trim(),english:english.trim(),context:context.trim(),source:'manual' as const,materials:null,explanation:''}
  const key=JSON.stringify(draft),saveId=saveIds.current.get(key)??newId();saveIds.current.set(key,saveId)
  try{setSaved(await onSave(draft,saveId))}
  catch{setError('保存できませんでした。入力内容は保持しています。接続や保存設定をご確認ください。')}
  finally{locked.current=false;setBusy(false)}
 }
 return <section><button className="back-button" onClick={onHome}>← {t("復習")}</button><div className="registration-heading"><h1 ref={heading} tabIndex={-1} className="small-heading">{t(saved?'保存しました':initial?'フレーズを編集':'手動で登録')}</h1>{!initial&&<ChatGptLink compact/>}</div>{saved?<div className="phrase-form"><p className="form-note" role="status" aria-live="polite" aria-atomic="true">{t("フレーズを保存しました。")}</p><div className="phrase-source saved-phrase-summary"><p>{saved.japanese}</p><p lang="en">{saved.english}</p></div><button className="button button-primary" onClick={()=>onPractice(saved)}>{t("このフレーズを練習")}</button>{!initial&&<button className="button button-secondary" onClick={()=>{saveIds.current.clear();focusInput.current=true;setJapanese('');setEnglish('');setContext('');setError('');setSaved(null)}}>{t("続けて追加")}</button>}<button className="button button-secondary" onClick={onHome}>{t("復習に戻る")}</button></div>:<form className="phrase-form" onSubmit={save} noValidate><p className="form-note">{t("AIは使いません。AI利用枠を消費せず、そのまま保存します。")}</p><div className="field"><label htmlFor="manual-japanese">{t("日本語")} <span>{t("必須")}</span></label><textarea ref={field} id="manual-japanese" required maxLength={1000} value={japanese} onChange={e=>setJapanese(e.target.value)} disabled={busy}/></div><div className="field"><label htmlFor="manual-english">{t("英語")} <span>{t("必須")}</span></label><textarea id="manual-english" lang="en" required maxLength={2000} value={english} onChange={e=>setEnglish(e.target.value)} disabled={busy}/></div><Disclosure title={t("会話の場面（任意）")}><div className="field"><label htmlFor="manual-context">{t("会話の場面")} <span>{t("任意")}</span></label><textarea id="manual-context" maxLength={2000} value={context} onChange={e=>setContext(e.target.value)} disabled={busy}/></div></Disclosure>{initial?.materials&&<p className="form-note">{t("編集後は手動カードとして保存します。AI教材は必要なときに追加できます。")}</p>}{error&&<p className="form-error" role="alert">{t(error)}</p>}<button className="button button-primary" disabled={busy}>{busy?t("保存中…"):t('保存')}</button></form>}</section>
}
