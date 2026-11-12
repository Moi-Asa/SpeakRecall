import LanguagePicker from '../src/LanguagePicker'
import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import PracticeSession from '../src/PracticeSession'
import {createInitialState,type ExerciseKind} from '../src/practiceModel'
import {saveSession,browserCheckpointStorage} from '../src/practiceSessionStorage'
import type {StoredPhrase} from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'
const card:StoredPhrase={id:'asa78-synthetic-card',createdAt:'2026-11-12T00:00:00Z',japanese:'結局行かなかった',english:'I ended up not going.',context:'',source:'ai',explanation:'最終的な結果を表す。',materials:{english:'I ended up not going.',explanation:'最終的な結果を表す。',target_structure:'end up + -ing',sentence_practice:{prompt:'結局行かなかった',reference:'I ended up not going.'},variations:[{prompt:'結局買った',reference:'I ended up buying it.',structure:'end up + -ing'},{prompt:'結局家にいた',reference:'I ended up staying home.',structure:'end up + -ing'},{prompt:'結局待った',reference:'I ended up waiting.',structure:'end up + -ing'}],conversation_practice:{context:'友人と週末の予定を振り返っている。',partner:'Did you go out?',prompt:'結局家にいたと答えましょう。',reference:'I ended up staying home.'}}}
const owner='asa78-isolated-fixture'
window.fetch=async()=>{throw Error('Network prohibited in description fixture')}
export function Fixture(){
 const [selected,setSelected]=useState<{kind:ExerciseKind;version:number}>()
 function open(kind:ExerciseKind){
  const state=createInitialState('flashcard',card)
  const exercise=kind==='variation'?state.lesson.variations[0]:kind==='conversation'?state.lesson.conversations[0]:state.exercise
  saveSession(browserCheckpointStorage,owner,'individual',card,false,'00000000-0000-4000-8000-000000000078',{...state,kind,exercise,stage:kind==='variation'?'fluency':kind==='conversation'?'transfer':'recall'})
  setSelected(previous=>({kind,version:(previous?.version??0)+1}))
 }
 return <div className="app"><main className="main"><LanguagePicker/><p className="form-note">ASA-78 · 通信なし・検証用カード</p><div className="actions"><button onClick={()=>open('original')}>登録フレーズ</button><button onClick={()=>open('variation')}>応用</button><button onClick={()=>open('conversation')}>会話</button></div>{selected&&<PracticeSession key={selected.version} phrase={card} sessionOwner={owner} sessionKind="individual" onHome={()=>setSelected(undefined)} aiAllowed={false}/>}</main></div>
}
createRoot(document.getElementById('root')!).render(<Fixture/>)
