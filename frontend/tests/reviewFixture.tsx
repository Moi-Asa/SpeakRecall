import {useState} from 'react'
import {createRoot} from 'react-dom/client'
import PracticeSession from '../src/PracticeSession'
import MyPhrases from '../src/MyPhrases'
import PhraseDetail from '../src/PhraseDetail'
import BottomNav from '../src/BottomNav'
import {exerciseByStage,sentenceExercise} from '../src/practiceModel'
import {dueCards} from '../src/reviewQueue'
import {savePhrase,readPhrases,saveLocalAttempts} from '../src/phraseStorage'
import type {StoredPhrase} from '../src/phraseStorage'
import '../src/index.css'
import '../src/App.css'
const m=new Map<string,string>(),storage={getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v)}}
const fiveAttempts = new URLSearchParams(location.search).has('fiveAttempts')
for(const [japanese,english] of (fiveAttempts ? [['次のカード','Next card.']] : [['一枚目','First.'],['二枚目','Second.']]))savePhrase(storage,{japanese,english,context:'テスト場面です。',source:'manual',materials:null,explanation:''})
if(fiveAttempts)savePhrase(storage,{japanese:'もう一度言ってもらえますか',english:sentenceExercise.reference,context:'',explanation:'丁寧な依頼',materials:{english:sentenceExercise.reference,explanation:'丁寧な依頼',target_structure:sentenceExercise.structure,sentence_practice:sentenceExercise,variations:[exerciseByStage.fluency,{...exerciseByStage.fluency,prompt:'それを書いてもらいましょう',reference:'Could you write that down, please?'},{...exerciseByStage.fluency,prompt:'単語を説明してもらいましょう',reference:'Could you explain that word, please?'}],conversation_practice:exerciseByStage.transfer}})
window.fetch=async()=>{throw Error('Unexpected network request')}
export function Fixture(){
 const [cards,setCards]=useState(()=>readPhrases(storage)),[queue,setQueue]=useState<StoredPhrase[]>([]),[index,setIndex]=useState(0),[screen,setScreen]=useState('home'),[individual,setIndividual]=useState<StoredPhrase>()
 const home=()=>{setCards(readPhrases(storage));setScreen('home')}
 return <div className="app"><main className="main"><p className="form-note">{fiveAttempts?'ASA-52':'ASA-27'} モック検証・通信なし</p>{screen==='home'?<><h1>Today's Review</h1><p>{dueCards(cards).length} phrases</p>{dueCards(cards).length===0&&<p>You're all caught up!</p>}<button className="button button-primary" disabled={dueCards(cards).length===0} onClick={()=>{setQueue(dueCards(cards).sort((a,b)=>Number(!!b.materials)-Number(!!a.materials)));setIndex(0);setScreen('review')}}>Start Practice →</button><button className="text-button" onClick={()=>setScreen('library')}>My Phrases →</button></>:screen==='review'?<><p>{index+1} / {queue.length} phrases</p>{fiveAttempts&&<p role="status">保存済み履歴 {cards.reduce((total,card)=>total+(card.attempts?.length??0),0)}件・復習予定更新 {cards.reduce((total,card)=>total+(card.reviews?.length??0),0)}件</p>}<PracticeSession key={queue[index].id} phrase={queue[index]} aiAllowed={false} onHome={home} onAttempts={async(attempts,complete)=>{saveLocalAttempts(storage,queue[index].id,attempts,complete,true);setCards(readPhrases(storage))}} onComplete={()=>{if(index+1<queue.length)setIndex(index+1);else setScreen('done')}}/></>:screen==='library'?<MyPhrases cards={cards} onHome={home} onPractice={card=>{setIndividual(card);setScreen('individual')}} onEdit={()=>{}} onDelete={async()=>{}} onDetail={card=>{setIndividual(card);setScreen('detail')}}/>:screen==='detail'&&individual?<PhraseDetail card={individual} load={async offset=>[...(readPhrases(storage).find(card=>card.id===individual.id)?.attempts??[])].slice(offset,offset+50)} onBack={()=>{setCards(readPhrases(storage));setScreen('library')}}/>:screen==='individual'?<PracticeSession phrase={individual} onHome={home} aiAllowed={false} onAttempts={async(attempts,complete)=>{saveLocalAttempts(storage,individual!.id,attempts,complete,false)}}/>:<><h1>All done!</h1><button onClick={home}>← Home</button></>}</main><BottomNav current={screen} onHome={home} onPhrases={()=>{setCards(readPhrases(storage));setScreen('library')}} onLogout={()=>{}}/></div>
}
createRoot(document.getElementById('root')!).render(<Fixture/> )
