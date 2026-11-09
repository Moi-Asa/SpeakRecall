import Disclosure from './Disclosure'
import {useState} from 'react'
import type {StoredPhrase} from './phraseStorage'
export default function ServerGenerationStatus({cards,onRetry}:{cards:StoredPhrase[];onRetry:(id:string)=>Promise<void>}){
 const [busy,setBusy]=useState<string|null>(null),[error,setError]=useState('')
 const pending=cards.filter(c=>c.source==='ai'&&c.materialStatus&&c.materialStatus!=='ready')
 if(!pending.length)return null
 return <div className="generation-status"><Disclosure title={`教材の準備 · ${pending.length}件${pending.some(c=>c.materialStatus==='failed')?' · 要確認':''}`}>{pending.map(c=><div className="generation-row" key={c.id}><div><span>{c.japanese}</span><small role="status">{c.materialStatus==='failed'?'練習問題を準備できませんでした。フレーズは保存済みです。':'練習問題を準備中 · 元フレーズは復習できます'}</small></div>{c.materialStatus==='failed'&&<button className="text-button" disabled={busy!==null} onClick={async()=>{setBusy(c.id);setError('');try{await onRetry(c.id)}catch(e){setError(e instanceof Error?e.message:'再試行できませんでした。')}finally{setBusy(null)}}}>{busy===c.id?'受付中…':'再試行'}</button>}</div>)}{error&&<p role="alert" className="form-error">{error}</p>}</Disclosure></div>
}
