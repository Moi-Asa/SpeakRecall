import ContextHint from './ContextHint';
import PracticeProgress from './PracticeProgress';
import {MotionText,AmbientResponse} from './MotionText'
import {practicePresentation} from '../../shared/domain/practicePresentation'
import VoiceFeedback from './VoiceFeedback'
import {historySaveQueue} from '../../shared/historySaveQueue'
import type {PracticeState} from './practiceModel'
import {voiceGradeColor,type VoiceAssessment} from '../../shared/voice'
import {uiText as t,useUiLanguage} from "./uiLanguage";
import {reviewSaveFailure} from './reviewSaveFailure'
import type {ReviewSaveFailure} from './reviewSaveFailure'
import LoadingLabel from './LoadingLabel'
import {newId} from './ids'
import {restoreSession,saveSession,clearSession,attemptEventId,browserCheckpointStorage} from './practiceSessionStorage'
import type {SessionKind} from './practiceSessionStorage'
import type {Attempt} from './practiceModel'
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { generateMaterials, classifyExpression } from './api'
import LearningChoiceEditor from './LearningChoiceEditor'
import type { PhraseSuggestion,LearningChoice,ClassificationProposal } from './api'
import SpeakingAnswer from './SpeakingAnswer'
import WebVoiceAnswer from './WebVoiceAnswer'
import { ratings, createInitialState, practiceReducer, expectedQuestions, MAX_ATTEMPTS } from './practiceModel'

import type { StoredPhrase, SavedAttempt } from './phraseStorage'



