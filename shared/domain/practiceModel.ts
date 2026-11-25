import {masteryOf} from './mastery.ts'
import type {Mastery} from './mastery.ts'
import type {QuestionMetadata} from './grammar'
import { distinctVariations, hasValidLearningReferences } from './variationValidation.ts'
import type { StoredPhrase } from './phraseStorage'
// Shared session/history discriminator; voice capture and UI are future work.
export type LearningMode = 'flashcard' | 'voice'
export type PracticeStage = 'recall' | 'fluency' | 'transfer' | 'repair' | 'complete'
export type Evaluation = 'correct' | 'partial' | 'incorrect' | 'uncertain'
export type Exercise = QuestionMetadata & { id: string; structure: string; title: string; context: string; prompt: string; reference: string; partner?: string; hint?: string }
const structure = 'Could you …, please?'
export const exerciseByStage: Record<Exclude<PracticeStage, 'complete'>, Exercise> = {
  recall: { id: 'recall-repeat-request', structure, title: 'Guided recall', context: 'オンライン英会話で、先生の質問が聞き取れませんでした。', prompt: '「もう一度言ってもらえますか？」とお願いしてみましょう。', hint: '丁寧なお願いは Could you …, please? から。もう一度言う＝say that again。', reference: 'Could you say that again, please?' },
  fluency: { id: 'fluency-speak-slowly', structure, title: 'Variation practice', context: '先生の話すスピードが速く、ついていけません。', prompt: '「もう少しゆっくり話してもらえますか？」とお願いしましょう。', reference: 'Could you speak a little more slowly, please?' },
  transfer: { id: 'transfer-departure-time', structure, title: 'Mini conversation', context: '駅の窓口で、係員が説明した電車の出発時刻が聞き取れませんでした。', partner: 'Your train departs at six fifteen from platform four.', prompt: '時刻をもう一度教えてもらうために、英語で返答してください。', reference: 'Could you repeat the departure time, please?' },
  repair: { id: 'repair-repeat-request', structure, title: 'Try with a hint', context: '伝えたい内容とお願いの形を、もう一度確認しましょう。', prompt: '「その質問をもう一度言ってもらえますか？」と丁寧にお願いしましょう。', hint: 'Could you ＋ 動詞 ＋ 内容, please? の順番です。repeat the question を使ってみましょう。', reference: 'Could you repeat the question, please?' },
}
export const sentenceExercise: Exercise = { id: 'sentence-repeat-request', structure, title: 'Sentence practice', context: 'オンライン英会話で、先生の質問が聞き取れませんでした。', prompt: '「もう一度言ってもらえますか？」とお願いしてみましょう。', reference: 'Could you say that again, please?' }
export type ExerciseKind = 'original' | 'variation' | 'conversation'
export type PracticeLesson = { manual: boolean; needsRegeneration: boolean; variations: Exercise[]; conversations: Exercise[]; phraseId: string | null; initial: Exercise; byStage: Record<Exclude<PracticeStage, 'complete'>, Exercise> }
export function createLesson(phrase?: StoredPhrase): PracticeLesson {
  if (!phrase) return { manual: false, needsRegeneration: false, conversations: [exerciseByStage.transfer], phraseId: null, initial: sentenceExercise, byStage: exerciseByStage, variations: [
    exerciseByStage.fluency,
    { ...exerciseByStage.fluency, id: 'variation-write-down', prompt: '「それを書いてもらえますか？」とお願いしましょう。', reference: 'Could you write that down, please?' },
    { ...exerciseByStage.fluency, id: 'variation-explain', prompt: '「その単語を説明してもらえますか？」とお願いしましょう。', reference: 'Could you explain that word, please?' },
  ] }
  const material = phrase.materials
  if(!material){
    const initial:Exercise={id:`${phrase.id}-manual`,structure:phrase.english,title:'Flashcard',context:phrase.context||'登録した英文を声に出しましょう。',prompt:phrase.japanese,reference:phrase.english}
    return {manual:true,needsRegeneration:false,phraseId:phrase.id,initial,variations:[],conversations:[],byStage:{recall:initial,fluency:initial,transfer:initial,repair:initial}}
  }
  const candidates = material.variations ?? [{ ...material.sentence_practice, structure: material.target_structure }]
  const variations = distinctVariations(candidates, phrase.japanese, phrase.english, material.practice_type)
  const base: Exercise = { id: `${phrase.id}-sentence`, structure: material.target_structure, title: 'Sentence practice', context: phrase.context || '登録したフレーズを声に出しましょう。', prompt: phrase.japanese, reference: phrase.english }
  // Incomplete legacy materials can practice only the original question/answer pair.
  const usable = hasValidLearningReferences(material) &&
    material.english === phrase.english && material.conversation_practice.context.length <= 80
  if (!usable) return { manual: true, needsRegeneration: true, phraseId: phrase.id,
    initial: base, variations: [], conversations: [], byStage: { recall: base, fluency: base, transfer: base, repair: base } }
  return {
    manual: false,
    needsRegeneration: false,
    // An untagged question is identified by its place in the saved list, not in the filtered one.
    variations: variations.map(item => ({ id: item.question_id?`${phrase.id}-${item.question_id}`:`${phrase.id}-variation-${candidates.indexOf(item)}`, ...(item.question_id?{question_id:item.question_id,category:item.category,grammar:item.grammar??null,...(item.practiceMethods?.length?{practiceMethods:item.practiceMethods}:{})}:{}), title: material.practice_type === 'reaction' || material.practice_type === 'fixed_phrase' ? 'Situation practice' : 'Variation practice', structure: item.structure, context: material.practice_type && material.practice_type !== 'pattern' ? '場面に合う表現を声に出しましょう。' : base.context, prompt: item.prompt, reference: item.reference })),
    conversations: (material.conversations ?? [material.conversation_practice]).map((item,index) => ({...item,id:item.question_id?`${phrase.id}-${item.question_id}`:`${phrase.id}-conversation-${index}`,structure:material.target_structure,title:'Mini conversation'})),
    phraseId: phrase.id,
    initial: base,
    byStage: {
      recall: { ...base, id: `${phrase.id}-recall`, title: 'Guided recall', hint: `使う表現：${material.target_structure}` },
      fluency: { ...base, id: `${phrase.id}-fluency`, title: 'Variation practice', prompt: material.sentence_practice.prompt, reference: material.sentence_practice.reference },
      transfer: { id: `${phrase.id}-transfer`, structure: material.target_structure, title: 'Mini conversation', ...material.conversation_practice },
      repair: { ...base, id: `${phrase.id}-repair`, title: 'Try with a hint', hint: `${material.target_structure} — ${material.explanation}` },
    },
  }
}
export const legacyRatings = [
  { value: 'again', label: 'Again', description: '言えなかった' },
  { value: 'hard', label: 'Hard', description: '言えたが詰まった' },
  { value: 'good', label: 'Good', description: 'スムーズに言えた' },
] as const
export const ratings = [{value:'not_yet',label:'まだ',description:'思い出せなかった'}, {value:'recalled',label:'言えた',description:'自分で言えた'}] as const
export type BinaryRating = typeof ratings[number]['value']
export type Rating = BinaryRating | typeof legacyRatings[number]['value']
export const MAX_ATTEMPTS = 4

