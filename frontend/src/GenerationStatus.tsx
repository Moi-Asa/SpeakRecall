import {useState,useSyncExternalStore} from 'react'
import {GenerationQueue} from './generationQueue'
export default function GenerationStatus({queue,enabled}:{queue:GenerationQueue;enabled:boolean}){
 const jobs=useSyncExternalStore(queue.subscribe,queue.snapshot),[error,setError]=useState('')
 if(!jobs.length)return null
 return <section className="generation-status" aria-label="教材の準備"><h2 className="small-heading">教材を準備中</h2>{jobs.map(job=><div className="generation-row" key={job.id}><div><span>{job.japanese}</span><span lang="en">{job.english}</span><small role="status">{job.state==='error'?job.error:job.state==='queued'?'受付済み':job.materials?'保存中…':'応用4問・会話2問を生成中…'}</small></div>{job.state==='error'&&<button className="text-button" disabled={!enabled} onClick={()=>{try{queue.retry(job.id);setError('')}catch{setError('端末に記録できませんでした。空き容量を確認してください。')}}}>再試行</button>}</div>)}{error&&<p className="form-error" role="alert">{error}</p>}</section>
}
