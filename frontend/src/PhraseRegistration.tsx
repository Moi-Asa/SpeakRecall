import GlassButton from './GlassButton';
import ContextHint from './ContextHint';
import {uiText as t,useUiLanguage} from "./uiLanguage";
import LoadingLabel from './LoadingLabel'
import Disclosure from './Disclosure'
import ChatGptLink from './ChatGptLink'
import {registrationPlan,detectLanguage,registrationActionLabel,englishInput,paraphraseLevels,wordInput} from './registrationLanguage'
import {setCardInput,type ParaphraseSet} from '../../shared/domain/paraphraseSet.ts'
import type {InputLanguage,PromptLanguage,ParaphraseLevel} from './registrationLanguage'
import ExpressionInsight from './InsightDisclosure'
import {selectedInsight,savedInsight} from './expressionInsight'
import ManualCardForm from './ManualCardForm'
import LearningChoiceEditor from './LearningChoiceEditor'
import {newId} from './ids'
import { RequestCache, registrationKey } from './registrationCache'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { generateMaterials, suggestExpressions, generateJapanesePrompt, generateEnglishPrompt, generateParaphraseSet } from './api'
import type { ExpressionOption, ExpressionSuggestions, PhraseSuggestion, LearningChoice, JapanesePrompt, EnglishPrompt } from './api'
import type { PhraseDraft, StoredPhrase } from './phraseStorage'
import type {GenerationInput} from './generationQueue'
import {spentQuota} from '../../shared/aiQuota'
import type {ApiUsage} from '../../shared/apiContract'

