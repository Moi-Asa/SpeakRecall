import {advanceMastery,masteryOf} from './mastery.ts'
import type {MasteryProgress} from './mastery.ts'
import {retainInsight} from './expressionInsight.ts'
import {questionMetadataKey} from './grammar.ts'
import type {QuestionMetadata} from './grammar'
import type {LearningHistory} from './reviewPriority'
import {normalizePracticeType} from './practiceTypes.ts'
import type {PracticeType} from './practiceTypes'
import {hasValidLearningReferences} from './variationValidation.ts'
import type {PhraseSuggestion} from './apiTypes.ts'
import {newId} from './ids.ts'
import {MAX_ATTEMPTS} from './practiceModel.ts'
import {nextReview,reviewResult} from './reviewSchedule.ts'

export type PhraseDraft={japanese:string;context:string;english:string;explanation:string;materials:PhraseSuggestion|null;source?:'manual'|'ai'}
export type ReviewRecord={eventId:string;rating:'again'|'hard'|'good';exerciseId:string;practicedAt:string;nextReviewAt:string}
export type SavedAttempt=QuestionMetadata&{event_id:string;exercise_id:string;input_mode:'flashcard';answer:null;ai_result:null;self_rating:'again'|'hard'|'good'|'recalled'|'not_yet';is_recalled?:boolean;session_id?:string;prompt:string;reference:string;practiced_at:string}
export type StoredPhrase=PhraseDraft&{id:string;createdAt:string;materialStatus?:'pending'|'processing'|'ready'|'failed';materialRevision?:number;mastery?:MasteryProgress;completedSessions?:string[];reviewSessions?:Record<string,{scheduled:boolean;complete:boolean}>;practiceType?:PracticeType;targetExpression?:string;nextReviewAt?:string;reviewStep?:number;hasReviewed?:boolean;reviews?:ReviewRecord[];attempts?:SavedAttempt[];learningHistory?:LearningHistory}
export type PhraseStore={version:1;phrases:StoredPhrase[]}
export type StorageAccess={getItem:(key:string)=>string|null;setItem:(key:string,value:string)=>void}
export const PHRASE_STORAGE_KEY='speakrecall.phrases.v1'
const text=(value:unknown,max=2000):value is string=>typeof value==='string'&&value.trim().length>0&&value.length<=max
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
function validPhrase(value:unknown):value is StoredPhrase{
 if(!object(value)||!text(value.id,100)||!text(value.createdAt,100)||!Number.isFinite(Date.parse(value.createdAt))||!text(value.japanese,1000)||typeof value.context!=='string'||value.context.length>2000||!text(value.english)||typeof value.explanation!=='string'||value.explanation.length>2000)return false
 const material=value.materials
 if(material===null)return value.source==='manual'||(value.source==='ai'&&['pending','processing','failed'].includes(String(value.materialStatus)))
 if(!object(material)||!text(material.english)||!text(material.explanation)||!text(material.target_structure,500))return false
 if(material.variations!==undefined&&(!Array.isArray(material.variations)||![3,4,5].includes(material.variations.length)||!material.variations.every(item=>object(item)&&text(item.prompt)&&text(item.reference)&&text(item.structure,500))))return false
 if(material.practice_type!==undefined&&!['pattern','reaction','fixed_phrase','vocabulary'].includes(String(material.practice_type)))return false
 if(material.target_forms!==undefined&&(!Array.isArray(material.target_forms)||material.target_forms.length>8||!material.target_forms.every(form=>text(form,500))))return false
 const sentence=material.sentence_practice,conversation=material.conversation_practice
 return object(sentence)&&text(sentence.prompt)&&text(sentence.reference)&&object(conversation)&&text(conversation.context)&&text(conversation.partner)&&text(conversation.prompt)&&text(conversation.reference)
}
export function readPhrases(storage:StorageAccess):StoredPhrase[]{
 const raw=storage.getItem(PHRASE_STORAGE_KEY);if(raw===null)return []
 return decodePhraseStore(JSON.parse(raw))
}
export function decodePhraseStore(data:unknown):StoredPhrase[]{
 if(!object(data)||data.version!==1||!Array.isArray(data.phrases)||!data.phrases.every(validPhrase))throw new Error('Invalid phrase storage')
 if(new Set(data.phrases.map(phrase=>phrase.id)).size!==data.phrases.length)throw new Error('Duplicate phrase IDs')
 return data.phrases.map(phrase=>({...phrase,source:phrase.source??(phrase.materials?'ai':'manual'),practiceType:phrase.materials?normalizePracticeType(phrase.materials.practice_type):undefined,targetExpression:phrase.materials?.target_structure}))
}
function write(storage:StorageAccess,phrases:StoredPhrase[]){const data:PhraseStore={version:1,phrases};storage.setItem(PHRASE_STORAGE_KEY,JSON.stringify(data))}
export function savePhrase(storage:StorageAccess,draft:PhraseDraft,saveId?:string):StoredPhrase{
 const phrases=readPhrases(storage)
 const existing=saveId?phrases.find(phrase=>phrase.id===saveId):undefined
 if(existing)return existing
 const phrase:StoredPhrase={...draft,source:draft.source??(draft.materials?'ai':'manual'),practiceType:draft.materials?normalizePracticeType(draft.materials.practice_type):undefined,targetExpression:draft.materials?.target_structure,id:saveId??newId(),createdAt:new Date().toISOString(),nextReviewAt:new Date().toISOString(),reviewStep:0,hasReviewed:false}
 if(!validPhrase(phrase)||(phrase.materials&&(phrase.english!==phrase.materials.english||!hasValidLearningReferences(phrase.materials))))throw new Error('Invalid phrase')
 write(storage,[phrase,...phrases]);return phrase
}
export function updatePhraseMaterials(storage:StorageAccess,id:string,materials:PhraseSuggestion):StoredPhrase{
 const phrases=readPhrases(storage),original=phrases.find(phrase=>phrase.id===id)
 if(!original||materials.english!==original.english)throw new Error('Materials belong to a different English expression')
 materials=retainInsight(materials,original.materials?.expressionInsight)
 const updated:StoredPhrase={...original,practiceType:normalizePracticeType(materials.practice_type),targetExpression:materials.target_structure,explanation:materials.explanation,materials}
 if(!validPhrase(updated)||!hasValidLearningReferences(materials))throw new Error('Invalid updated phrase')
 write(storage,phrases.map(phrase=>phrase.id===id?updated:phrase));return updated
}
export function editManualPhrase(storage:StorageAccess,id:string,data:{japanese:string;english:string;context:string}):StoredPhrase{
 const phrases=readPhrases(storage),original=phrases.find(phrase=>phrase.id===id)
 if(!original)throw new Error('Missing phrase')
 const updated:StoredPhrase={...original,...data,source:'manual',materials:null,explanation:'',practiceType:undefined,targetExpression:undefined}
 if(!validPhrase(updated))throw new Error('Invalid phrase')
 write(storage,phrases.map(phrase=>phrase.id===id?updated:phrase));return updated
}
export function deletePhrase(storage:StorageAccess,id:string){write(storage,readPhrases(storage).filter(phrase=>phrase.id!==id))}
export function saveLocalAttempts(storage:StorageAccess,id:string,attempts:SavedAttempt[],complete:boolean,schedule:boolean){
 const phrases=readPhrases(storage),original=phrases.find(card=>card.id===id)
 if(!original)throw new Error('Missing phrase')
 const binary=attempts.some(a=>a.session_id!==undefined||a.is_recalled!==undefined||['recalled','not_yet'].includes(a.self_rating))
 const sid=attempts[0]?.session_id
 const priorSession=sid?original.reviewSessions?.[sid]:undefined
 if(binary){
  if(!sid||attempts.length<1||attempts.length>MAX_ATTEMPTS||new Set(attempts.map(a=>a.event_id)).size!==attempts.length||attempts.some(a=>a.session_id!==sid||typeof a.is_recalled!=='boolean'||a.self_rating!==(a.is_recalled?'recalled':'not_yet')))throw new Error('Invalid binary session')
  if(priorSession&&priorSession.scheduled!==schedule)throw new Error('Conflicting session')
 }
 const previous=new Map((original.attempts??[]).map(item=>[item.event_id,item]))
 const withMetadata=(item:SavedAttempt):SavedAttempt=>item.question_id?item:{...item,question_id:item.exercise_id,category:item.exercise_id.includes('-variation-')?'application':item.exercise_id.includes('-conversation-')||item.exercise_id.endsWith('-transfer')?'conversation':'original',grammar:null}
 for(const raw of attempts){
  const item=withMetadata(raw),prior=previous.get(item.event_id),old=prior?withMetadata(prior):undefined
  if(old&&(old.self_rating!==item.self_rating||old.session_id!==item.session_id||old.is_recalled!==item.is_recalled||old.exercise_id!==item.exercise_id||old.prompt!==item.prompt||old.reference!==item.reference||(binary&&old.practiced_at!==item.practiced_at)||questionMetadataKey(old)!==questionMetadataKey(item)))throw new Error('Conflicting attempt')
  if(binary&&priorSession?.complete&&!old)throw new Error('Completed session')
  previous.set(item.event_id,old??item)
 }
 let updated:StoredPhrase={...original,attempts:[...previous.values()]}
 if(binary&&sid){
  const session=[...previous.values()].filter(a=>a.session_id===sid)
  if(session.length!==attempts.length)throw new Error('Incomplete session snapshot')
  updated.reviewSessions={...original.reviewSessions,[sid]:{scheduled:schedule,complete:priorSession?.complete||complete}}
  if(complete&&schedule&&!priorSession?.complete){
   const success=session.every(a=>a.is_recalled===true),now=new Date()
   updated={...updated,...nextReview(original.reviewStep??0,reviewResult(attempts.map(a=>a.is_recalled===true)),now),hasReviewed:true,mastery:advanceMastery(masteryOf(original),success,now),completedSessions:[...(original.completedSessions??[]),sid]}
  }
 }
 write(storage,phrases.map(card=>card.id===id?updated:card))
 const last=attempts.at(-1)
 if(!binary&&complete&&schedule&&last&&['again','hard','good'].includes(last.self_rating))recordLocalReview(storage,id,last.self_rating as ReviewRecord['rating'],last.event_id,last.exercise_id)
}

export function recordLocalReview(storage:StorageAccess,id:string,rating:ReviewRecord['rating'],eventId:string,exerciseId:string,now=new Date()):StoredPhrase{
 const phrases=readPhrases(storage),original=phrases.find(phrase=>phrase.id===id)
 if(!original)throw new Error('Missing phrase')
 const previous=original.reviews?.find(event=>event.eventId===eventId)
 if(previous){if(previous.rating!==rating||previous.exerciseId!==exerciseId)throw new Error('Conflicting review event');return original}
 // Ratings from before the two-choice review: Hard keeps the step, Again starts over, both tomorrow.
 const next=nextReview(original.reviewStep??0,reviewResult([rating==='good']),now)
 const {nextReviewAt}=next,reviewStep=rating==='good'?next.reviewStep:rating==='again'?0:original.reviewStep??0
 const updated={...original,hasReviewed:true,nextReviewAt,reviewStep,reviews:[...(original.reviews??[]),{eventId,rating,exerciseId,practicedAt:now.toISOString(),nextReviewAt}]}
 write(storage,phrases.map(phrase=>phrase.id===id?updated:phrase));return updated
}
