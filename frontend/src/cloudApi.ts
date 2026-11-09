import {savedInsight} from './expressionInsight.ts'
import {sessionHeaders} from './session.ts'
import type {PhraseSuggestion} from './api'
import type {PhraseDraft,StoredPhrase,SavedAttempt} from './phraseStorage'
import {normalizePracticeType} from './practiceTypes.ts'
import type {PracticeType} from './practiceTypes.ts'
export type Usage={month:string;limit:number;used:number;api_calls:number;input_tokens:number;output_tokens:number}
const base=()=> (import.meta.env?.VITE_API_BASE_URL||'http://127.0.0.1:8000').replace(/\/$/,'')
export class CloudError extends Error{status:number;code?:string;constructor(message:string,status:number,code?:string){super(message);this.status=status;this.code=code}}
export type RequestScope={owner?:string;signal?:AbortSignal}
async function request(path:string,method='GET',body?:object,scope:RequestScope={}){
 const response=await fetch(`${base()}/api/v1/${path}`,{method,signal:scope.signal,headers:{'Content-Type':'application/json',...await sessionHeaders(scope.owner)},...(body?{body:JSON.stringify(body)}:{})})
 const data=await response.json().catch(()=>null)
 const code=typeof data?.detail?.code==='string'&&/^[a-z_]{1,60}$/.test(data.detail.code)?data.detail.code:undefined
 if(!response.ok)throw new CloudError(data?.detail?.code==='practice_update_required'?'履歴保存の更新が必要です。管理者に学習履歴のSQL適用をご確認ください。':response.status===401?'ログインし直してください。':response.status===403?'このα版は招待された方のみ利用できます。':response.status===404?'カードが見つかりません。':'保存先に接続できません。設定と接続を確認してお試しください。',response.status,code)
 return data
}
export function wireMaterials(material:PhraseSuggestion){
 return {...(material.exerciseVersion?{exerciseVersion:material.exerciseVersion}:{}),expressionInsight:savedInsight(material.expressionInsight,material.english),practiceType:normalizePracticeType(material.practice_type),english:material.english,explanation:material.explanation,targetExpression:material.target_structure,target_forms:material.target_forms??[],sentence_practice:material.sentence_practice,variations:material.variations??[],conversation_practice:material.conversation_practice,...(material.conversations?{conversations:material.conversations}:{})}
}
function learningHistory(row:Record<string,any>){
 if(!Array.isArray(row.recent_attempts)&&!Array.isArray(row.recent_reviews))return undefined
 const convert=(items:any[],field:string)=>items.slice(0,20).filter(item=>item&&typeof item.event_id==='string'&&['again','hard','good','recalled','not_yet'].includes(item[field])&&typeof item.practiced_at==='string').map(item=>({eventId:item.event_id,rating:item[field] as 'again'|'hard'|'good'|'recalled'|'not_yet',practicedAt:item.practiced_at}))
 const recent=convert(Array.isArray(row.recent_attempts)?row.recent_attempts:[],'self_rating')
 const fallbackReviews=convert(Array.isArray(row.recent_reviews)?row.recent_reviews:[],'rating')
 const count=Number(row.attempt_totals?.[0]?.count)
 return {attemptCount:Number.isSafeInteger(count)&&count>=0?count:recent.length,recent,fallbackReviews}
}
function normalizeCard(row:Record<string,any>):StoredPhrase{
 const raw=row.materials
 const materials:PhraseSuggestion|null=raw?{...(raw.exerciseVersion?{exerciseVersion:raw.exerciseVersion}:{}),...(savedInsight(raw.expressionInsight,raw.english)?{expressionInsight:savedInsight(raw.expressionInsight,raw.english)}:{}),english:raw.english,explanation:raw.explanation,target_structure:raw.targetExpression??raw.target_structure,target_forms:raw.target_forms,practice_type:raw.practiceType??raw.practice_type,sentence_practice:raw.sentence_practice,variations:raw.variations,conversation_practice:raw.conversation_practice,...(raw.conversations?{conversations:raw.conversations}:{})}:null
 return {materialStatus:row.material_status,materialRevision:row.material_revision,id:row.id,japanese:row.japanese,english:row.english,context:row.context,source:row.source,explanation:materials?.explanation??'',materials,createdAt:row.created_at,practiceType:row.practice_type as PracticeType|undefined,targetExpression:row.target_expression,nextReviewAt:row.next_review_at,reviewStep:row.review_step,learningHistory:learningHistory(row),mastery:{level:row.mastery_level??'learning',successDays:row.mastery_success_days??0,failureSessions:row.mastery_failure_sessions??0,lastSuccessDay:row.mastery_last_success_day??null},hasReviewed:Array.isArray(row.review_history)?Number(row.review_history[0]?.count??0)>0:undefined}
}
function body(draft:PhraseDraft){return {japanese:draft.japanese,english:draft.english,context:draft.context,source:draft.source??(draft.materials?'ai':'manual'),materials:draft.materials?wireMaterials(draft.materials):null}}
export async function listCards(){
 const cards:StoredPhrase[]=[]
 for(let offset=0;;offset+=500){const page=await request(`cards?offset=${offset}`);cards.push(...page.map(normalizeCard));if(page.length<500)return cards}
}
export async function createCard(draft:PhraseDraft,legacyId?:string,scope?:RequestScope){return normalizeCard(await request('cards','POST',{...body(draft),...(legacyId?{legacy_id:legacyId}:{})},scope))}
export async function editCard(id:string,draft:PhraseDraft,scope?:RequestScope){return normalizeCard(await request(`cards/${id}`,'PATCH',body(draft),scope))}
export async function deleteCard(id:string,scope?:RequestScope){await request(`cards/${id}`,'DELETE',undefined,scope)}
export async function getUsage():Promise<Usage>{return request('usage')}
export async function saveAttempts(id:string,attempts:SavedAttempt[],complete:boolean,schedule:boolean){return request(`cards/${id}/attempts`,'POST',{attempts,complete,schedule,history_version:attempts.some(a=>typeof a.is_recalled==='boolean')?3:2})}
export async function listAttempts(id:string,offset=0):Promise<SavedAttempt[]>{const rows=await request(`cards/${id}/attempts?offset=${offset}`);return rows.map((row:SavedAttempt&{practice_methods?:unknown})=>({...row,...(Array.isArray(row.practice_methods)?{practiceMethods:row.practice_methods}:{})}))}

