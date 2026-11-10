import {uiText as t,useUiLanguage} from "./uiLanguage";
import Disclosure from './Disclosure'
import LoadingLabel from './LoadingLabel'
import {useState} from 'react'
import type {StoredPhrase} from './phraseStorage'
export default function ServerGenerationStatus({cards,onRetry}:{cards:StoredPhrase[];onRetry:(id:string)=>Promise<void>}){
 useUiLanguage();
 const [busy,setBusy]=useState<string|null>(null),[error,setError]=useState('')
 const pending=cards.filter(c=>c.source==='ai'&&c.materialStatus&&c.materialStatus!=='ready')
 const failed=pending.some(c=>c.materialStatus==='failed')
 return <Disclosure title={`${t('教材の準備')}${pending.length?` · ${pending.length}${t("件")}${failed?t(" · 要確認"):''}`:''}`} triggerClassName="generation-toggle" triggerContent={<><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg>{pending.length>0&&<span className={`generation-badge ${failed?'needs-attention':''}`} aria-hidden="true">{pending.length>9?'9+':pending.length}</span>}</>}>
 {!pending.length&&<p className="form-note">{t("準備中の教材はありません。")}</p>}
 {pending.map(c=><div className="generation-row" key={c.id}><div><span>{c.japanese}</span><small role="status">{c.materialStatus==='failed'?t("教材を準備できませんでした。フレーズは保存済みです。"):t("教材を準備中 · 元フレーズは復習できます")}</small></div>{c.materialStatus==='failed'&&<button className="text-button" aria-busy={busy===c.id} disabled={busy!==null} onClick={async()=>{setBusy(c.id);setError('');try{await onRetry(c.id)}catch(e){setError(e instanceof Error?e.message:t("再試行できませんでした。"))}finally{setBusy(null)}}}><LoadingLabel busy={busy===c.id}>{busy===c.id?t("受付中…"):t("再試行")}</LoadingLabel></button>}</div>)}{error&&<p role="alert" className="form-error">{t(error)}</p>}
 </Disclosure>
}
