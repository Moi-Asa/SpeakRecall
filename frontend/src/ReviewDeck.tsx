import ContextHint from './ContextHint';
import {uiText as t,useUiLanguage} from './uiLanguage'
import {useState} from 'react'
import Celebration from './Celebration'
import ChatGptLink from './ChatGptLink'
import PracticeSession from './PracticeSession'
import {dueCards} from './reviewQueue'
import {resumableCard,browserCheckpointStorage} from './practiceSessionStorage'
import type {StoredPhrase,SavedAttempt} from './phraseStorage'
import type {PhraseSuggestion} from './api'
import {samplePhrase} from '../../shared/samplePhrase'
/** An empty library offers one ready-made card; adding it is the learner's choice. */
function FirstPhrase({onAdd,onSample}:{onAdd:()=>void;onSample?:()=>Promise<void>}){
 useUiLanguage()
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 async function add(){
  if(busy||!onSample)return
  setBusy(true);setError('')
  try{await onSample()}catch{setError('見本を追加できませんでした。接続を確認してお試しください。')}
  finally{setBusy(false)}
 }
 return <section className="review-empty"><h1>{t("最初のフレーズを追加しましょう")}</h1><ContextHint id="navigation"/>{onSample&&<div className="sample-phrase"><span>{t("見本")}</span><p>{samplePhrase.japanese}</p></div>}{error&&<p className="form-error" role="alert">{t(error)}</p>}<div className="review-empty-actions">{onSample&&<button className="button button-primary" disabled={busy} aria-busy={busy} onClick={()=>{void add()}}>{t("見本で始める")}</button>}<button className={`button ${onSample?'button-secondary':'button-primary'}`} disabled={busy} onClick={onAdd}>＋ {t("フレーズ追加")}</button></div></section>
}
/** Each card starts from its latest version and keeps it until the card ends. */
function DeckCard({cards,queued,...props}:{cards:StoredPhrase[];queued:StoredPhrase}&Omit<Parameters<typeof PracticeSession>[0],'phrase'|'compact'>){
 const [phrase]=useState(()=>cards.find(card=>card.id===queued.id)??queued)
 return <PracticeSession {...props} compact phrase={phrase}/>
}
type Props={cards:StoredPhrase[];owner:string;onRefresh?:()=>Promise<void>;onAdd:()=>void;onSample?:()=>Promise<void>;onPhrases:()=>void;onAttempts:(card:StoredPhrase,records:SavedAttempt[],complete:boolean)=>Promise<void>;onMaterialsUpdated:(id:string,materials:PhraseSuggestion)=>Promise<StoredPhrase>;aiAllowed:boolean}
export default function ReviewDeck({cards,owner,onRefresh,onAdd,onSample,onPhrases,onAttempts,onMaterialsUpdated,aiAllowed}:Props){
 useUiLanguage()
 const [queue]=useState(()=>{
  const due=dueCards(cards),resume=resumableCard(browserCheckpointStorage,owner,'review',due,true)
  return resume?[resume,...due.filter(card=>card.id!==resume.id)]:due
 })
 const [index,setIndex]=useState(0),[round,setRound]=useState(0),[skipped,setSkipped]=useState(0)
 const phrase=queue[index]
 if(!cards.length)return <FirstPhrase onAdd={onAdd} onSample={onSample}/>
 if(!phrase)return <section className="review-empty review-done">{(!skipped||index>skipped)&&<Celebration burst={index>skipped}/>}<div className="review-done-text"><h1>{t(skipped&&index===skipped?"復習を記録できませんでした":"復習完了")}</h1><p>{skipped?t("記録できなかったフレーズが{count}件あります。",{count:skipped}):t("今の復習はすべて終わりました。")}</p></div><div className="review-done-actions">{(!skipped||index>skipped)&&<ChatGptLink className="button button-primary chatgpt-link"/>}<button className="button button-secondary" onClick={onPhrases}>{t("フレーズ一覧")}</button></div></section>
 return <><p className="form-note review-progress" aria-label={queue.length-index===1?t('残り1フレーズ'):t('残り{count}フレーズ',{count:queue.length-index})} role="img"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="9" width="16" height="11" rx="2.5"/><path d="M6.5 5.8h11M9 3h6"/></svg>{queue.length-index}</p><DeckCard key={`${phrase.id}:${round}`} cards={cards} queued={phrase} onSkip={()=>{setSkipped(count=>count+1);setIndex(current=>current+1)}} onRestart={async()=>{await onRefresh?.();setRound(count=>count+1)}} sessionOwner={owner} sessionKind="review" scheduledSession onHome={onPhrases} onMaterialsUpdated={onMaterialsUpdated} aiAllowed={aiAllowed} onAttempts={(records,complete)=>onAttempts(phrase,records,complete)} onComplete={()=>setIndex(current=>current+1)}/></>
}
