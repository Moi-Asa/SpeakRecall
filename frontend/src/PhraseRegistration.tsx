import ExpressionInsight from './InsightDisclosure'
import {selectedInsight,savedInsight} from './expressionInsight'
import ManualCardForm from './ManualCardForm'
import LearningChoiceEditor from './LearningChoiceEditor'
import {newId} from './ids'
import { RequestCache, registrationKey } from './registrationCache'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { generateMaterials, suggestExpressions, classifyExpression } from './api'
import type { ExpressionOption, ExpressionSuggestions, PhraseSuggestion, LearningChoice, ClassificationProposal } from './api'
import type { PhraseDraft, StoredPhrase } from './phraseStorage'

type Props = { onSave: (phrase: PhraseDraft, saveId?: string) => StoredPhrase | Promise<StoredPhrase>; onPractice: (phrase: StoredPhrase) => void; onHome: () => void; aiAllowed?: boolean; manualDefault?: boolean }
export default function PhraseRegistration(props:Props){
 const [mode,setMode]=useState<'ai'|'manual'>(props.manualDefault?'manual':'ai')
 return <><div className="mode-switch" role="group" aria-label="登録方法"><button type="button" aria-pressed={mode==='ai'} disabled={props.aiAllowed===false} onClick={()=>setMode('ai')}>AI Generate</button><button type="button" aria-pressed={mode==='manual'} onClick={()=>setMode('manual')}>Manual</button></div>{mode==='manual'?<ManualCardForm onSave={props.onSave} onPractice={props.onPractice} onHome={props.onHome}/>:<AIRegistration {...props}/>}</>
}
function AIRegistration({ onSave, onPractice, onHome }: Props) {
  const [step, setStep] = useState<'input' | 'confirm' | 'learning' | 'saved'>('input')
  const [japanese, setJapanese] = useState('')
  const [context, setContext] = useState('')
  const [english, setEnglish] = useState('')
  const [options, setOptions] = useState<ExpressionOption[]>([])
  const [selected, setSelected] = useState('')
  const [choice,setChoice]=useState<LearningChoice|null>(null)
  const [proposal,setProposal]=useState<ClassificationProposal>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [progress,setProgress]=useState('')
  const [elapsed,setElapsed]=useState(0)
  const saveIds=useRef(new Map<string,string>())
  useEffect(()=>{if(!loading)return;const started=Date.now();const timer=setInterval(()=>setElapsed(Math.floor((Date.now()-started)/1000)),1000);return()=>clearInterval(timer)},[loading])
  const [saved, setSaved] = useState<StoredPhrase | null>(null)
  const pending = useRef<AbortController | null>(null)
  const [generationId, setGenerationId] = useState(newId)
  const [cache] = useState(() => ({ suggestions: new RequestCache<ExpressionSuggestions>(), classification:new RequestCache<ClassificationProposal>(), materials: new RequestCache<PhraseSuggestion>() }))
  const heading = useRef<HTMLHeadingElement>(null)
  const japaneseField = useRef<HTMLTextAreaElement>(null)
  const englishField = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if(step==='input')japaneseField.current?.focus();else heading.current?.focus() }, [step])
  useEffect(() => () => { const controller = pending.current; pending.current = null; controller?.abort() }, [])

  async function perform(task: (signal: AbortSignal) => Promise<void>) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setElapsed(0)
    setLoading(true)
    setProgress('処理中…')
    setError('')
    const timer = setTimeout(() => controller.abort(), 65000)
    try { await task(controller.signal) }
    catch (cause) { if (pending.current === controller) setError(cause instanceof Error ? cause.message : '処理できませんでした。もう一度お試しください。') }
    finally {
      clearTimeout(timer)
      if (pending.current === controller) { pending.current = null; setLoading(false) }
    }
  }
  function continueRegistration(event: FormEvent) {
    event.preventDefault()
    if (pending.current) return
    if (!japanese.trim()) { setError('日本語のフレーズを入力してください。'); japaneseField.current?.focus(); return }
    setError('')
    if (english.trim()) {
      // A supplied expression is adopted without any automatic AI suggestion/check.
      setOptions([]); setSelected(''); setStep('confirm'); return
    }
    void perform(async (signal) => {
      setProgress('英文を提案しています…')
      const result = await cache.suggestions.request(registrationKey(japanese, context), () => suggestExpressions(japanese.trim(), context.trim(), signal, generationId))
      if (signal.aborted) return
      setOptions([result.main, ...result.alternatives])
      setEnglish(result.main.english)
      setSelected(result.main.english)
      setStep('confirm')
    })
  }
  function save(event: FormEvent) {
    event.preventDefault()
    if (pending.current) return
    if (!english.trim()) { setError('英語のフレーズを入力してください。'); englishField.current?.focus(); return }
    if(step==='confirm'){
      void perform(async signal=>{
        const result=await proposeLearning(signal)
        if(signal.aborted)return
        await generateAndSave(signal,{practiceType:result.practiceType,targetExpression:result.targetExpression,replaceablePart:result.replaceablePart})
      });return
    }
    if(!choice||!choice.targetExpression.trim()||(choice.practiceType==='pattern'&&!choice.replaceablePart.trim())){setError('学習する構文・表現と入れ替える部分を確認してください。');return}
    const confirmed={...choice,targetExpression:choice.targetExpression.trim(),replaceablePart:choice.replaceablePart.trim()}
    void perform(signal=>generateAndSave(signal,confirmed))
  }
  async function proposeLearning(signal:AbortSignal){
    setProgress('学び方を確認しています…')
    return cache.classification.request(registrationKey(japanese,context,english),()=>classifyExpression(japanese.trim(),context.trim(),english.trim(),signal,generationId))
  }
  function customizeLearning(){
    if(!english.trim()){setError('英語のフレーズを入力してください。');englishField.current?.focus();return}
    void perform(async signal=>{
      const result=await proposeLearning(signal)
      if(signal.aborted)return
      setProposal(result);setChoice({practiceType:result.practiceType,targetExpression:result.targetExpression,replaceablePart:result.replaceablePart});setStep('learning')
    })
  }
  async function generateAndSave(signal:AbortSignal,confirmed:LearningChoice){
    const key=registrationKey(japanese,context,english,JSON.stringify(confirmed))
    setProgress('応用5問・会話2問を準備しています…')
    const materials=await cache.materials.request(key,()=>generateMaterials(japanese.trim(),context.trim(),english.trim(),signal,generationId,confirmed))
    if(signal.aborted)return
    setProgress('フレーズを保存しています…')
    const saveId=saveIds.current.get(key)??newId();saveIds.current.set(key,saveId)
    try{
      const stored=await onSave({japanese:japanese.trim(),context:context.trim(),english:english.trim(),explanation:materials.explanation,materials:{...materials,expressionInsight:selectedInsight(options.find(option=>option.english===selected),english.trim())}},saveId)
      setSaved(stored);setStep('saved')
    }catch{
      throw new Error('保存できませんでした。入力と生成済みの教材は保持しています。同じ内容で保存を再試行してください。教材は再生成しません。')
    }
  }
  const chosen = options.find((option) => option.english === selected)
  return (
    <section className="registration">
      <button className="back-button" onClick={onHome}>← Review</button>
      <h1 ref={heading} tabIndex={-1}>{step === 'input' ? 'Add a phrase' : step === 'confirm' ? 'Make it yours.' : step==='learning'?'Choose how to learn.':'Phrase saved.'}</h1>
      {step === 'input' ? (
        <form className="phrase-form" onSubmit={continueRegistration} noValidate aria-busy={loading}>
          <div className="field"><label htmlFor="japanese">Japanese <span>言いたかった日本語・必須</span></label><textarea ref={japaneseField} id="japanese" autoFocus rows={2} value={japanese} onChange={(event) => { setJapanese(event.target.value); setError('') }} placeholder="例：結局行かなかった" maxLength={1000} required disabled={loading} aria-invalid={!!error} aria-describedby={error ? 'phrase-error' : undefined} /></div>
          <details><summary>会話の場面・英語を入力する（任意）</summary><div className="field"><label htmlFor="context">Context <span>会話の場面・任意</span></label><textarea id="context" value={context} onChange={(event) => setContext(event.target.value)} placeholder="例：友達に週末の出来事を話している" maxLength={2000} disabled={loading} /></div>
          <div className="field"><label htmlFor="input-english">English <span>覚えたい英語表現・任意</span></label><textarea id="input-english" lang="en" value={english} onChange={(event) => setEnglish(event.target.value)} placeholder="例：I ended up not going." maxLength={2000} disabled={loading} /></div>
          <p className="form-note">Englishを入力すると、そのまま確認へ進みます。空欄の場合だけAIが表現を提案します。</p></details>
          {error && <p id="phrase-error" className="form-error" role="alert">{error}</p>}
          <button className="button button-primary" disabled={loading}>{loading ? '表現を提案中…' : english.trim() ? 'Continue' : 'Generate English'}</button>
        </form>
      ) : step === 'confirm' ? (
        <form className="phrase-form" onSubmit={save} noValidate aria-busy={loading}>
          <div className="phrase-source"><h2>言いたかった日本語</h2><p>{japanese}</p>{context.trim() && <><h2>会話の場面</h2><p>{context}</p></>}</div>
          {options.length > 0 && <details><summary>別の英語表現を選ぶ（任意）</summary><fieldset className="rating-group" disabled={loading}><legend>覚えたい表現を選んでください</legend>{options.map((option, index) => <label className="rating-option expression-option" key={option.english}><input type="radio" name="expression" checked={selected === option.english} onChange={() => { setSelected(option.english); setEnglish(option.english); setError('') }} /><span><strong lang="en">{option.english}</strong><small>{index === 0 ? 'メイン表現 · ' : ''}{option.explanation}</small></span></label>)}</fieldset></details>}
          <div className="field"><label htmlFor="english">English <span>自由に編集できます・必須</span></label><textarea ref={englishField} id="english" lang="en" value={english} onChange={(event) => { setEnglish(event.target.value); setSelected(''); setError('') }} required maxLength={2000} disabled={loading} aria-invalid={!!error} aria-describedby="english-hint" /><p className="form-note" id="english-hint">入力した英文は勝手に変更しません。「保存」でこの英文の教材を生成・保存します。学び方は必要に応じて変更できます。</p></div>
          <ExpressionInsight key={selected} value={selectedInsight(chosen,english)}/>{chosen&&<div className="phrase-source"><h2>表現のポイント</h2><p>{chosen.explanation}</p></div>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="actions"><button className="button button-primary" disabled={loading}>{loading ? '保存の準備中…' : '保存'}</button><button className="button button-secondary" type="button" disabled={loading} onClick={customizeLearning}>学び方を変更する（任意）</button><button className="button button-secondary" type="button" disabled={loading} onClick={() => { setError(''); setStep('input') }}>入力内容を修正</button></div>
        </form>
      ) : step==='learning'&&choice?(
        <form className="phrase-form" onSubmit={save} noValidate aria-busy={loading}>
          <div className="phrase-source"><p>{japanese}</p><p lang="en">{english}</p></div>
          <LearningChoiceEditor value={choice} onChange={setChoice} proposal={proposal} disabled={loading}/>
          {error&&<p role="alert" className="form-error">{error}</p>}
          <button className="button button-primary" disabled={loading}>{loading?'保存の準備中…':'この学び方で保存する'}</button>
          <button className="button button-secondary" type="button" disabled={loading} onClick={()=>{setStep('confirm');setChoice(null);setError('')}}>英文を修正</button>
        </form>
      ) : saved && (
        <div className="phrase-form">
          <div className="phrase-source"><h2>保存したフレーズ</h2><p lang="en">{saved.english}</p><p>{saved.japanese}</p><h2>表現のポイント</h2><p>{saved.explanation}</p><h2>学習する構文・表現</h2><p lang="en">{saved.materials?.target_structure}</p></div>
          <ExpressionInsight value={savedInsight(saved.materials?.expressionInsight,saved.english)}/><p className="form-note">フレーズを保存しました。</p>
          <div className="actions"><button className="button button-primary" onClick={() => onPractice(saved)}>Practice now</button><button className="button button-secondary" onClick={onHome}>Reviewに戻る</button><button className="button button-secondary" onClick={() => { setJapanese(''); setContext(''); setEnglish(''); setOptions([]); setSelected(''); setSaved(null); setGenerationId(newId()); saveIds.current.clear(); cache.suggestions.clear(); cache.classification.clear(); cache.materials.clear(); setChoice(null);setProposal(undefined); setError(''); setStep('input') }}>続けて追加</button></div>
        </div>
      )}
      <p className="form-note" role="status" aria-live="polite">{loading ? `${progress}（${elapsed}秒）` : ''}</p>{loading&&<p className="form-note">この画面でお待ちください。通信状況によって時間がかかることがあります。入力内容は保持しています。</p>}
    </section>
  )
}