export async function requestDeletion(){return request('account/deletion-request','POST',{})}

export type AccessStatus={authenticated:true;private_enabled:boolean;allowed:boolean}
export async function bootstrap(owner:string,signal?:AbortSignal):Promise<{access:AccessStatus;cards:StoredPhrase[];usage:Usage|null}>{
 const result=await request('bootstrap','GET',undefined,{owner,signal})
 if(result?.access?.authenticated!==true||typeof result.access.allowed!=='boolean'||!Array.isArray(result.cards))throw new Error('利用権限の確認に失敗しました。')
 return {...result,cards:result.cards.map(normalizeCard)}
}
export async function getAccess():Promise<AccessStatus>{
 const result=await request('access')
 if(result?.authenticated!==true||typeof result.allowed!=='boolean'||typeof result.private_enabled!=='boolean')throw new Error('利用権限の確認に失敗しました。')
 return result
}

export async function saveQueuedCard(input:{japanese:string;context:string;english:string;generationId:string;choice?:import('./api').LearningChoice;insight?:import('./expressionInsight').SavedExpressionInsight},id:string,owner:string){
 return normalizeCard(await request('cards/ai','POST',{id,generation_id:input.generationId,japanese:input.japanese,context:input.context,english:input.english,...(input.choice?{learning_choice:input.choice}:{}),...(input.insight?{insight:input.insight}:{})},{owner}))
}
export async function retryMaterials(id:string,owner:string){return normalizeCard(await request(`cards/${id}/materials/retry`,'POST',{}, {owner}))}

export async function getLearningStats(owner:string,signal?:AbortSignal):Promise<import('./learningStats').LearningStats>{return request('learning/stats','GET',undefined,{owner,signal})}
