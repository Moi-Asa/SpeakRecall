import {useState,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {WebVoiceBody} from '../src/WebVoiceAnswer'
import type {WebVoiceApi} from '../src/voiceApi'
import '../src/index.css'
import '../src/App.css'
export default function Fixture(){
 const [saved,setSaved]=useState('未保存'),[mode,setMode]=useState<'missing'|'uncertain'|'failed'>('missing'),[closed,setClosed]=useState(false)
 const api=useMemo<WebVoiceApi>(()=>({access:async()=>({enabled:true,reason:null,max_seconds:15}),transcribe:async()=>({transcript:'I stayed home in the end.'}),evaluate:async()=>{
  if(mode==='failed')throw Error('検証用の通信失敗。通常の復習へ戻れます。')
  return {meaning:'correct',grammar:'correct',target:mode==='uncertain'?'uncertain':'missing',confidence:mode==='uncertain'?'low':'high',feedback:'意味は合っていますが、end up + -ing は使われていません。',label:mode==='uncertain'?'判断不能':'Good',recommended_rating:mode==='uncertain'?null:'not_yet'}
 }}),[mode])
 return <main style={{maxWidth:600,padding:20,margin:'auto',color:'#f5f5f7',background:'#0c0c0e',minHeight:'100vh'}}><h1>音声UIの隔離検証</h1><p>実マイク・本番APIは使用しません。</p><label>評価ケース <select value={mode} onChange={e=>{setMode(e.target.value as typeof mode);setSaved('未保存');setClosed(false)}}><option value="missing">対象構文が未使用</option><option value="uncertain">判断不能</option><option value="failed">通信失敗</option></select></label><p role="status">履歴: {saved}</p>{closed?<p>通常の復習に復帰</p>:<WebVoiceBody inline key={mode} owner="isolated-fixture" card="card" exercise="card-a1" disabled={false} api={api} onReturn={()=>setClosed(true)} onRate={rating=>setSaved(rating)} captureFactory={()=>({start:async()=>{},finish:async()=>new Blob(['synthetic']),cancel:()=>{}})} wave={async()=>new ArrayBuffer(32044)}/>}</main>
}
createRoot(document.getElementById('root')!).render(<Fixture/>)
