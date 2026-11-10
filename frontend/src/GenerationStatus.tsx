import {uiText as t,useUiLanguage} from "./uiLanguage";
import {useState,useSyncExternalStore} from 'react'
import {GenerationQueue} from './generationQueue'
export default function GenerationStatus({queue,enabled}:{queue:GenerationQueue;enabled:boolean}){
 useUiLanguage();
 const jobs=useSyncExternalStore(queue.subscribe,queue.snapshot),[error,setError]=useState('')
 if(!jobs.length)return null
 return <section className="generation-status" aria-label={t("教材の準備")}><h2 className="small-heading">{t("教材を準備中")}</h2>{jobs.map(job=><div className="generation-row" key={job.id}><div><span>{job.japanese}</span><span lang="en">{job.english}</span><small role="status">{job.state==='error'?job.error:job.state==='queued'?t("受付済み"):job.materials?t("保存中…"):t("応用5問・会話2問を生成中…")}</small></div>{job.state==='error'&&<button className="text-button" disabled={!enabled} onClick={()=>{try{queue.retry(job.id);setError('')}catch{setError(t("端末に記録できませんでした。空き容量を確認してください。"))}}}>{t("再試行")}</button>}</div>)}{error&&<p className="form-error" role="alert">{t(error)}</p>}</section>
}
