import {normalizeCard,cardBody as body} from '../../shared/domain/cardWire.ts'
export {wireMaterials} from '../../shared/domain/cardWire.ts'
import type {ApiAccess,ApiUsage} from '../../shared/apiContract.ts'
import {sessionHeaders} from './session.ts'
import {requireAiConsent} from './aiConsent.ts'
import type {PhraseDraft,StoredPhrase,SavedAttempt} from './phraseStorage'
export type Usage=ApiUsage
const base=()=> (import.meta.env?.VITE_API_BASE_URL||'http://127.0.0.1:8000').replace(/\/$/,'')
export class CloudError extends Error{status:number;code?:string;constructor(message:string,status:number,code?:string){super(message);this.status=status;this.code=code}}
export type RequestScope={owner?:string;signal?:AbortSignal}
async function request(path:string,method='GET',body?:object,scope:RequestScope={}){
 const response=await fetch(`${base()}/api/v1/${path}`,{method,signal:scope.signal,headers:{'Content-Type':'application/json',...await sessionHeaders(scope.owner)},...(body?{body:JSON.stringify(body)}:{})})
 const data=await response.json().catch(()=>null)
 const code=typeof data?.detail?.code==='string'&&/^[a-z_]{1,60}$/.test(data.detail.code)?data.detail.code:undefined
 if(!response.ok)throw new CloudError(data?.detail?.code==='practice_update_required'?'履歴保存の更新が必要です。管理者に学習履歴のSQL適用をご確認ください。':code==='service_quota'?'今月のAI作成の受付を終了しました。手動登録と復習は引き続き利用できます。':response.status===401?'ログインし直してください。':response.status===403?'このアカウントでは、まだ利用できません。':response.status===404?'カードが見つかりません。':'保存先に接続できません。設定と接続を確認してお試しください。',response.status,code)
 return data
}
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

export async function sendSignupSource(owner:string,value:object){return request('signup-source','POST',value,{owner})}
export async function deleteAccount(owner:string){return request('account/delete','POST',{confirm:true},{owner})}

export type AccessStatus=ApiAccess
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

export async function saveQueuedCard(input:{japanese:string;context:string;english:string;generationId:string;choice?:import('./api').LearningChoice;insight?:import('./expressionInsight').SavedExpressionInsight;promptLanguage?:'ja'|'en'|'paraphrase';paraphraseLevel?:'b1'|'b2'|'c1';paraphraseBase?:string;paraphraseSiblings?:string[]},id:string,owner:string){
 await requireAiConsent()
 return normalizeCard(await request('cards/ai','POST',{id,generation_id:input.generationId,japanese:input.japanese,context:input.context,english:input.english,...(input.choice?{learning_choice:input.choice}:{}),...(input.insight?{insight:input.insight}:{}),...(input.promptLanguage&&input.promptLanguage!=='ja'?{prompt_language:input.promptLanguage}:{}),...(input.promptLanguage==='paraphrase'&&input.paraphraseLevel?{paraphrase_level:input.paraphraseLevel}:{}),...(input.promptLanguage==='paraphrase'&&input.paraphraseBase?{paraphrase_base:input.paraphraseBase,paraphrase_siblings:input.paraphraseSiblings??[]}:{})},{owner}))
}
export async function retryMaterials(id:string,owner:string){await requireAiConsent();return normalizeCard(await request(`cards/${id}/materials/retry`,'POST',{}, {owner}))}

export async function getLearningStats(owner:string,signal?:AbortSignal):Promise<import('./learningStats').LearningStats>{return request('learning/stats','GET',undefined,{owner,signal})}