type Props = { onQueue?: (input:GenerationInput)=>Promise<StoredPhrase>; onSave: (phrase: PhraseDraft, saveId?: string) => StoredPhrase | Promise<StoredPhrase>; onPractice: (phrase: StoredPhrase) => void; onHome: () => void; aiAllowed?: boolean; usage?: ApiUsage|null; manualDefault?: boolean }
export default function PhraseRegistration(props:Props){
 const {language}=useUiLanguage(),spent=spentQuota(props.usage);
 const [mode,setMode]=useState<'ai'|'manual'>(props.manualDefault?'manual':'ai'),[draft,setDraft]=useState('')
 return <><div className="mode-switch" data-guide="mode" role="group" aria-label={t("登録方法")}><button type="button" aria-pressed={mode==='ai'} disabled={props.aiAllowed===false} onClick={()=>setMode('ai')}>{t("AIで作成")}</button><button type="button" aria-pressed={mode==='manual'} onClick={()=>setMode('manual')}>{t("手動で登録")}</button></div>{spent&&<p className="quota-note" role="status">{t('今月のAI枠 {used} / {limit} · {date}に戻ります',{used:spent.used,limit:spent.limit,date:spent.reset[language]})}</p>}{mode==='manual'?<ManualCardForm onSave={props.onSave} onPractice={props.onPractice} onHome={props.onHome}/>:<AIRegistration {...props} input={draft} setInput={setDraft}/>}</>
}
function AIRegistration({ onSave, onPractice, onHome, onQueue, input, setInput }: Props & {input:string;setInput:(value:string)=>void}) {
 useUiLanguage();
  const [step, setStep] = useState<'input' | 'confirm' | 'learning' | 'saved'>('input')
  const [language,setLanguage]=useState<InputLanguage>('auto')
  // English input still makes a Japanese question by default; cardLanguage is what the current draft uses.
  const [promptLanguage,setPromptLanguage]=useState<PromptLanguage>('ja')
  const [cardLanguage,setCardLanguage]=useState<PromptLanguage>('ja')
  const [level,setLevel]=useState<ParaphraseLevel>('b1')
  const [cardLevel,setCardLevel]=useState<ParaphraseLevel>('b1')
  // Paraphrase set: upgrade candidates for a plain word; each chosen word becomes its own card.
  const [set,setSet]=useState<ParaphraseSet|null>(null),[picked,setPicked]=useState<string[]>([]),setIds=useRef(new Map<string,string>())
  const [other,setOther]=useState('')
  const [fromEnglish,setFromEnglish]=useState(false)
  const [promptBasis,setPromptBasis]=useState('')
  const [pairReviewed,setPairReviewed]=useState(false)
  const [promptNote,setPromptNote]=useState('')
  const [japanese, setJapanese] = useState('')
  const [context, setContext] = useState('')
  const [english, setEnglish] = useState('')
  const [options, setOptions] = useState<ExpressionOption[]>([])
  const [selected, setSelected] = useState('')
  const [choice,setChoice]=useState<LearningChoice|null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [progress,setProgress]=useState('')
  const saveIds=useRef(new Map<string,string>())
  const [saved, setSaved] = useState<StoredPhrase | null>(null)
  const pending = useRef<AbortController | null>(null)
  const [generationId, setGenerationId] = useState(newId)
  const [cache] = useState(() => ({ suggestions: new RequestCache<ExpressionSuggestions>(), materials: new RequestCache<PhraseSuggestion>(), japanese:new RequestCache<JapanesePrompt>(), english:new RequestCache<EnglishPrompt>() }))
  const heading = useRef<HTMLHeadingElement>(null)
  const japaneseField = useRef<HTMLTextAreaElement>(null)
  const englishField = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if(step==='input')japaneseField.current?.focus({preventScroll:true});else heading.current?.focus({preventScroll:true}) }, [step])
  useEffect(() => () => { const controller = pending.current; pending.current = null; controller?.abort() }, [])

  async function perform(task: (signal: AbortSignal) => Promise<void>) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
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
    let plan
    try{plan=registrationPlan(input,language,other)}catch(e){setError(e instanceof Error?e.message:'入力を確認してください。');japaneseField.current?.focus();return}
    setError('');setOptions([]);setSelected('');setChoice(null);setPromptNote('');setFromEnglish(plan.fromEnglish);setPairReviewed(false)
    const next:PromptLanguage=plan.operation==='reverse'?promptLanguage:'ja';setCardLanguage(next);setCardLevel(level);setSet(null);setIds.current.clear()
    if(plan.operation==='confirm'){
      setJapanese(plan.japanese);setEnglish(plan.english);setPromptBasis(plan.english);setStep('confirm');return
    }
    if(plan.operation==='reverse'){
      setEnglish(plan.english)
      if(next==='paraphrase'&&wordInput(plan.english,language)){const base=plan.english;void perform(async signal=>{setProgress('言い換えの候補を作る');const result=await generateParaphraseSet(base,context.trim(),level,signal,generationId);if(signal.aborted)return;setSet(result);setPicked([result.options[0].word]);setStep('confirm')});return}
      void prepareQuestion(plan.english,next,level);return
    }
    setJapanese(plan.japanese)
    void perform(async(signal)=>{
      setProgress('英文候補を準備中…')
      const result=await cache.suggestions.request(registrationKey(plan.japanese,context),()=>suggestExpressions(plan.japanese,context.trim(),signal,generationId))
      if(signal.aborted)return
      setOptions([result.main,...result.alternatives]);setEnglish(result.main.english);setSelected(result.main.english);setStep('confirm')
    })
  }
  async function prepareQuestion(original:string,target:PromptLanguage,targetLevel:ParaphraseLevel=cardLevel){
    if(target==='ja'){await prepareJapanese(original);return}
    await perform(async(signal)=>{
      setProgress(target==='paraphrase'?'言い換えの問題を準備中…':'英語の設問を準備中…')
      const result=await cache.english.request(registrationKey(original,context,target,targetLevel),()=>generateEnglishPrompt(original,context.trim(),signal,generationId,target==='paraphrase'?targetLevel:undefined))
      if(signal.aborted)return
      setJapanese(result.prompt);setPromptNote(result.explanation);setPromptBasis(original);setPairReviewed(false);setStep('confirm')
    })
  }
  async function prepareJapanese(original:string){
    await perform(async(signal)=>{
      setProgress('日本語の設問を準備中…')
      const result=await cache.japanese.request(registrationKey(original,context),()=>generateJapanesePrompt(original,context.trim(),signal,generationId))
      if(signal.aborted)return
      setJapanese(result.japanese);setPromptNote(result.explanation);setPromptBasis(original);setPairReviewed(false);setStep('confirm')
    })
  }

  function save(event: FormEvent) {
    event.preventDefault()
    if (pending.current) return
    if(set){
      if(!picked.length){setError('覚える語を選んでください。');return}
      if(!onQueue){setError('ログインしてください。');return}
      const queue=onQueue
      void perform(async signal=>{
        let last:StoredPhrase|null=null
        for(const option of set.options.filter(item=>picked.includes(item.word))){
          // One id per word keeps a retried save from creating the same card twice.
          if(!setIds.current.has(option.word))setIds.current.set(option.word,newId())
          last=await queue({...setCardInput(set,option),context:context.trim(),generationId:setIds.current.get(option.word)!,promptLanguage:'paraphrase',paraphraseLevel:cardLevel})
          if(signal.aborted)return
        }
        if(last){setSaved(last);setStep('saved')}
      })
      return
    }
    if (!english.trim()) { setError('英語のフレーズを入力してください。'); englishField.current?.focus(); return }
    if(!japanese.trim()){setError(cardLanguage==='paraphrase'?'言い換えの問題を入力してください。':cardLanguage==='en'?'英語の設問を入力してください。':'日本語の設問を入力してください。');return}
    if(fromEnglish&&english.trim()!==promptBasis&&!pairReviewed){setError(cardLanguage==='paraphrase'?'変更した英文と言い換えの問題の対応を確認するか、作り直してください。':cardLanguage==='en'?'変更した英文と英語設問の対応を確認するか、英語設問を作り直してください。':'変更した英文と日本語設問の対応を確認するか、日本語を作り直してください。');return}
    if(step==='confirm'){void perform(signal=>generateAndSave(signal));return}
    if(!choice||!choice.targetExpression.trim()||(choice.practiceType==='pattern'&&!choice.replaceablePart.trim())){setError('学習する構文・表現と入れ替える部分を確認してください。');return}
    const confirmed={...choice,targetExpression:choice.targetExpression.trim(),replaceablePart:choice.replaceablePart.trim()}
    void perform(signal=>generateAndSave(signal,confirmed))
  }
  function customizeLearning(){
    if(!english.trim()){setError('英語のフレーズを入力してください。');englishField.current?.focus();return}
    // Optional manual override. Default save lets Terra choose metadata with the exercises.
    setChoice({practiceType:'reaction',targetExpression:english.trim(),replaceablePart:''})
    setError('');setStep('learning')
  }
  async function generateAndSave(signal:AbortSignal,confirmed?:LearningChoice){
    if(onQueue){const card=await onQueue({japanese:japanese.trim(),context:context.trim(),english:english.trim(),generationId,choice:confirmed,insight:selectedInsight(options.find(option=>option.english===selected),english.trim()),...(cardLanguage!=='ja'?{promptLanguage:cardLanguage}:{}),...(cardLanguage==='paraphrase'?{paraphraseLevel:cardLevel}:{})});if(!signal.aborted){setSaved(card);setStep('saved')}return}
    const key=registrationKey(japanese,context,english,JSON.stringify([confirmed??'automatic',cardLanguage,cardLevel]))
    setProgress('応用5問・会話2問を準備しています…')
    const materials=await cache.materials.request(key,()=>generateMaterials(japanese.trim(),context.trim(),english.trim(),signal,generationId,confirmed,undefined,cardLanguage,cardLanguage==='paraphrase'?cardLevel:undefined))
    if(signal.aborted)return
    setProgress('フレーズを保存しています…')
    const saveId=saveIds.current.get(key)??newId();saveIds.current.set(key,saveId)
    try{
      const stored=await onSave({japanese:japanese.trim(),context:context.trim(),english:english.trim(),explanation:materials.explanation,materials:{...materials,expressionInsight:selectedInsight(options.find(option=>option.english===selected),english.trim())??materials.expressionInsight}},saveId)
      setSaved(stored);setStep('saved')
    }catch{
      throw new Error('保存できませんでした。入力と生成済みの教材は保持しています。同じ内容で保存を再試行してください。教材は再生成しません。')
    }
  }
  const chosen = options.find((option) => option.english === selected)
  return (
    <section className={`registration registration-${step}`}>
      <button className="back-button" onClick={onHome}>← {t("復習")}</button>
      <div className="registration-heading"><h1 ref={heading} tabIndex={-1}>{t(step === 'input' ? 'フレーズ追加' : step === 'confirm' ? '英文を確認' : step==='learning'?'学び方を選ぶ':'保存しました')}</h1>{(step==='input'||step==='saved')&&<ChatGptLink compact/>}</div>
      {step === 'input' ? (
        <form className="phrase-form" onSubmit={continueRegistration} noValidate aria-busy={loading}>
          <div className="field"><label htmlFor="phrase-input">{t("フレーズ")} <span>{t("日本語・英語どちらでも")}</span></label><textarea ref={japaneseField} id="phrase-input" rows={2} value={input} onChange={event=>{setInput(event.target.value);setError('')}} placeholder={t("日本語または英語を入力")} maxLength={2000} required disabled={loading} aria-invalid={!!error}/></div>
          <Disclosure title={t("会話の場面・判定を調整する（任意）")}>
          <div className="field"><label htmlFor="input-language">{t("入力言語")}</label><select id="input-language" value={language} onChange={e=>setLanguage(e.target.value as InputLanguage)} disabled={loading}><option value="auto">{t("自動判定（")}{detectLanguage(input).language==='en'?t("英語"):t("日本語")}）</option><option value="ja">{t("日本語として使う")}</option><option value="en">{t("英語として使う")}</option></select></div>
          <div className="field"><label htmlFor="context">{t("会話の場面")} <span>{t("会話の場面・任意")}</span></label><textarea id="context" value={context} onChange={event=>setContext(event.target.value)} placeholder={t("例：友達に週末の出来事を話している")} maxLength={2000} disabled={loading}/></div>
          <div className="field"><label htmlFor="paired-input">{t("もう一方の言語")}<span>{t("日本語と英語の両方がある場合・任意")}</span></label><textarea id="paired-input" value={other} onChange={event=>setOther(event.target.value)} maxLength={2000} disabled={loading}/></div>
          <p className="form-note">{t("短文や日英混在の判定はここで変更できます。両方入力すると、AIに言い換えさせず確認へ進みます。")}</p><p className="form-note">{t("手動登録はAI枠を使いません。AI枠は保存時に1枚分を使用し、教材の再試行では追加消費しません。")}</p></Disclosure>
          {englishInput(input,language)&&!other.trim()&&<div className="question-choice"><div className="mode-switch" role="group" aria-label={t("設問の言語")}><button type="button" aria-pressed={promptLanguage==='ja'} disabled={loading} onClick={()=>setPromptLanguage('ja')}>{t("日本語")}</button><button type="button" aria-pressed={promptLanguage==='en'} disabled={loading} onClick={()=>setPromptLanguage('en')}>{t("英語")}</button><button type="button" aria-pressed={promptLanguage==='paraphrase'} disabled={loading} onClick={()=>setPromptLanguage('paraphrase')}>{t("言い換え")}</button></div>{promptLanguage==='paraphrase'&&<select aria-label={t("言い換えのレベル")} value={level} onChange={e=>setLevel(e.target.value as ParaphraseLevel)} disabled={loading}>{paraphraseLevels.map(item=><option key={item.value} value={item.value}>{t(item.label)}</option>)}</select>}</div>}
          {input.trim()&&detectLanguage(input).ambiguous&&language==='auto'&&<p className="form-note">{t("短文や日英混在の場合は、上の補助項目で判定を変更できます。")}</p>}
          {error && <p id="phrase-error" className="form-error" role="alert">{t(error)}</p>}
          <GlassButton primary type="submit" loading={loading} thinking={t("準備中…")}>{promptLanguage==='paraphrase'&&englishInput(input,language)&&!other.trim()&&wordInput(input,language)?t('言い換えの候補を作る'):t(registrationActionLabel(input,language,other,promptLanguage))}</GlassButton>
        </form>
      ) : step === 'confirm' && set ? (
        <form className="phrase-form" onSubmit={save} noValidate aria-busy={loading}>
          <fieldset className="rating-group" disabled={loading}><legend>{t('{base} の言い換え',{base:set.base})}</legend>{set.options.map(option=><label className="rating-option expression-option" key={option.word}><input type="checkbox" checked={picked.includes(option.word)} onChange={e=>{setError('');setPicked(list=>e.target.checked?[...list,option.word]:list.filter(word=>word!==option.word))}}/><span><strong lang="en">{option.word}</strong><small lang="en">{option.nuance}</small><small lang="en">{option.example}</small></span></label>)}</fieldset>
          {error && <p className="form-error" role="alert">{t(error)}</p>}
          <div className="actions"><GlassButton primary type="submit" loading={loading}>{loading ? t("保存中…") : t('{count}枚を保存して教材を準備',{count:picked.length})}</GlassButton><button className="text-button" type="button" disabled={loading} onClick={() => { setError(''); setSet(null); setStep('input') }}>{t("入力内容を修正")}</button></div>
        </form>
      ) : step === 'confirm' ? (
        <form className="phrase-form" onSubmit={save} noValidate aria-busy={loading}>
          <div className="field"><label htmlFor="recall-japanese">{t(cardLanguage==='paraphrase'?"言い換えの復習用問題":cardLanguage==='en'?"英語の復習用設問":"日本語の復習用設問")}<span>{t("編集できます")}</span></label><textarea id="recall-japanese" value={japanese} onChange={e=>{setJapanese(e.target.value);setError('')}} disabled={loading} maxLength={1000}/></div>

          <div className="field"><label htmlFor="english">{t("英語")} <span>{t("自由に編集できます・必須")}</span></label><textarea ref={englishField} id="english" lang="en" value={english} onChange={(event) => { setEnglish(event.target.value); setSelected(''); setPairReviewed(false); setError('') }} required maxLength={2000} disabled={loading} aria-invalid={!!error} aria-describedby="english-hint" /><p className="form-note" id="english-hint">{t("英文は編集できます。教材は保存後に準備します。")}</p></div>
          {fromEnglish&&english.trim()!==promptBasis&&<div><p className="form-note">{t(cardLanguage==='paraphrase'?"英文を編集しました。言い換えの問題も対応しているか確認してください。":cardLanguage==='en'?"英文を編集しました。英語設問も対応しているか確認してください。":"英文を編集しました。日本語設問も対応しているか確認してください。")}</p><button className="text-button" type="button" disabled={loading} onClick={()=>{void prepareQuestion(english.trim(),cardLanguage)}} aria-busy={loading}><LoadingLabel busy={loading}>{t(cardLanguage==='paraphrase'?"言い換えの問題を作り直す":cardLanguage==='en'?"英語設問を作り直す":"日本語設問を作り直す")}</LoadingLabel></button><label className="form-note"><input type="checkbox" checked={pairReviewed} onChange={e=>setPairReviewed(e.target.checked)} disabled={loading}/>{t(cardLanguage==='paraphrase'?"変更後の英文と言い換えの問題の対応を確認しました":cardLanguage==='en'?"変更後の英文と英語設問の対応を確認しました":"変更後の英文と日本語設問の対応を確認しました")}</label></div>}
          <Disclosure title={t("表現のポイント・詳細設定")}>{promptNote&&(!fromEnglish||english.trim()===promptBasis)&&<p className="form-note">{promptNote}</p>}          {options.length > 0 && <Disclosure title={t("別の英語表現を選ぶ（任意）")}><fieldset className="rating-group" disabled={loading}><legend>{t("覚えたい表現を選んでください")}</legend>{options.map((option, index) => <label className="rating-option expression-option" key={option.english}><input type="radio" name="expression" checked={selected === option.english} onChange={() => { setSelected(option.english); setEnglish(option.english); setError('') }} /><span><strong lang="en">{option.english}</strong><small>{index === 0 ? t("メイン表現 · ") : ''}{option.explanation}</small></span></label>)}</fieldset></Disclosure>}{context.trim()&&<div className="phrase-source"><h2>{t("会話の場面")}</h2><p>{context}</p></div>}<ExpressionInsight key={selected} value={selectedInsight(chosen,english)}/>{chosen&&<p>{chosen.explanation}</p>}<button className="button button-secondary" type="button" disabled={loading} onClick={customizeLearning}>{t("学び方を変更する")}</button></Disclosure>
          {error && <p className="form-error" role="alert">{t(error)}</p>}
          <div className="actions"><GlassButton primary type="submit" loading={loading}>{loading ? t("保存中…") : t("保存")}</GlassButton><button className="text-button" type="button" disabled={loading} onClick={() => { setError(''); setStep('input') }}>{t("入力内容を修正")}</button></div>
        </form>
      ) : step==='learning'&&choice?(
        <form className="phrase-form" onSubmit={save} noValidate aria-busy={loading}>
          <div className="phrase-source"><p>{japanese}</p><p lang="en">{english}</p></div>
          <p className="form-note">{t("通常は保存時にAIが分類と学習対象を決めます。ここでは自分で指定できます。追加のAI呼び出しはありません。")}</p><Disclosure title={t("学び方を編集する")}><LearningChoiceEditor value={choice} onChange={setChoice} disabled={loading}/></Disclosure>
          {error&&<p role="alert" className="form-error">{t(error)}</p>}
          <GlassButton primary type="submit" loading={loading}>{loading?t("保存中…"):t("この学び方で保存する")}</GlassButton>
          <button className="button button-secondary" type="button" disabled={loading} onClick={()=>{setStep('confirm');setChoice(null);setError('')}}>{t("英文を修正")}</button>
        </form>
      ) : saved && (
        <div className="phrase-form">
          <div className="phrase-source saved-phrase-summary"><h2>{t("保存したフレーズ")}</h2><p lang="en">{saved.english}</p><p>{saved.japanese}</p>{saved.materials&&<Disclosure title={t("表現のポイント・学習する構文")}><p>{saved.explanation}</p><p lang="en">{saved.materials.target_structure}</p></Disclosure>}</div>
          <ContextHint id="generation"/><ExpressionInsight value={savedInsight(saved.materials?.expressionInsight,saved.english)}/><p className="form-note" role="status" aria-live="polite" aria-atomic="true">{t("フレーズを保存しました。")}{["pending","processing"].includes(saved.materialStatus??"")?t("練習問題を準備中です。元のフレーズはすぐに練習できます。"):""}</p>
          <div className="actions"><button className="button button-primary" onClick={() => onPractice(saved)}>{t("このフレーズを練習")}</button><button className="button button-secondary" onClick={() => { setInput('');setOther('');setLanguage('auto');setCardLanguage('ja');setSet(null);setPicked([]);setIds.current.clear();cache.english.clear();setFromEnglish(false);setPromptBasis('');setPairReviewed(false);setPromptNote('');setJapanese(''); setContext(''); setEnglish(''); setOptions([]); setSelected(''); setSaved(null); setGenerationId(newId()); saveIds.current.clear(); cache.suggestions.clear(); cache.materials.clear();cache.japanese.clear(); setChoice(null);setError(''); setStep('input') }}>{t("続けて追加")}</button></div>
        </div>
      )}
      <p className="sr-only" role="status" aria-live="polite">{loading ? progress : ''}</p>
    </section>
  )
}