// Input-independent routing: no transcript, audio, or UI values are needed.
export function routePractice(stage: unknown, rating: unknown, _evaluation: unknown, attempts: number): PracticeStage {
  if (!Number.isInteger(attempts) || attempts < 0 || attempts >= MAX_ATTEMPTS || stage === 'complete') return 'complete'
  if (!['recall', 'fluency', 'transfer', 'repair'].includes(String(stage))) return 'repair'
  if (!legacyRatings.some((item) => item.value === rating)) return 'repair'
  if (rating === 'again') return 'recall'
  if (rating === 'hard') return 'fluency'
  return 'transfer'
}

export type Attempt = QuestionMetadata & { kind: ExerciseKind; phraseId: string | null; mode: LearningMode; exerciseId: string; structure: string; stage: Exclude<PracticeStage, 'complete'>; rating: Rating; evaluation: Evaluation | null; prompt?:string; reference?:string; practicedAt?:string }
export type PracticeState = {referenceSeen:boolean;recallContext:'independent'|'after_reference'|null; applicationFirst:boolean; mastery:Mastery; completionReason: 'success' | 'good-streak' | 'limit' | 'conversation' | null; kind: ExerciseKind; variationCursor: number; lesson: PracticeLesson; mode: LearningMode; stage: PracticeStage; exercise: Exercise; phase: 'prompt' | 'revealed' | 'complete'; rating: Rating | null; evaluation: Evaluation | null; attempts: Attempt[] }
export type PracticeAction = { type: 'reveal' } | { type: 'rate'; value: Rating; practicedAt?:string } | { type: 'evaluate'; value: Evaluation | null } | { type: 'next'; practicedAt?:string; random?:number } | {type:'change-question';random?:number} | { type: 'restart' } | { type: 'replace-lesson'; phrase: StoredPhrase }
export function hasCompletedReview(phrase?:StoredPhrase):boolean{
  if(!phrase||phrase.hasReviewed===false)return false
  if(phrase.hasReviewed===true)return true
  return Array.isArray(phrase.reviews)&&phrase.reviews.some(item=>item&&typeof item.eventId==='string'&&!!item.eventId.trim()&&['again','hard','good'].includes(item.rating)&&Number.isFinite(Date.parse(item.practicedAt))&&Date.parse(item.practicedAt)<=Date.now()&&Number.isFinite(Date.parse(item.nextReviewAt)))
}
function startLesson(mode:LearningMode,lesson:PracticeLesson,applicationFirst:boolean,random:number,mastery:Mastery='learning'):PracticeState{
  const exercise=mastery==='mastering'?chooseDifferent(lesson.conversations,'',random)??chooseDifferent(lesson.variations,'',random)??lesson.initial:applicationFirst?chooseDifferent(lesson.variations,'',random)??lesson.initial:lesson.initial
  const variation=exercise!==lesson.initial
  return {mastery,referenceSeen:false,recallContext:'independent',applicationFirst,completionReason:null,kind:lesson.conversations.includes(exercise)?'conversation':variation?'variation':'original',variationCursor:variation?lesson.variations.indexOf(exercise):-1,lesson,mode,stage:lesson.conversations.includes(exercise)?'transfer':variation?'fluency':'recall',exercise,phase:'prompt',rating:null,evaluation:null,attempts:[]}
}
export function createInitialState(mode:LearningMode='flashcard',phrase?:StoredPhrase,review=false,random=Math.random()):PracticeState{
  const lesson=createLesson(phrase)
  const mastery=review?masteryOf(phrase).level:'learning'
  const applicationFirst=mastery!=='learning'&&!lesson.manual&&lesson.variations.length>0
  return startLesson(mode,lesson,applicationFirst,random,mastery)
}

