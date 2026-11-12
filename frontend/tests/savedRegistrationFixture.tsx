import LanguagePicker from '../src/LanguagePicker'
import {useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import PhraseRegistration from '../src/PhraseRegistration'
import PracticeSession from '../src/PracticeSession'
import ScreenFrame from '../src/ScreenFrame'
import type {StoredPhrase} from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'
window.fetch=async()=>{throw Error('Network prohibited in saved-registration fixture')}
const loseResponse=new URLSearchParams(location.search).has('lostResponse')
export function Fixture(){
 const [screen,setScreen]=useState('add'),[selected,setSelected]=useState<StoredPhrase>(),[calls,setCalls]=useState(0),[count,setCount]=useState(0)
 const cards=useRef(new Map<string,StoredPhrase>()),failed=useRef(false)
 return <div className="app paged-app"><header className="header">SpeakRecall</header><main className="main"><LanguagePicker/><p className="form-note">ASA-75 · 通信なし · 教材生成は保留</p><p role="status">保存呼出 {calls}回 · カード {count}枚 · ジョブ {count}件</p><ScreenFrame key={screen} fit={screen==='add'}>{screen==='add'?<PhraseRegistration aiAllowed onHome={()=>{}} onSave={()=>{throw Error('Unexpected synchronous generation')}} onQueue={async input=>{
  setCalls(n=>n+1)
  await new Promise(resolve=>setTimeout(resolve,150))
  let card=cards.current.get(input.generationId)
  if(!card){card={id:input.generationId,createdAt:new Date().toISOString(),japanese:input.japanese,english:input.english,context:input.context,explanation:'',materials:null,source:'ai',materialStatus:'pending'};cards.current.set(input.generationId,card)}
  setSelected(card);setCount(cards.current.size)
  if(loseResponse&&!failed.current){failed.current=true;throw Error('検証用：保存後に応答を失いました。同じ内容で再試行してください。')}
  return card
 }} onPractice={card=>{setSelected(card);setScreen('practice')}}/>:selected&&<><p className="form-note">個別練習 · 復習予定は変更しません</p><PracticeSession compact phrase={selected} aiAllowed={false} onHome={()=>setScreen('add')}/></>}</ScreenFrame></main></div>
}
createRoot(document.getElementById('root')!).render(<Fixture/>)
