import {createInitialState,MAX_ATTEMPTS} from './practiceModel.ts'
import type {PracticeState,Exercise,Attempt} from './practiceModel'
import type {StoredPhrase,StorageAccess} from './phraseStorage'
import {japanDay} from './reviewQueue.ts'
export type SessionKind='review'|'individual'
export const sessionKey=(owner:string,kind:SessionKind)=>`speakrecall.session.v1:${encodeURIComponent(owner)}:${kind}`
const signature=(card:StoredPhrase)=>{
 const value=JSON.stringify([card.japanese,card.english,card.context,card.materials]);let hash=2166136261
 for(let i=0;i<value.length;i++)hash=Math.imul(hash^value.charCodeAt(i),16777619)
 return `${value.length}:${hash>>>0}`
}
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
export function attemptEventId(sessionId:string,index:number){return sessionId.slice(0,-2)+index.toString(16).padStart(2,'0')}
export function clearSession(storage:StorageAccess,owner:string,kind?:SessionKind){
 for(const item of kind?[kind]:['review','individual'] as const)try{storage.setItem(sessionKey(owner,item),'null')}catch{/* Keep server history independent of local storage availability. */}
}
export function saveSession(storage:StorageAccess,owner:string,kind:SessionKind,card:StoredPhrase,scheduled:boolean,sessionId:string,state:PracticeState,now=new Date()){
 const attempt=(item:Attempt)=>({exerciseId:item.exerciseId,stage:item.stage,kind:item.kind,recall_context:item.recall_context,rating:item.rating,practicedAt:item.practicedAt})
 storage.setItem(sessionKey(owner,kind),JSON.stringify({version:2,referenceSeen:state.referenceSeen,recallContext:state.recallContext,day:japanDay(now),phraseId:card.id,signature:signature(card),scheduled,sessionId,stage:state.stage,kind:state.kind,exerciseId:state.exercise.id,phase:state.phase,hint:Boolean(state.exercise.hint),rating:state.rating,completionReason:state.completionReason,attempts:state.attempts.map(attempt)}))
}
export function restoreSession(storage:StorageAccess,owner:string,kind:SessionKind,card:StoredPhrase,scheduled:boolean,now=new Date()):{state:PracticeState;sessionId:string}|null{
 try{
  const raw=JSON.parse(storage.getItem(sessionKey(owner,kind))??'null')
  if(!raw||raw.version!==2||raw.day!==japanDay(now)||raw.phraseId!==card.id||raw.signature!==signature(card)||raw.scheduled!==scheduled||!uuid(raw.sessionId))return null
  const initial=createInitialState('flashcard',card,kind==='review'&&scheduled),lesson=initial.lesson
  const find=(id:string,category:string):Exercise|undefined=>category==='original'?[lesson.initial,...Object.values(lesson.byStage)].find(item=>item.id===id):category==='variation'?lesson.variations.find(item=>item.id===id):category==='conversation'?lesson.conversations.find(item=>item.id===id):undefined
  const exercise=find(raw.exerciseId,raw.kind)
  const rating=(value:unknown)=>['again','hard','good','recalled','not_yet'].includes(String(value))
  const stage=(value:unknown)=>['recall','fluency','transfer','repair'].includes(String(value))
  if(!exercise||!['prompt','revealed','complete'].includes(raw.phase)||(!stage(raw.stage)&&raw.stage!=='complete')||!Array.isArray(raw.attempts)||raw.attempts.length>5||!(raw.rating===null||rating(raw.rating)))return null
  if(raw.stage==='complete'&&raw.phase!=='complete'||raw.phase==='prompt'&&raw.rating!==null||raw.phase==='complete'&&(raw.attempts.length===0||raw.stage!=='complete'))return null
  const attempts:Attempt[]=[]
  for(const item of raw.attempts){
   const question=find(item.exerciseId,item.kind)
   if(!question||!stage(item.stage)||!rating(item.rating)||typeof item.practicedAt!=='string'||!Number.isFinite(Date.parse(item.practicedAt)))return null
   attempts.push({...(question.question_id?{question_id:question.question_id,category:question.category,grammar:question.grammar??null,...(question.practiceMethods?.length?{practiceMethods:question.practiceMethods}:{})}:{}),recall_context:['independent','after_reference'].includes(item.recall_context)?item.recall_context:null,exerciseId:question.id,stage:item.stage,kind:item.kind,rating:item.rating,practicedAt:item.practicedAt,phraseId:card.id,mode:'flashcard',structure:question.structure,prompt:question.prompt,reference:question.reference,evaluation:null})
  }
  const reachedLimit=attempts.length>=MAX_ATTEMPTS
  const hint=raw.hint===true&&['recall','repair'].includes(raw.stage)?{hint:`使う構文：${exercise.structure}`,title:raw.stage==='recall'?'Guided recall':'Try with a hint'}:{}
  return {sessionId:raw.sessionId,state:{...initial,referenceSeen:raw.referenceSeen===true||raw.attempts.length>0||raw.phase==='revealed'||raw.phase==='complete',recallContext:['independent','after_reference'].includes(raw.recallContext)?raw.recallContext:null,stage:reachedLimit?'complete':raw.stage,phase:reachedLimit?'complete':raw.phase,kind:raw.kind,exercise:{...exercise,...hint},variationCursor:raw.kind==='variation'?lesson.variations.indexOf(exercise):raw.kind==='conversation'?lesson.conversations.indexOf(exercise):-1,rating:raw.rating,evaluation:null,attempts,completionReason:reachedLimit&&raw.phase!=='complete'?'limit':['success','good-streak','limit','conversation'].includes(raw.completionReason)?raw.completionReason:null}}
 }catch{return null}
}
export function resumableCard(storage:StorageAccess,owner:string,kind:SessionKind,cards:StoredPhrase[],scheduled:boolean,now=new Date()){
 try{
  const raw=JSON.parse(storage.getItem(sessionKey(owner,kind))??'null')
  const card=cards.find(item=>item.id===raw?.phraseId)
  if(card&&restoreSession(storage,owner,kind,card,scheduled,now))return card
 }catch{/* Invalid checkpoints never affect cards or history. */}
 clearSession(storage,owner,kind);return undefined
}
export const browserCheckpointStorage:StorageAccess={getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)}
