import {savedInsight} from './expressionInsight.ts'
import {normalizePracticeType} from './practiceTypes.ts'
import type {PracticeType} from './practiceTypes.ts'
import type {PhraseSuggestion} from './apiTypes.ts'
import type {PhraseDraft,StoredPhrase} from './phraseStorage.ts'
export function wireMaterials(material:PhraseSuggestion){
 return {...(material.exerciseVersion?{exerciseVersion:material.exerciseVersion}:{}),...(material.promptLanguage==='en'||material.promptLanguage==='paraphrase'?{promptLanguage:material.promptLanguage}:{}),...(material.paraphraseLevel?{paraphraseLevel:material.paraphraseLevel}:{}),...(material.paraphraseBase?{paraphraseBase:material.paraphraseBase}:{}),expressionInsight:savedInsight(material.expressionInsight,material.english),practiceType:normalizePracticeType(material.practice_type),english:material.english,explanation:material.explanation,targetExpression:material.target_structure,target_forms:material.target_forms??[],sentence_practice:material.sentence_practice,variations:material.variations??[],conversation_practice:material.conversation_practice,...(material.conversations?{conversations:material.conversations}:{})}
}
function learningHistory(row:Record<string,any>){
 if(!Array.isArray(row.recent_attempts)&&!Array.isArray(row.recent_reviews))return undefined
 const convert=(items:any[],field:string)=>items.slice(0,20).filter(item=>item&&typeof item.event_id==='string'&&['again','hard','good','recalled','not_yet'].includes(item[field])&&typeof item.practiced_at==='string').map(item=>({eventId:item.event_id,rating:item[field] as 'again'|'hard'|'good'|'recalled'|'not_yet',practicedAt:item.practiced_at}))
 const recent=convert(Array.isArray(row.recent_attempts)?row.recent_attempts:[],'self_rating')
 const fallbackReviews=convert(Array.isArray(row.recent_reviews)?row.recent_reviews:[],'rating')
 const count=Number(row.attempt_totals?.[0]?.count)
 return {attemptCount:Number.isSafeInteger(count)&&count>=0?count:recent.length,recent,fallbackReviews}
}
export function normalizeCard(row:Record<string,any>):StoredPhrase{
 const raw=row.materials
 const materials:PhraseSuggestion|null=raw?{...(raw.exerciseVersion?{exerciseVersion:raw.exerciseVersion}:{}),...(raw.promptLanguage==='en'||raw.promptLanguage==='paraphrase'?{promptLanguage:raw.promptLanguage as 'en'|'paraphrase'}:{}),...(['b1','b2','c1'].includes(raw.paraphraseLevel)?{paraphraseLevel:raw.paraphraseLevel as 'b1'|'b2'|'c1'}:{}),...(typeof raw.paraphraseBase==='string'&&raw.paraphraseBase?{paraphraseBase:raw.paraphraseBase}:{}),...(savedInsight(raw.expressionInsight,raw.english)?{expressionInsight:savedInsight(raw.expressionInsight,raw.english)}:{}),english:raw.english,explanation:raw.explanation,target_structure:raw.targetExpression??raw.target_structure,target_forms:raw.target_forms,practice_type:raw.practiceType??raw.practice_type,sentence_practice:raw.sentence_practice,variations:raw.variations,conversation_practice:raw.conversation_practice,...(raw.conversations?{conversations:raw.conversations}:{})}:null
 return {materialStatus:row.material_status,materialRevision:row.material_revision,id:row.id,japanese:row.japanese,english:row.english,context:row.context,source:row.source,explanation:materials?.explanation??'',materials,createdAt:row.created_at,practiceType:row.practice_type as PracticeType|undefined,targetExpression:row.target_expression,nextReviewAt:row.next_review_at,reviewStep:row.review_step,learningHistory:learningHistory(row),mastery:{level:row.mastery_level??'learning',successDays:row.mastery_success_days??0,failureSessions:row.mastery_failure_sessions??0,lastSuccessDay:row.mastery_last_success_day??null},hasReviewed:Array.isArray(row.review_history)?Number(row.review_history[0]?.count??0)>0:undefined}
}
export function cardBody(draft:PhraseDraft){return {japanese:draft.japanese,english:draft.english,context:draft.context,source:draft.source??(draft.materials?'ai':'manual'),materials:draft.materials?wireMaterials(draft.materials):null}}
