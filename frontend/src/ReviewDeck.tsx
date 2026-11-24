import ContextHint from './ContextHint';
import {uiText as t,useUiLanguage} from './uiLanguage'
import {useState} from 'react'
import Celebration from './Celebration'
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
 if(!cards.length)return <section className="review-empty"><h1>{t("最初のフレーズを追加しましょう")}</h1><ContextHint id="navigation"/><button className="button button-primary" onClick={onAdd}>＋ {t("フレーズ追加")}</button></section>
 if(!phrase)return <section className="review-empty review-done"><Celebration burst={index>0}/><div className="review-done-text"><h1>{t("復習完了")}</h1><p>{t("今の復習はすべて終わりました。")}</p></div><button className="button button-secondary" onClick={onPhrases}>{t("フレーズ一覧")}</button></section>
 return <><p className="form-note review-progress" aria-label={queue.length-index===1?t('残り1フレーズ'):t('残り{count}フレーズ',{count:queue.length-index})} role="img"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="9" width="16" height="11" rx="2.5"/><path d="M6.5 5.8h11M9 3h6"/></svg>{queue.length-index}</p><PracticeSession key={phrase.id} compact phrase={phrase} sessionOwner={owner} sessionKind="review" scheduledSession onHome={onPhrases} onMaterialsUpdated={onMaterialsUpdated} aiAllowed={aiAllowed} onAttempts={(records,complete)=>onAttempts(phrase,records,complete)} onComplete={()=>setIndex(current=>current+1)}/></>
}