export const initialState = createInitialState()

export type PracticePlan = { stage: PracticeStage; exercise: Exercise; kind: ExerciseKind; variationCursor: number }
export function chooseDifferent(items: Exercise[], currentId: string, random: number): Exercise | undefined {
  const other = items.filter(item => item.id !== currentId)
  const pool = other.length ? other : items
  return pool[Math.min(pool.length - 1, Math.floor(Math.max(0, Math.min(0.999999, Number.isFinite(random) ? random : 0)) * pool.length))]
}
export function planNext(state: PracticeState, random = Math.random()): PracticePlan {
  if(state.lesson.manual || state.attempts.length + 1 >= MAX_ATTEMPTS) return {stage:'complete',exercise:state.exercise,kind:state.kind,variationCursor:state.variationCursor}
  if(state.rating==='recalled'||state.rating==='not_yet')return adaptivePlan(state,random)
  const stage = routePractice(state.stage, state.rating, state.evaluation, state.attempts.length + 1)
  if (stage === 'complete') return {stage,exercise:state.exercise,kind:state.kind,variationCursor:state.variationCursor}
  if(stage==='recall')return {stage,kind:'original',variationCursor:state.variationCursor,exercise:state.lesson.initial}
  if (stage === 'repair') return {
    stage, kind: state.kind, variationCursor: state.variationCursor,
    exercise: { ...state.exercise, title: 'Try with a hint', hint: `使う構文：${state.exercise.structure}` },
  }
  const kind = stage === 'fluency' ? 'variation' : 'conversation'
  const pool = kind === 'variation' ? state.lesson.variations : state.lesson.conversations
  // A legacy card with no requested category finishes safely; never cross categories.
  const exercise = chooseDifferent(pool,state.exercise.id,random)
  return exercise ? {stage,kind,exercise,variationCursor:pool.indexOf(exercise)} : {stage:'complete',exercise:state.exercise,kind:state.kind,variationCursor:state.variationCursor}
}
function recordAttempt(state:PracticeState,rating:Rating,practicedAt?:string):Attempt{
 return { recall_context:state.recallContext,...(state.exercise.practiceMethods?.length?{practiceMethods:state.exercise.practiceMethods}:{}), ...(state.exercise.question_id?{question_id:state.exercise.question_id,category:state.exercise.category,grammar:state.exercise.grammar??null}:{}), prompt:state.exercise.prompt,reference:state.exercise.reference,practicedAt:practicedAt,kind: state.kind, phraseId: state.lesson.phraseId, mode: state.mode, exerciseId: state.exercise.id, structure: state.exercise.structure, stage: state.stage as Exclude<PracticeStage, 'complete'>, rating, evaluation: state.evaluation }
}
export function practiceReducer(state: PracticeState, action: PracticeAction): PracticeState {
  switch (action.type) {
    case 'reveal': return state.phase === 'prompt' ? { ...state, phase: 'revealed',referenceSeen:true } : state
    case 'rate': {
      if (state.phase !== 'revealed' || ![...ratings,...legacyRatings].some((item) => item.value === action.value)) return state
      if(action.value==='recalled'||action.value==='not_yet'){
        const rated={...state,rating:action.value}
        const attempt=recordAttempt(rated,action.value,action.practicedAt), attempts=[...state.attempts,attempt]
        const plan=planNext(rated)
        return plan.stage==='complete'?{...rated,attempts,phase:'complete',stage:'complete',completionReason:attempts.length>=MAX_ATTEMPTS?'limit':'success'}:{...rated,...plan,attempts,phase:'prompt',rating:null,evaluation:null,recallContext:'after_reference'}
      }
      if ((action.value === 'good' && state.attempts.at(-1)?.rating === 'good') || state.attempts.length + 1 >= MAX_ATTEMPTS) {
        const attempt = recordAttempt(state,action.value,action.practicedAt)
        return { ...state, rating: action.value, stage: 'complete', phase: 'complete', completionReason: action.value === 'good' && state.attempts.at(-1)?.rating === 'good' ? 'good-streak' : 'limit', attempts: [...state.attempts, attempt] }
      }
      return { ...state, rating: action.value }
    }
    case 'evaluate': return state.phase === 'revealed' ? { ...state, evaluation: action.value } : state
    case 'next': {
      if (state.phase !== 'revealed' || !state.rating || state.stage === 'complete') return state
      const attempt = recordAttempt(state,state.rating,action.practicedAt)
      const attempts = [...state.attempts, attempt]
      const plan = planNext(state,action.random)
      const stage = plan.stage
      if (stage === 'complete') return { ...state, stage, phase: 'complete', attempts, completionReason: attempts.length >= MAX_ATTEMPTS ? 'limit' : 'conversation' }
      return { ...state, ...plan, recallContext:'after_reference', phase: 'prompt', rating: null, evaluation: null, attempts }
    }
    case 'change-question': {
      if (state.phase === 'complete' || state.rating || state.kind === 'original') return state
      const pool = state.kind === 'variation' ? state.lesson.variations : state.lesson.conversations
      const exercise = chooseDifferent(pool,state.exercise.id,action.random ?? Math.random())
      if (!exercise || exercise.id === state.exercise.id) return state
      return {...state,exercise,recallContext:state.referenceSeen?'after_reference':'independent',variationCursor:pool.indexOf(exercise),phase:'prompt',rating:null,evaluation:null}
    }
    case 'replace-lesson': return createInitialState(state.mode, action.phrase)
    case 'restart': {const next=startLesson(state.mode,state.lesson,state.applicationFirst,Math.random(),state.mastery);return {...next,referenceSeen:state.referenceSeen,recallContext:state.referenceSeen?'after_reference':'independent'}}
    default: return state
  }
}












