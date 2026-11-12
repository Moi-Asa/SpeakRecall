import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import SpeakingAnswer from '../src/SpeakingAnswer'
import '../src/index.css'
import '../src/App.css'
export function Fixture(){
 const [revealed,setRevealed]=useState(false),[legacy,setLegacy]=useState(false),[rating,setRating]=useState('未評価')
 return <div className="app"><main className="main"><p className="form-note">ASA-76 · 表示検証・通信なし</p><label><input type="checkbox" checked={legacy} onChange={e=>{setLegacy(e.target.checked);setRevealed(false);setRating('未評価')}}/>対象情報のない教材</label><p className="question-label">問題</p><h1>今日は返事ができないが、明日返事すると伝える。</h1><SpeakingAnswer compact revealed={revealed} reference="I can't get back to you today, but I will tomorrow." target={legacy?undefined:'get back to you'} targetForms={legacy?undefined:['get back to']} flexibleTarget onReveal={()=>setRevealed(true)} onRate={setRating}/><p role="status">自己評価: {rating}</p></main></div>
}
createRoot(document.getElementById('root')!).render(<Fixture/>)
