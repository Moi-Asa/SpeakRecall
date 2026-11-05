import {taggedDraft} from './grammarSamples'
import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import ReviewDeck from '../src/ReviewDeck'
import BottomNav from '../src/BottomNav'
import ManualCardForm from '../src/ManualCardForm'
import MyPhrases from '../src/MyPhrases'
import PracticeSession from '../src/PracticeSession'
import {savePhrase,readPhrases,saveLocalAttempts} from '../src/phraseStorage'
import type {StoredPhrase} from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'
const params=new URLSearchParams(location.search),scenario=params.get('case')??'normal'
const owner='qa-asa54-'+scenario,key='speakrecall.qa.asa54.cards.'+scenario
const storage={getItem:()=>localStorage.getItem(key),setItem:(_:string,value:string)=>localStorage.setItem(key,value)}
if(!storage.getItem()){
 storage.setItem('',JSON.stringify({version:1,phrases:[]}))
 if(scenario!=='empty'){
  const english='No way!',target_structure=english
  const conversations=[{context:'友達の優勝を聞く',partner:'I won the championship!',prompt:'優勝を聞いて驚いて返す',reference:english},{context:'同僚の当選を聞く',partner:'I won the lottery!',prompt:'当選を聞いて驚いて返す',reference:english}]
  savePhrase(storage,{japanese:'まさか！',english,context:'',explanation:'驚きを表す',materials:{english,explanation:'驚きを表す',practice_type:'reaction',target_structure,target_forms:[],sentence_practice:{prompt:'驚きを表す',reference:english},variations:['友達が有名人に会った','友達が世界一周した','友達が金メダルを取った','友達が宇宙に行く','友達が大きな家を買った'].map(prompt=>({prompt,reference:english,structure:target_structure})),conversation_practice:conversations[0],conversations}},'00000000-0000-4000-8000-000000000001')
  savePhrase(storage,{japanese:scenario==='priority'?'もう一度お願いします':'次のフレーズ',english:scenario==='priority'?'Please say that again.':'Next phrase.',context:'',explanation:'',source:'manual',materials:null},'00000000-0000-4000-8000-000000000002')
  if(['grammar','repeat','attempted'].includes(scenario)){
   const cards=readPhrases(storage).map(card=>card.id.endsWith('001')?{...card,...taggedDraft()}:card)
   storage.setItem('',JSON.stringify({version:1,phrases:cards}))
  }
  if(scenario==='repeat'||scenario==='attempted'){
   const cards=readPhrases(storage).map(card=>card.id.endsWith('001')?{...card,hasReviewed:scenario==='repeat',nextReviewAt:new Date(Date.now()-86400000).toISOString(),reviews:scenario==='repeat'?[{eventId:'completed-review',exerciseId:card.id+'-sentence',rating:'good' as const,practicedAt:new Date(Date.now()-2*86400000).toISOString(),nextReviewAt:new Date(Date.now()-86400000).toISOString()}]:[],attempts:scenario==='attempted'?[{event_id:'unfinished',exercise_id:card.id+'-sentence',input_mode:'flashcard' as const,answer:null,ai_result:null,self_rating:'good' as const,prompt:card.japanese,reference:card.english,practiced_at:new Date(Date.now()-86400000).toISOString()}]:[]}:card)
   storage.setItem('',JSON.stringify({version:1,phrases:cards}))
  }
  if(scenario==='priority'){
   const cards=readPhrases(storage).map(card=>({...card,attempts:[0,1,2].map(index=>({event_id:`seed-${card.id}-${index}`,exercise_id:card.id+'-manual',input_mode:'flashcard' as const,answer:null,ai_result:null,self_rating:card.materials?'good' as const:'again' as const,prompt:card.japanese,reference:card.english,practiced_at:new Date(Date.now()-index*1000).toISOString()}))}))
   storage.setItem('',JSON.stringify({version:1,phrases:cards}))
  }
  if(scenario==='future'){const cards=readPhrases(storage).map(card=>({...card,hasReviewed:true,nextReviewAt:'2099-01-01T00:00:00Z'}));storage.setItem('',JSON.stringify({version:1,phrases:cards}))}
 }
}
window.fetch=async()=>{throw Error('Network prohibited in Review fixture')}
export function Fixture(){
 const [cards,setCards]=useState(()=>readPhrases(storage)),[screen,setScreen]=useState('review'),[selected,setSelected]=useState<StoredPhrase>()
 const refresh=()=>setCards(readPhrases(storage))
 return <div className="app"><header className="header">SpeakRecall</header><main className="main"><p className="form-note">{['repeat','attempted'].includes(scenario)?'ASA-59':scenario==='grammar'?'ASA-57':scenario==='priority'?'ASA-55':'ASA-54'} モック検証・通信なし</p><p className="form-note">保存済み履歴 {cards.reduce((n,c)=>n+(c.attempts?.length??0),0)}件 · 予定更新 {cards.reduce((n,c)=>n+(c.reviews?.length??0),0)}件</p>{scenario==='grammar'&&<p className="form-note">タグ付き履歴 {cards.flatMap(card=>card.attempts??[]).filter(item=>item.grammar).length}件 · 最終問題ID {cards.flatMap(card=>card.attempts??[]).at(-1)?.question_id??'なし'}</p>}{screen==='review'?<ReviewDeck cards={cards} owner={owner} aiAllowed={false} onAdd={()=>setScreen('add')} onPhrases={()=>setScreen('library')} onMaterialsUpdated={async()=>{throw Error('AI not allowed')}} onAttempts={async(card,attempts,complete)=>{saveLocalAttempts(storage,card.id,attempts,complete,true);refresh()}}/>:screen==='add'?<ManualCardForm onSave={draft=>{const card=savePhrase(storage,draft);refresh();return card}} onHome={()=>setScreen('review')} onPractice={card=>{setSelected(card);setScreen('practice')}}/>:screen==='practice'&&selected?<PracticeSession key={selected.id} phrase={selected} sessionOwner={owner} sessionKind="individual" onHome={()=>setScreen('review')} onAttempts={async(attempts,complete)=>{saveLocalAttempts(storage,selected.id,attempts,complete,false);refresh()}}/>:<MyPhrases cards={cards} onHome={()=>setScreen('review')} onPractice={card=>{setSelected(card);setScreen('practice')}} onEdit={()=>{}} onDetail={()=>{}} onDelete={async()=>{}}/>}</main><BottomNav current={screen} onHome={()=>{refresh();setScreen('review')}} onAdd={()=>setScreen('add')} onPhrases={()=>{refresh();setScreen('library')}}/></div>
}
createRoot(document.getElementById('root')!).render(<Fixture/> )
