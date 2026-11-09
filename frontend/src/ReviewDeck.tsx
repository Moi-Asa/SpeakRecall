import {useState} from 'react'
import PracticeSession from './PracticeSession'
import {dueCards} from './reviewQueue'
import {resumableCard,browserCheckpointStorage} from './practiceSessionStorage'
import type {StoredPhrase,SavedAttempt} from './phraseStorage'
import type {PhraseSuggestion} from './api'
type Props={cards:StoredPhrase[];owner:string;onAdd:()=>void;onPhrases:()=>void;onAttempts:(card:StoredPhrase,records:SavedAttempt[],complete:boolean)=>Promise<void>;onMaterialsUpdated:(id:string,materials:PhraseSuggestion)=>Promise<StoredPhrase>;aiAllowed:boolean}
export default function ReviewDeck({cards,owner,onAdd,onPhrases,onAttempts,onMaterialsUpdated,aiAllowed}:Props){
 const [queue]=useState(()=>{
  const due=dueCards(cards),resume=resumableCard(browserCheckpointStorage,owner,'review',due,true)
  return resume?[resume,...due.filter(card=>card.id!==resume.id)]:due
 })
 const [index,setIndex]=useState(0)
 const phrase=queue[index]
 if(!cards.length)return <section className="review-empty"><h1>Add your first phrase</h1><button className="button button-primary" onClick={onAdd}>＋ Add Phrase</button></section>
 if(!phrase)return <section className="review-empty"><h1>All done!</h1><p className="form-note">You're all caught up.</p><button className="button button-secondary" onClick={onPhrases}>Phrases</button></section>
 return <><p className="form-note review-progress">{queue.length-index} {queue.length-index===1?'phrase':'phrases'} left</p><PracticeSession key={phrase.id} compact phrase={phrase} sessionOwner={owner} sessionKind="review" scheduledSession onHome={onPhrases} onMaterialsUpdated={onMaterialsUpdated} aiAllowed={aiAllowed} onAttempts={(records,complete)=>onAttempts(phrase,records,complete)} onComplete={()=>setIndex(current=>current+1)}/></>
}
