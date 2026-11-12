import {uiText as t,useUiLanguage} from './uiLanguage'
import {useState} from 'react'
import PracticeSession from './PracticeSession'
import {dueCards} from './reviewQueue'
import {resumableCard,browserCheckpointStorage} from './practiceSessionStorage'
import type {StoredPhrase,SavedAttempt} from './phraseStorage'
import type {PhraseSuggestion} from './api'
type Props={cards:StoredPhrase[];owner:string;onAdd:()=>void;onPhrases:()=>void;onAttempts:(card:StoredPhrase,records:SavedAttempt[],complete:boolean)=>Promise<void>;onMaterialsUpdated:(id:string,materials:PhraseSuggestion)=>Promise<StoredPhrase>;aiAllowed:boolean}
export default function ReviewDeck({cards,owner,onAdd,onPhrases,onAttempts,onMaterialsUpdated,aiAllowed}:Props){
 useUiLanguage()
 const [queue]=useState(()=>{
  const due=dueCards(cards),resume=resumableCard(browserCheckpointStorage,owner,'review',due,true)
  return resume?[resume,...due.filter(card=>card.id!==resume.id)]:due
 })
 const [index,setIndex]=useState(0)
 const phrase=queue[index]
 if(!cards.length)return <section className="review-empty"><h1>{t("最初のフレーズを追加しましょう")}</h1><button className="button button-primary" onClick={onAdd}>＋ {t("フレーズ追加")}</button></section>
 if(!phrase)return <section className="review-empty"><h1>{t("復習完了")}</h1><p className="form-note">{t("今の復習はすべて終わりました。")}</p><button className="button button-secondary" onClick={onPhrases}>{t("フレーズ一覧")}</button></section>
 return <><p className="form-note review-progress">{queue.length-index===1?t('残り1フレーズ'):t('残り{count}フレーズ',{count:queue.length-index})}</p><PracticeSession key={phrase.id} compact phrase={phrase} sessionOwner={owner} sessionKind="review" scheduledSession onHome={onPhrases} onMaterialsUpdated={onMaterialsUpdated} aiAllowed={aiAllowed} onAttempts={(records,complete)=>onAttempts(phrase,records,complete)} onComplete={()=>setIndex(current=>current+1)}/></>
}
