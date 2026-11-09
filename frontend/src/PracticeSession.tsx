import {newId} from './ids'
import {restoreSession,saveSession,clearSession,attemptEventId,browserCheckpointStorage} from './practiceSessionStorage'
import type {SessionKind} from './practiceSessionStorage'
import type {Attempt} from './practiceModel'
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { generateMaterials, classifyExpression } from './api'
import LearningChoiceEditor from './LearningChoiceEditor'
import type { PhraseSuggestion,LearningChoice,ClassificationProposal } from './api'
import SpeakingAnswer from './SpeakingAnswer'
import { ratings, createInitialState, practiceReducer, planNext, MAX_ATTEMPTS } from './practiceModel'

import type { StoredPhrase, SavedAttempt } from './phraseStorage'

const nextLabels = { recall: '元フレーズを確認する', fluency: '応用問題へ', transfer: 'ミニ会話へ進む', repair: '表現を確認する', complete: '練習を完了する' }

export default function PracticeSession({ onHome, phrase, onMaterialsUpdated, onReview, onComplete, onAttempts, aiAllowed=true,compact=false,sessionOwner,sessionKind='individual',scheduledSession=false }: { onHome: () => void; phrase?: StoredPhrase; onMaterialsUpdated?: (id: string, materials: PhraseSuggestion) => StoredPhrase|Promise<StoredPhrase>; onReview?: (attempt:Attempt,eventId:string)=>Promise<void>; aiAllowed?:boolean;compact?:boolean;sessionOwner?:string;sessionKind?:SessionKind;scheduledSession?:boolean; onComplete?:()=>void;onAttempts?:(attempts:SavedAttempt[],complete:boolean)=>Promise<void> }) {
  const [restored]=useState(()=>phrase&&sessionOwner?restoreSession(browserCheckpointStorage,sessionOwner,sessionKind,phrase,scheduledSession):null)
  const [state, dispatch] = useReducer(practiceReducer, phrase, (saved) => restored?.state??createInitialState('flashcard', saved,sessionKind==='review'&&scheduledSession))
  const [checkpointError,setCheckpointError]=useState(false)
  const [generationId]=useState(newId)
  const [generationStarted,setGenerationStarted]=useState(false)
  const [choice,setChoice]=useState<LearningChoice|null>(null)
  const [proposal,setProposal]=useState<ClassificationProposal>()
  const [reviewError,setReviewError]=useState(false)
  const [reviewPending,setReviewPending]=useState(0)
  const [reviewRetry,setReviewRetry]=useState(0)
  const sessionId=useRef(restored?.sessionId??newId())
  const reviewStatus=useRef(new Map<string,'pending'|'done'|'failed'>())
  const completionRun=useRef(false)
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
    if(state.attempts.length===0||completionRun.current)return
    completionRun.current=true
    const {onReview,onComplete,onAttempts}=callbacks.current
    let active=true
    async function finish(){
      setReviewPending(1)
      try{
        if(onAttempts){
          const records=state.attempts.map((attempt,index)=>{
            const eventId=attemptEventId(sessionId.current,index)
            return {recall_context:attempt.recall_context,...(attempt.practiceMethods?.length?{practiceMethods:attempt.practiceMethods}:{}),...(attempt.question_id?{question_id:attempt.question_id,category:attempt.category,grammar:attempt.grammar??null}:{}),event_id:eventId,exercise_id:attempt.exerciseId,input_mode:'flashcard' as const,answer:null,ai_result:null,self_rating:attempt.rating,prompt:attempt.prompt??'',reference:attempt.reference??'',practiced_at:attempt.practicedAt??new Date().toISOString()}
          })
          await onAttempts(records,state.phase==='complete')
        }
        else if(onReview&&state.phase==='complete')for(const [index,attempt] of state.attempts.slice(-1).entries()){
          const key=sessionId.current+':'+index
          if(!attempt.phraseId||reviewStatus.current.get(key)==='done')continue
          const eventId=attemptEventId(sessionId.current,index)
          await onReview(attempt,eventId)
          reviewStatus.current.set(key,'done')
        }
        if(active)setReviewError(false)
        if(active&&state.phase==='complete'){if(sessionOwner)clearSession(browserCheckpointStorage,sessionOwner,sessionKind);onComplete?.()}
      }catch{if(active){setReviewError(true);completionRun.current=false}}
      finally{if(active){setReviewPending(0);if(state.phase!=='complete')completionRun.current=false}}
    }
    void finish()
    return()=>{active=false;completionRun.current=false}
  },[state.phase,state.attempts,reviewRetry,sessionOwner,sessionKind])
  const [generating, setGenerating] = useState(false)
  const [generationError, setGenerationError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => { const request = pending.current; pending.current = null; request?.abort() }, [])

  async function addVariations() {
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
  const heading = useRef<HTMLHeadingElement>(null)
  const exercise = state.exercise
  const nextStage = planNext(state,0).stage

  useEffect(() => { heading.current?.focus() }, [state.attempts.length, state.phase])

  return (
    <section className={compact?"practice review-practice":"practice"}>
      {!compact&&<button className="back-button" onClick={onHome}>← Review</button>}
      <p className="form-note">{state.lesson.phraseId ? '登録フレーズ' : 'サンプル練習'} · {state.phase === 'complete' ? '完了' : `${state.attempts.length + 1}問目 / 最大${state.lesson.manual?1:MAX_ATTEMPTS}問`}</p>
      {!compact&&<h1 ref={heading} tabIndex={-1}>{state.phase === 'complete' ? 'Practice complete.' : exercise.title}</h1>}
      {state.phase === 'complete' && compact ? <p className="form-note">練習を保存しています…</p> : state.phase === 'complete' ? (
        <div className="phrase-form">
          <p className="form-note">{state.lesson.manual ? 'カードの復習が完了しました。' : state.completionReason === 'good-streak' ? 'Goodが2回連続しました。今回の練習は完了です。' : state.attempts.length >= MAX_ATTEMPTS ? '今日はここまで。難しかった表現は、また練習しましょう。' : '新しい場面での練習まで完了しました。'}</p>
          {state.attempts.map((item, index) => (
            <article className="phrase-source" key={`${index}-${item.exerciseId}`}>
              <h2>{index + 1}問目</h2>
              <p lang="en">{item.structure}</p>
              <p>{ratings.find((rating) => rating.value === item.rating)?.label} · {ratings.find((rating) => rating.value === item.rating)?.description}</p>
            </article>
          ))}
          <p className="form-note">{onAttempts?'練習履歴を保存します。':onReview?'自己評価を復習履歴に記録します。':'個別練習のため、復習予定は変更しません。'}</p>
          {!onComplete&&<div className="actions"><button className="button button-primary" onClick={onHome}>Reviewに戻る</button><button className="button button-secondary" disabled={reviewPending>0||reviewError} onClick={() => {completionRun.current=false;sessionId.current=newId();dispatch({ type: 'restart' })}}>もう一度練習する</button></div>}
        </div>
      ) : (
        <div className="phrase-form">
          {!compact && (state.lesson.needsRegeneration || state.lesson.variations.length === 0) && <div className="missing-materials">
            <p className="form-note">{state.lesson.needsRegeneration ? '保存教材が学習条件を満たしていません（解答の不一致・場面説明の長さなど）。元フレーズのみ復習できます。応用問題は教材を再生成してください。' : state.lesson.manual ? '手動カードは登録した日本語と英文だけで練習できます。' : 'このフレーズには異なる応用問題が保存されていません。'}</p>
            {onMaterialsUpdated && <button className="button button-secondary" disabled={generating||(!aiAllowed&&!generationStarted)} onClick={addVariations}>{generating ? '処理中…' : choice?'この学び方で教材を生成':state.lesson.needsRegeneration ? '教材を再生成して練習し直す' : state.lesson.manual ? 'Generate practice with AI' : '応用4問・会話2問を追加して練習し直す'}</button>}
            {choice&&<LearningChoiceEditor value={choice} onChange={setChoice} proposal={proposal} disabled={generating}/>}
            {state.lesson.manual&&<p className="form-note">AI教材を追加した場合のみ、月間AIカード枠を1枚分使用します。</p>}
            {!aiAllowed&&!generationStarted&&<p className="form-note">AI教材の追加にはSupabase設定・ログインと利用枠が必要です。手動カードの練習は続けられます。</p>}
            {generationError && <p className="form-error" role="alert">{generationError}</p>}
          </div>}
          {<>{compact?<div className="review-question">{exercise.partner&&<><p className="form-note">{exercise.context}</p><p lang="en">“{exercise.partner}”</p></>}<h1 ref={heading} tabIndex={-1}>{exercise.prompt}</h1>{state.phase==='revealed'&&exercise.hint&&<p className="form-note">{exercise.hint}</p>}</div>:<div className="phrase-source"><h2>会話の場面</h2><p>{exercise.context}</p>{exercise.partner && <><h2>相手の言葉</h2><p lang="en">“{exercise.partner}”</p></>}<h2>あなたの番</h2><p className="practice-question">{exercise.prompt}</p>{state.phase==='revealed'&&exercise.hint && <><h2>ヒント</h2><p>{exercise.hint}</p></>}</div>}
          {state.kind !== 'original' && (state.kind === 'variation' ? state.lesson.variations : state.lesson.conversations).length > 1 && <button className="button button-secondary" disabled={generating || !!state.rating || reviewPending > 0} onClick={() => dispatch({type:'change-question'})}>別の問題に切り替える</button>}
          <fieldset className="practice-controls" disabled={generating}><SpeakingAnswer compact={compact} key={`${state.attempts.length}-${exercise.id}`} revealed={state.phase === 'revealed'} reference={exercise.reference} rating={state.rating ?? undefined} onReveal={() => dispatch({ type: 'reveal' })} onRate={(value) => dispatch({ type: 'rate', value,practicedAt:new Date().toISOString() })} />
          {state.phase === 'revealed' && <><p className="form-note">{state.lesson.manual?'自己評価を選んで、このカードの復習を完了します。':'自己評価に合わせて次へ進みます。Goodが2回連続すると終了します。'}</p><button className="button button-primary" disabled={!state.rating} onClick={() => dispatch({ type: 'next',practicedAt:new Date().toISOString() })}>{state.rating ? nextLabels[nextStage] : '自己評価を選んでください'}</button></>}</fieldset></>}
        </div>
      )}
      {checkpointError&&<p role="alert" className="form-error">中断位置をこの端末に保存できません。この画面を閉じると途中から再開できない可能性があります。</p>}
      {reviewPending>0&&<p className="form-note" role="status">履歴を保存中…</p>}
      {reviewError&&<div><p className="form-error" role="alert">復習履歴を保存できませんでした。</p><button className="button button-secondary" onClick={()=>{for(const [index,status] of reviewStatus.current)if(status==='failed')reviewStatus.current.delete(index);setReviewError(false);setReviewRetry(value=>value+1)}}>履歴の保存を再試行</button></div>}    </section>
  )
}











