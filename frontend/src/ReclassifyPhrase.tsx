import {uiText as t,useUiLanguage} from "./uiLanguage";
import LoadingLabel from './LoadingLabel'
import {useEffect,useRef,useState} from 'react'
import LearningChoiceEditor from './LearningChoiceEditor'
import {classifyExpression,generateMaterials} from './api'
import type {ClassificationProposal,LearningChoice,PhraseSuggestion} from './api'
import type {StoredPhrase} from './phraseStorage'
import {newId} from './ids'
import {normalizePracticeType} from './practiceTypes'
type Props={card:StoredPhrase;onSave:(materials:PhraseSuggestion)=>Promise<unknown>;onDone:()=>void}
export default function ReclassifyPhrase({card,onSave,onDone}:Props){
 useUiLanguage();
 const [choice,setChoice]=useState<LearningChoice>({practiceType:normalizePracticeType(card.materials?.practice_type??'reaction'),targetExpression:card.materials?.target_structure??card.english,replaceablePart:''})
 const [proposal,setProposal]=useState<ClassificationProposal>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[job]=useState(newId),[operation,setOperation]=useState<'propose'|'save'>('save')
 const pending=useRef<AbortController|null>(null)
 useEffect(()=>()=>{pending.current?.abort()},[])
 async function perform(task:(signal:AbortSignal)=>Promise<void>){
  if(pending.current)return
  const controller=new AbortController();pending.current=controller;setBusy(true);setError('')
  try{await task(controller.signal)}catch(cause){if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'処理できませんでした。')}
  finally{if(pending.current===controller){pending.current=null;setBusy(false)}}
 }
 function propose(){if(pending.current)return;setOperation('propose');void perform(async signal=>{const result=await classifyExpression(card.japanese,card.context,card.english,signal,job);if(signal.aborted)return;setProposal(result);setChoice({practiceType:result.practiceType,targetExpression:result.targetExpression,replaceablePart:result.replaceablePart})})}
 function save(){
  const confirmed={...choice,targetExpression:choice.targetExpression.trim(),replaceablePart:choice.replaceablePart.trim()}
  if(!confirmed.targetExpression||(confirmed.practiceType==='pattern'&&!confirmed.replaceablePart)){setError('学習する構文・表現と入れ替える部分を確認してください。');return}
  if(pending.current)return
  setOperation('save')
  void perform(async signal=>{const materials=await generateMaterials(card.japanese,card.context,card.english,signal,job,confirmed);if(signal.aborted)return;await onSave(materials);onDone()})
 }
 return <section><button className="back-button" onClick={onDone}>← {t("フレーズの詳細")}</button><h1 className="small-heading">{t("学び方を変更")}</h1><div className="phrase-form"><div className="phrase-source"><p>{card.japanese}</p><p lang="en">{card.english}</p></div><p className="form-note">{t("確認した分類で教材を再生成します。元のカード・復習予定・履歴は保持します。生成開始でAIカード枠を1枚分使用します。")}</p><button className="button button-secondary" disabled={busy} onClick={propose} aria-busy={busy&&operation==='propose'}><LoadingLabel busy={busy&&operation==='propose'}>{t("AIの分類提案を見る")}</LoadingLabel></button><LearningChoiceEditor value={choice} onChange={setChoice} proposal={proposal} disabled={busy}/>{error&&<p role="alert" className="form-error">{t(error)}</p>}<button className="button button-primary" disabled={busy} onClick={save} aria-busy={busy&&operation==='save'}><LoadingLabel busy={busy&&operation==='save'}>{busy&&operation==='save'?t("生成中…"):t("この学び方で教材を再生成")}</LoadingLabel></button></div></section>
}