export default function PracticeSession({ onSkip, onRestart, onHome, phrase, onMaterialsUpdated, onReview, onComplete, onAttempts, aiAllowed=true,compact=false,sessionOwner,sessionKind='individual',scheduledSession=false }: { onSkip?:()=>void; onRestart?:()=>Promise<void>; onHome: () => void; phrase?: StoredPhrase; onMaterialsUpdated?: (id: string, materials: PhraseSuggestion) => StoredPhrase|Promise<StoredPhrase>; onReview?: (attempt:Attempt,eventId:string)=>Promise<void>; aiAllowed?:boolean;compact?:boolean;sessionOwner?:string;sessionKind?:SessionKind;scheduledSession?:boolean; onComplete?:()=>void;onAttempts?:(attempts:SavedAttempt[],complete:boolean)=>Promise<void> }) {
 useUiLanguage();
  const [restored]=useState(()=>phrase&&sessionOwner?restoreSession(browserCheckpointStorage,sessionOwner,sessionKind,phrase,scheduledSession):null)
  const [state, dispatch] = useReducer(practiceReducer, phrase, (saved) => restored?.state??createInitialState('flashcard', saved,sessionKind==='review'&&scheduledSession))
  const [showGuide,setShowGuide]=useState(false),[ambient,setAmbient]=useState(0)
  const [voiceResult,setVoiceResult]=useState<{key:string;result:VoiceAssessment;text:string}|null>(null)
  const [checkpointError,setCheckpointError]=useState(false)
  const [generationId]=useState(newId)
  const [generationStarted,setGenerationStarted]=useState(false)
  const [choice,setChoice]=useState<LearningChoice|null>(null)
  const [proposal,setProposal]=useState<ClassificationProposal>()
  const [reviewError,setReviewError]=useState(false)
  const [reviewFailure,setReviewFailure]=useState<ReviewSaveFailure|null>(null)
  const [retried,setRetried]=useState(false),[leaving,setLeaving]=useState(false)
  const [reviewPending,setReviewPending]=useState(0)
  const sessionId=useRef(restored?.sessionId??newId())
  type Snapshot={state:PracticeState;sessionId:string}
  const saves=useRef<ReturnType<typeof historySaveQueue<Snapshot>>|null>(null)
  const callbacks=useRef({onReview,onComplete,onAttempts})
  useEffect(()=>{callbacks.current={onReview,onComplete,onAttempts}},[onReview,onComplete,onAttempts])
  useLayoutEffect(()=>{
    if(!sessionOwner||!phrase)return
    let failed=false
    try{saveSession(browserCheckpointStorage,sessionOwner,sessionKind,phrase,scheduledSession,sessionId.current,state)}
    catch{failed=true}
    let active=true
    void Promise.resolve().then(()=>{if(active)setCheckpointError(failed)})
    return()=>{active=false}
  },[state,sessionOwner,sessionKind,phrase,scheduledSession])
  useEffect(()=>{
    const completedReviews=new Set<string>()
    const queue=historySaveQueue<Snapshot>(async snapshot=>{
      const {state:saved,sessionId}=snapshot
      const {onReview,onAttempts}=callbacks.current
      if(onAttempts){
        const records=saved.attempts.map((attempt,index)=>({
          recall_context:attempt.recall_context,...(attempt.practiceMethods?.length?{practiceMethods:attempt.practiceMethods}:{}),
          ...(attempt.question_id?{question_id:attempt.question_id,category:attempt.category,grammar:attempt.grammar??null}:{}),
          event_id:attemptEventId(sessionId,index),exercise_id:attempt.exerciseId,input_mode:'flashcard' as const,answer:null,ai_result:null,self_rating:attempt.rating,
          ...(['recalled','not_yet'].includes(attempt.rating)?{is_recalled:attempt.rating==='recalled',session_id:sessionId}:{}),
          prompt:attempt.prompt??'',reference:attempt.reference??'',practiced_at:attempt.practicedAt!
        }))
        await onAttempts(records,saved.phase==='complete')
      }else if(onReview&&saved.phase==='complete'){
        const index=saved.attempts.length-1,attempt=saved.attempts[index],eventId=attemptEventId(sessionId,index)
        if(attempt?.phraseId&&!completedReviews.has(eventId)){await onReview(attempt,eventId);completedReviews.add(eventId)}
      }
    },(status,snapshot,cause)=>{
      setReviewPending(status==='saving'?1:0)
      setReviewError(status==='error')
      setReviewFailure(status==='error'?reviewSaveFailure(cause):null)
      if(status==='saved'&&snapshot.state.phase==='complete'){
        if(sessionOwner)clearSession(browserCheckpointStorage,sessionOwner,sessionKind)
        callbacks.current.onComplete?.()
      }
    })
    saves.current=queue
    return()=>{queue.dispose();if(saves.current===queue)saves.current=null}
  },[sessionOwner,sessionKind])
  useEffect(()=>{
    if(state.attempts.length)saves.current?.enqueue(`${sessionId.current}:${state.attempts.length}`,{state,sessionId:sessionId.current})
  },[state,sessionOwner,sessionKind])
  const [generating, setGenerating] = useState(false)
  const [generationError, setGenerationError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => { const request = pending.current; pending.current = null; request?.abort() }, [])

  async function addVariations() {
    if (phrase?.materialStatus&&phrase.source==='ai'&&!phrase.materials)return
    if (!phrase || !onMaterialsUpdated || (!aiAllowed&&!generationStarted) || pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setGenerating(true);setGenerationStarted(true)
    setGenerationError('')
    const timeout = setTimeout(() => controller.abort(), 65000)
    try {
      if(!choice){
        const result=await classifyExpression(phrase.japanese,phrase.context,phrase.english,controller.signal,generationId)
        if(pending.current!==controller||controller.signal.aborted)return
        setProposal(result);setChoice({practiceType:result.practiceType,targetExpression:result.targetExpression,replaceablePart:result.replaceablePart});return
      }
      const confirmed={...choice,targetExpression:choice.targetExpression.trim(),replaceablePart:choice.replaceablePart.trim()}
      if(!confirmed.targetExpression||(confirmed.practiceType==='pattern'&&!confirmed.replaceablePart))throw new Error('学習する構文・表現と入れ替える部分を確認してください。')
      const materials = await generateMaterials(phrase.japanese, phrase.context, phrase.english, controller.signal, generationId,confirmed)
      if (pending.current !== controller || controller.signal.aborted) return
      const updated = await onMaterialsUpdated(phrase.id, materials)
      sessionId.current=newId();dispatch({ type: 'replace-lesson', phrase: updated })
    } catch (cause) {
      if (pending.current === controller) setGenerationError(cause instanceof Error ? cause.message : '応用問題を追加できませんでした。もう一度お試しください。')
    } finally {
      clearTimeout(timeout)
      if (pending.current === controller) { pending.current = null; setGenerating(false) }
    }
  }
  // The saved position would bring the same refusal back next time.
  async function leave(restart:boolean){
    if(leaving)return
    setLeaving(true);saves.current?.dispose()
    if(sessionOwner)clearSession(browserCheckpointStorage,sessionOwner,sessionKind)
    if(restart&&onRestart)await onRestart()
    else (onSkip??onHome)()
  }
  const heading = useRef<HTMLHeadingElement>(null)
  const progressTotal=expectedQuestions(state)
  const exercise = state.exercise
  const presentation=practicePresentation(state.kind,exercise,phrase?.context)


  useEffect(() => { heading.current?.focus() }, [state.attempts.length, state.phase])

  return (
    <section className={`practice immersive-review ${compact?"review-practice":""}`}>
      <AmbientResponse signal={ambient}/>
      {!compact&&<button className="back-button" onClick={onHome}>← {t("復習")}</button>}
      <PracticeProgress current={state.phase==='complete'?progressTotal:state.attempts.length+1} total={progressTotal} label={`${t("問題")} · ${state.phase === 'complete' ? t("完了") : t('{current}問目 / 最大{max}問',{current:state.attempts.length+1,max:state.lesson.manual?1:MAX_ATTEMPTS})}`}/>
      {!compact&&state.phase==='complete'&&<h1 ref={heading} tabIndex={-1}>{t('練習完了')}</h1>}
      {state.phase === 'complete' && compact ? reviewError ? null : <p className="form-note">{t("練習を保存しています…")}</p> : state.phase === 'complete' ? (
        <div className="phrase-form">
          <p className="form-note">{state.lesson.manual ? t("カードの復習が完了しました。") : state.attempts.length >= MAX_ATTEMPTS ? t("今日はここまで。難しかった表現は、また練習しましょう。") : t("新しい場面での練習まで完了しました。")}</p>
          {state.attempts.map((item, index) => (
            <article className="phrase-source" key={`${index}-${item.exerciseId}`}>
              <h2>{index + 1}{t("問目")}</h2>
              <p lang="en">{item.structure}</p>
              <p>{ratings.find((rating) => rating.value === item.rating)?.label} · {ratings.find((rating) => rating.value === item.rating)?.description}</p>
            </article>
          ))}
          <p className="form-note">{onAttempts?t("練習履歴を保存します。"):onReview?t("自己評価を復習履歴に記録します。"):t("個別練習のため、復習予定は変更しません。")}</p>
          {!onComplete&&<div className="actions"><button className="button button-primary" onClick={onHome}>{t("復習に戻る")}</button><button className="button button-secondary" disabled={reviewPending>0||reviewError} onClick={() => {sessionId.current=newId();dispatch({ type: 'restart' })}}>{t("もう一度練習する")}</button></div>}
        </div>
      ) : (
        <div className="phrase-form">
          {!compact && (state.lesson.needsRegeneration || state.lesson.variations.length === 0) && <div className="missing-materials">
            <p className="form-note">{state.lesson.needsRegeneration ? t("保存教材が学習条件を満たしていません（解答の不一致・場面説明の長さなど）。元フレーズのみ復習できます。応用問題は教材を再生成してください。") : phrase?.source==='ai'&&!phrase.materials ? t("練習問題の準備が終わるまでは、元のフレーズを復習できます。") : state.lesson.manual ? t("手動カードは登録した日本語と英文だけで練習できます。") : t("このフレーズには異なる応用問題が保存されていません。")}</p>
            {onMaterialsUpdated && !(phrase?.materialStatus&&phrase.source==='ai'&&!phrase.materials) && <button className="button button-secondary" disabled={generating||(!aiAllowed&&!generationStarted)} onClick={addVariations} aria-busy={generating}><LoadingLabel busy={generating}>{generating ? t("生成中…") : choice?t("この学び方で教材を生成"):state.lesson.needsRegeneration ? t("教材を再生成して練習し直す") : state.lesson.manual ? t('AIで練習問題を追加') : t("応用5問・会話2問を追加して練習し直す")}</LoadingLabel></button>}
            {choice&&<LearningChoiceEditor value={choice} onChange={setChoice} proposal={proposal} disabled={generating}/>}
            {state.lesson.manual&&phrase?.source!=='ai'&&<p className="form-note">{t("AI教材を追加した場合のみ、月間AIカード枠を1枚分使用します。")}</p>}
            {!aiAllowed&&!generationStarted&&<p className="form-note">{t("AI教材の追加にはSupabase設定・ログインと利用枠が必要です。手動カードの練習は続けられます。")}</p>}
            {generationError && <p className="form-error" role="alert">{t(generationError)}</p>}
          </div>}
          {<><ContextHint key={`review-hint-${state.attempts.length}-${exercise.id}`} id="review" enabled={state.phase==='prompt'}/><MotionText key={`${state.attempts.length}-${exercise.id}`} className="review-question">
            <p className="question-label">{t('問題')}</p>
            {presentation.context&&<p className="form-note">{presentation.context}</p>}
            {exercise.partner&&<p className="review-partner" lang="en">“{exercise.partner}”</p>}
            <h1 ref={heading} tabIndex={-1}>{exercise.prompt}</h1>
          </MotionText>
          {showGuide&&<div className="review-guide"><p className="form-note">{t(presentation.instruction)}</p>{state.phase==='revealed'&&exercise.hint&&<p className="form-note">{exercise.hint}</p>}</div>}
          {showGuide && state.kind !== 'original' && (state.kind === 'variation' ? state.lesson.variations : state.lesson.conversations).length > 1 && <button className="text-button" disabled={generating || !!state.rating || reviewError} onClick={() => dispatch({type:'change-question'})}>{t("別の問題に切り替える")}</button>}
          {sessionKind==='review'&&phrase&&sessionOwner&&state.phase==='prompt'&&<WebVoiceAnswer key={`voice-${state.attempts.length}-${exercise.id}`} demoQuestion={sessionOwner==='local'?{prompt:exercise.prompt,reference:exercise.reference,target:exercise.structure,forms:phrase.materials?.target_forms??[],practice_type:phrase.materials?.practice_type??'pattern',context:exercise.context,partner:exercise.partner??''}:undefined} onAssessment={(result,text)=>{setVoiceResult({key:`${state.attempts.length}-${exercise.id}`,result,text});dispatch({type:'reveal'})}} owner={sessionOwner} card={phrase.id} exercise={exercise.id} disabled={generating||reviewError} onRate={value=>{dispatch({type:'reveal'});dispatch({type:'rate',value,practicedAt:new Date().toISOString()})}}/>}
          {state.phase==='revealed'&&voiceResult?.key===`${state.attempts.length}-${exercise.id}`&&<MotionText className="voice-result"><div role="status"><strong style={{color:voiceGradeColor(voiceResult.result.label)}}>AI: {t(voiceResult.result.label)}</strong><p lang="en" className="voice-preview">{voiceResult.text}</p><VoiceFeedback result={voiceResult.result}/></div></MotionText>}
          <fieldset className="practice-controls" disabled={generating || reviewError}><SpeakingAnswer showGuide={showGuide} onGood={()=>setAmbient(value=>value+1)} target={state.lesson.manual?undefined:exercise.structure} targetForms={phrase?.materials?.target_forms} flexibleTarget={phrase?.materials?.practice_type==='pattern'||!phrase} compact={compact} key={`${state.attempts.length}-${exercise.id}`} revealed={state.phase === 'revealed'} reference={exercise.reference} rating={state.rating ?? undefined} onReveal={() => dispatch({ type: 'reveal' })} onRate={(value) => dispatch({ type: 'rate', value,practicedAt:new Date().toISOString() })} />
</fieldset><button type="button" className="text-button review-help" aria-expanded={showGuide} onClick={()=>setShowGuide(value=>!value)}>{t(showGuide?'ヒントを閉じる':'学習のヒント')}</button></>}
        </div>
      )}
      {checkpointError&&<p role="alert" className="form-error">{t("中断位置をこの端末に保存できません。この画面を閉じると途中から再開できない可能性があります。")}</p>}
      {reviewPending>0&&<p className="form-note" role="status">{t("履歴を保存中…")}</p>}
      {reviewError&&<div><p className="form-error" role="alert">{t("復習履歴を保存できませんでした。")}{reviewFailure&&<><br/>{t(reviewFailure.message)}{reviewFailure.detail&&<><br/><small>{reviewFailure.detail}</small></>}</>}</p><div className="actions">{reviewFailure?.action==='restart'&&onRestart?<button className="button button-primary" disabled={leaving} onClick={()=>{void leave(true)}}>{t('最新の教材でやり直す')}</button>:reviewFailure?.action==='retry'&&<button className="button button-secondary" disabled={leaving} onClick={()=>{setRetried(true);saves.current?.retry()}}>{t("履歴の保存を再試行")}</button>}{(reviewFailure?.action!=='retry'||retried)&&<button className="button button-secondary" disabled={leaving} onClick={()=>{void leave(false)}}>{t(onSkip?'記録せずに次へ':'記録せずに終える')}</button>}</div></div>}    </section>
  )
}