// Session adjustment uses current difficulty and phrase mastery, separately from scheduling.
function adaptivePlan(state:PracticeState,random:number):PracticePlan{
 const done=()=>({stage:'complete' as const,exercise:state.exercise,kind:state.kind,variationCursor:state.variationCursor})
 const count=state.attempts.length+1
 const clean=state.attempts.every(a=>a.rating==='recalled')&&state.rating==='recalled'
 const streak=state.rating==='recalled'&&state.attempts.at(-1)?.rating==='recalled'
 if(state.lesson.manual||count>=MAX_ATTEMPTS||(state.mastery==='mastering'&&clean)||streak)return done()
 let kind:ExerciseKind=state.rating==='not_yet'?(state.kind==='conversation'?'variation':'original'):(state.kind==='original'?'variation':'conversation')
 let pool=kind==='conversation'?state.lesson.conversations:kind==='variation'?state.lesson.variations:[state.lesson.initial]
 if(!pool.length){kind='original';pool=[state.lesson.initial]}
 const exercise=chooseDifferent(pool,state.exercise.id,random)??state.lesson.initial
 return {stage:kind==='original'?'recall':kind==='variation'?'fluency':'transfer',kind,exercise,variationCursor:pool.indexOf(exercise)}
}
/** Display only: how many questions this session will take if the rest go well. Mirrors adaptivePlan, which decides. */
export function expectedQuestions(state:PracticeState):number{
 const count=state.attempts.length
 if(state.phase==='complete')return count
 const clean=state.attempts.every(attempt=>attempt.rating==='recalled')
 if(state.lesson.manual||state.mastery==='mastering'&&clean)return count+1
 return Math.min(MAX_ATTEMPTS,count+(state.attempts.at(-1)?.rating==='recalled'?1:2))
}
