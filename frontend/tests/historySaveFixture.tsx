import {useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import PracticeSession from '../src/PracticeSession'
import {savePhrase,readPhrases,saveLocalAttempts} from '../src/phraseStorage'
import {exerciseByStage,sentenceExercise} from '../src/practiceModel'
import '../src/index.css'
import '../src/App.css'
const memory=new Map<string,string>(),storage={getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>{memory.set(key,value)}}
const card=savePhrase(storage,{japanese:'もう一度言ってもらえますか',english:sentenceExercise.reference,context:'',explanation:'丁寧な依頼',materials:{english:sentenceExercise.reference,explanation:'丁寧な依頼',target_structure:sentenceExercise.structure,sentence_practice:sentenceExercise,variations:[exerciseByStage.fluency,{...exerciseByStage.fluency,prompt:'書いてもらいましょう',reference:'Could you write that down, please?'},{...exerciseByStage.fluency,prompt:'説明してもらいましょう',reference:'Could you explain that word, please?'}],conversation_practice:exerciseByStage.transfer}})
const scheduled=new URLSearchParams(location.search).get('mode')!=='individual'
window.fetch=async()=>{throw Error('Network prohibited in history-save fixture')}
// Explicit controls hold/reject a synthetic transport; there is no network or real account.
export function Fixture(){
 const [requests,setRequests]=useState(0),[stored,setStored]=useState(0),[completed,setCompleted]=useState(false)
 const release=useRef<(()=>void)|null>(null),fail=useRef<(()=>void)|null>(null)
 return <div className="app"><main className="main"><p>ASA-74 · {scheduled?'Review':'個別練習'} · 通信なし</p><p role="status">送信 {requests}回 · 保存済み {stored}件</p><div className="actions"><button onClick={()=>release.current?.()}>保存を完了</button><button onClick={()=>fail.current?.()}>保存を失敗</button></div>{completed?<h1>完了・保存済み</h1>:<PracticeSession compact phrase={card} sessionOwner="asa74-fixture" sessionKind={scheduled?'review':'individual'} scheduledSession={scheduled} aiAllowed={false} onHome={()=>{}} onAttempts={async(records,complete)=>{
   setRequests(value=>value+1)
   await new Promise<void>((resolve,reject)=>{release.current=resolve;fail.current=()=>reject(Error('検証用の通信失敗'))})
   saveLocalAttempts(storage,card.id,records,complete,scheduled);setStored(readPhrases(storage)[0].attempts?.length??0)
 }} onComplete={()=>setCompleted(true)}/>}</main></div>
}
createRoot(document.getElementById('root')!).render(<Fixture/>)
