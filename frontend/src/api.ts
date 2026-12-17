export * from '../../shared/domain/apiTypes.ts'
import {parseParaphraseSet} from '../../shared/domain/paraphraseSet.ts'
import type {HealthResponse,PhraseSuggestion,LearningChoice,ClassificationProposal,ExpressionSuggestions,PracticeType} from '../../shared/domain/apiTypes.ts'
import {sessionHeaders} from './session.ts'
import {requireAiConsent} from './aiConsent.ts'
import {distinctVariations,hasValidLearningReferences} from './variationValidation.ts'
const errors: Record<string, string> = {
  service_quota: '今月のAI作成の受付を終了しました。手動登録と復習は引き続き利用できます。',
  free_ai_budget: '現在、無料プランのAI機能の利用上限に達しています。保存済みのカードは引き続き復習できます。',
  pro_ai_budget: 'AI機能の利用が一時的に集中しています。保存済みのカードは引き続き復習できます。',
  provider_unavailable: 'AIに接続できませんでした。しばらくしてからお試しください。',
  ai_budget_unavailable: 'AIの利用状況を確認できませんでした。しばらくしてからお試しください。',
 monthly_quota: '今月のAIカード枠を使い切りました。Manual登録と復習は利用できます。',
  cloud_not_configured: 'Supabaseの設定が必要です。手動登録はローカルモードで利用できます。',
  sign_in_required: 'ログインしてください。',
  generation_busy: '同じカードの生成が進行中です。',
  regeneration_limit: 'この登録の再生成上限に達しました。',
  request_rate_limit: '操作が集中しています。少し待ってからお試しください。',
  job_expired: '利用月が変わりました。新しい登録を開始してください。',
  ai_not_configured: 'AI生成の設定を確認できませんでした。管理者にご確認ください。',
  usage_limit: '生成回数の上限に達しました。時間をおいてお試しください。',
  provider_quota: 'AIの利用枠に達しました。管理者にご確認ください。',
  provider_busy: 'AIが混み合っています。少し待ってからお試しください。',
  generation_refused: 'この内容の候補を作成できませんでした。表現を変えてお試しください。',
  generation_timeout: '生成に時間がかかっています。もう一度お試しください。',
  invalid_materials: '生成した教材が学習条件を満たしていません。入力は保持されています。もう一度生成してください。',
  generation_failed: '生成できませんでした。しばらくしてからお試しください。',
}
const baseUrl = () => (import.meta.env?.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')
const strings = (value: unknown, keys: string[]) => !!value && typeof value === 'object' && keys.every((key) => {
  const field = (value as Record<string, unknown>)[key]
  return typeof field === 'string' && field.trim().length > 0 && field.length <= 2000
})
async function post(path: string, body: object, signal: AbortSignal, jobId?: string, owner?:string) {
  await requireAiConsent()
  let response: Response
  try { response = await fetch(`${baseUrl()}/api/v1/phrases/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json',...await sessionHeaders(owner),...(jobId?{'X-Generation-Id':jobId}:{}) }, body: JSON.stringify(body), signal }) }
  catch {
    if (signal.aborted) throw new Error('通信が中断されたか、時間がかかりすぎています。もう一度お試しください。')
    throw new Error('サーバーに接続できません。接続を確認してもう一度お試しください。')
  }
  if(typeof window!=='undefined')window.dispatchEvent(new Event('usage-changed'))
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const reasons:Record<string,string>={classification_mismatch:'分類と学習対象が一致していません。',scene_too_long:'会話の場面が長すぎます。',prompt_too_long:'練習の指示や相手の言葉が長すぎます。',target_mismatch:'応用問題が学習する構文・表現を維持していません。',reaction_mismatch:'リアクションの解答が登録した英文と一致していません。',duplicate_exercises:'応用問題が重複しています。',invalid_structure:'教材の形式や構文の対応に不整合があります。'}
    Object.assign(reasons,{duplicate_prompts:'応用問題の場面・日本語の指示が重複しています。',duplicate_references:'応用問題の英文解答が重複しています。',original_reused:'応用問題に元の英文がそのまま使われています。'})
    const reason=data?.detail?.code==='invalid_materials'?reasons[data?.detail?.reason]:undefined
    const requestId=typeof data?.detail?.request_id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.detail.request_id)?`（確認ID: ${data.detail.request_id}）`:''
    throw new Error((reason?`${reason} 入力は保持されています。もう一度生成してください。`:errors[data?.detail?.code] || '生成できませんでした。入力内容を確認してお試しください。')+requestId)
  }
  return data
}
function parseMaterials(wire: PhraseSuggestion & { practiceType?: PracticeType; targetExpression?: string }, japanese: string): PhraseSuggestion {
  if (wire?.practiceType !== undefined && !['reaction','pattern','vocabulary'].includes(wire.practiceType)) throw new Error('練習タイプを確認できませんでした。')
  const data = wire && { ...wire, ...(wire.practiceType ? { practice_type: wire.practiceType } : {}), ...(wire.targetExpression ? { target_structure: wire.targetExpression } : {}) }
  if (!strings(data, ['english', 'explanation', 'target_structure']) || !strings(data?.sentence_practice, ['prompt', 'reference']) || !strings(data?.conversation_practice, ['context', 'partner', 'prompt', 'reference'])) throw new Error('候補の形式を確認できませんでした。もう一度お試しください。')
  if (data.practice_type !== undefined && !['pattern','reaction','fixed_phrase','vocabulary'].includes(data.practice_type)) throw new Error('練習タイプを確認できませんでした。')
  if (!Array.isArray(data.variations) || ![3,4,5].includes(data.variations.length) || !data.variations.every((item) => strings(item, ['prompt','reference','structure']) && item.structure.trim() === data.target_structure.trim())) throw new Error('応用問題の形式を確認できませんでした。もう一度お試しください。')
  if (distinctVariations(data.variations, japanese, data.english, data.practice_type).length !== data.variations.length) throw new Error('応用問題に元の問題や他の問題との重複がありました。入力内容を保持しています。')
  if (!hasValidLearningReferences(data)) throw new Error('生成した解答が登録表現と一致しません。教材は保存していません。もう一度生成してください。')
  return data
}
export async function generatePhrase(japanese: string, context: string, signal: AbortSignal): Promise<PhraseSuggestion> {
  return parseMaterials(await post('generate', { japanese, context }, signal), japanese)
}
export async function suggestExpressions(japanese: string, context: string, signal: AbortSignal, jobId?: string): Promise<ExpressionSuggestions> {
  const data = await post('draft', { japanese, context }, signal, jobId)
  if (!strings(data?.main, ['english','explanation']) || !Array.isArray(data?.alternatives) || data.alternatives.length > 3 || !data.alternatives.every((item: unknown) => strings(item, ['english','explanation']))) throw new Error('候補の形式を確認できませんでした。')
  return data
}
export async function generateMaterials(japanese: string, context: string, english: string, signal: AbortSignal, jobId?: string, learningChoice?:LearningChoice, owner?:string, promptLanguage:'ja'|'en'|'paraphrase'='ja', paraphraseLevel?:'b1'|'b2'|'c1'): Promise<PhraseSuggestion> {
  const result = parseMaterials(await post('materials', { japanese, context, english,...(learningChoice?{learning_choice:learningChoice}:{}),...(promptLanguage!=='ja'?{prompt_language:promptLanguage}:{}),...(promptLanguage==='paraphrase'&&paraphraseLevel?{paraphrase_level:paraphraseLevel}:{}) }, signal, jobId, owner), japanese)
  if (result.variations?.length !== 5 || result.conversations?.length !== 2) throw new Error('応用5問・会話2問が揃っていません。もう一度生成してください。')
  if ((result.exerciseVersion===2||result.practice_type === 'pattern' || result.practice_type === 'vocabulary') && !result.target_forms?.length) throw new Error('教材の対象表現を確認できませんでした。もう一度生成してください。')
  if(learningChoice&&(result.practice_type!==learningChoice.practiceType||result.target_structure!==learningChoice.targetExpression))throw new Error('確認した学び方と生成教材が一致しません。教材は保存していません。')
  if (result.english !== english) throw new Error('確定した英文と生成結果が一致しません。入力した英文は保持されています。')
  return result
}
export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${baseUrl()}/api/v1/health`, { signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`Health check failed: ${response.status}`)
  const data = await response.json()
  if (data?.status !== 'healthy' || data?.service !== 'speakrecall-api') throw new Error('Unexpected health response')
  return data
}






export async function classifyExpression(japanese:string,context:string,english:string,signal:AbortSignal,jobId?:string):Promise<ClassificationProposal>{
 const data=await post('classify',{japanese,context,english},signal,jobId)
 if(!strings(data,['practiceType','targetExpression','explanation','example'])||!['reaction','pattern','vocabulary'].includes(data.practiceType)||typeof data.replaceablePart!=='string'||(data.practiceType==='pattern'&&!data.replaceablePart.trim())||(data.practiceType==='reaction'&&data.replaceablePart!==''))throw new Error('学び方の提案を確認できませんでした。もう一度お試しください。')
 return data
}

export type JapanesePrompt={japanese:string;explanation:string}
export type EnglishPrompt={prompt:string;explanation:string}
/** A plain word -> 3-5 more precise words; each chosen word is saved as its own card. */
export async function generateParaphraseSet(english:string,context:string,level:'b1'|'b2'|'c1',signal:AbortSignal,jobId?:string){
 return parseParaphraseSet(await post('paraphrase-set',{english,context,paraphrase_level:level},signal,jobId))
}
/** English-to-English cards: the recall task itself is in English. */
export async function generateEnglishPrompt(english:string,context:string,signal:AbortSignal,jobId?:string,paraphrase?:'b1'|'b2'|'c1'):Promise<EnglishPrompt>{
 const data=await post('english-prompt',{english,context,...(paraphrase?{prompt_language:'paraphrase',paraphrase_level:paraphrase}:{})},signal,jobId)
 if(!strings(data,['prompt','explanation'])||!data.prompt.trim()||data.prompt.length>100||data.explanation.length>120||/[\u3040-\u30ff\u3400-\u9fff]/u.test(data.prompt))throw new Error('英語の設問を確認できませんでした。入力は保持しています。もう一度お試しください。')
 return data
}
export async function generateJapanesePrompt(english:string,context:string,signal:AbortSignal,jobId?:string):Promise<JapanesePrompt>{
 const data=await post('japanese-prompt',{english,context},signal,jobId)
 if(!strings(data,['japanese','explanation'])||data.japanese.length>100||data.explanation.length>120||!/[\u3040-\u30ff\u3400-\u9fff]/u.test(data.japanese))throw new Error('日本語の設問を確認できませんでした。入力は保持しています。もう一度お試しください。')
 return data
}
