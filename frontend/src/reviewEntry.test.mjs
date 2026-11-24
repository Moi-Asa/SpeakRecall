import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInitialState,practiceReducer as reduce,hasCompletedReview,MAX_ATTEMPTS} from './practiceModel.ts'
import {saveSession,restoreSession} from './practiceSessionStorage.ts'
import {taggedDraft} from '../tests/grammarSamples.ts'
const card={...taggedDraft(),id:'review-card',createdAt:'2020-01-01T00:00:00Z',hasReviewed:true,mastery:{level:'practicing',successDays:0,failureSessions:0,lastSuccessDay:null}}
const now=new Date('2026-11-05T00:00:00Z')
const answer=(state,value)=>reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value,practicedAt:now.toISOString()}),{type:'next',random:0,practicedAt:now.toISOString()})
test('first learning and unfinished practice never infer completion from age, schedule or Good attempts',()=>{
 for(const history of [{hasReviewed:false},{hasReviewed:undefined,reviewStep:3,nextReviewAt:'2020-01-01'},{hasReviewed:undefined,attempts:[{self_rating:'good'},{self_rating:'good'}]}]){
  const state=createInitialState('flashcard',{...card,...history,mastery:undefined},true,0.9)
  assert.equal(state.kind,'original');assert.equal(state.exercise.prompt,card.japanese)
 }
})
test('completed Review starts randomly within exactly five saved applications, with answer closed',t=>{
 t.mock.method(globalThis,'fetch',()=>{throw Error('Review must not call AI')})
 const seen=new Set()
 for(const random of [0,0.21,0.41,0.61,0.99]){
  const state=createInitialState('flashcard',card,true,random)
  assert.equal(state.kind,'variation');assert.equal(state.phase,'prompt');assert.equal(state.rating,null)
  assert.equal(state.exercise.category,'application');assert.equal(state.exercise.hint,undefined)
  assert.equal(state.attempts.length,0);assert.equal(state.exercise.reference,card.materials.variations.find(item=>item.question_id===state.exercise.question_id).reference)
  seen.add(state.exercise.question_id)
 }
 assert.equal(seen.size,5)
})
test('explicit mastery selects available applications; incomplete history never infers mastery',()=>{
 const complete={...card,hasReviewed:undefined,reviews:[{eventId:'done',rating:'good',practicedAt:'2026-11-03T00:00:00Z',nextReviewAt:'2026-11-04T00:00:00Z'}]}
 assert.equal(hasCompletedReview(complete),true)
 assert.equal(createInitialState('flashcard',complete,true,0).kind,'variation')
 for(const reviews of [[],[{}],[{eventId:'x',rating:'good',practicedAt:'invalid',nextReviewAt:'2026-11-04'}],[{eventId:'x',rating:'good',practicedAt:'2099-01-01',nextReviewAt:'2099-01-02'}]])assert.equal(createInitialState('flashcard',{...card,mastery:undefined,hasReviewed:undefined,reviews},true).kind,'original')
 assert.equal(createInitialState('flashcard',{...card,materials:null,source:'manual'},true).kind,'original')
 const old={...card,materials:{...card.materials,variations:card.materials.variations.slice(0,3)}}
 assert.equal(createInitialState('flashcard',old,true).kind,'variation')
 assert.equal(createInitialState('flashcard',card,false).kind,'original')
})
test('Again returns to original; Hard/Good keep categories and record the actual answered question',()=>{
 for(const value of ['again','hard','good']){
  const before=createInitialState('flashcard',card,true,0.6),after=answer(before,value)
  assert.equal(after.kind,value==='again'?'original':value==='hard'?'variation':'conversation')
  assert.equal(after.phase,'prompt');assert.equal(after.rating,null)
  assert.equal(after.attempts[0].question_id,before.exercise.question_id)
  assert.equal(after.attempts[0].category,'application')
  if(value==='again'){assert.equal(after.exercise.prompt,card.japanese);assert.equal(after.exercise.hint,undefined)}
 }
})
test('Good streak and fourth answer stop before any Again/original fallback question can appear',()=>{
 let state=answer(createInitialState('flashcard',card,true),'good')
 state=answer(state,'good');assert.equal(state.phase,'complete');assert.equal(state.attempts.length,2)
 state=createInitialState('flashcard',card,true)
 for(const rating of ['hard','hard','hard','again'])state=answer(state,rating)
 assert.equal(state.phase,'complete');assert.equal(state.attempts.length,MAX_ATTEMPTS)
 assert.equal(state.kind,'variation')
})
test('switching resets Show Answer without consuming attempts, and resumption keeps the current question',()=>{
 const data=new Map(),storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
 let state=createInitialState('flashcard',card,true,0)
 state=reduce(state,{type:'reveal'});state=reduce(state,{type:'change-question',random:0.99})
 assert.equal(state.phase,'prompt');assert.equal(state.attempts.length,0)
 saveSession(storage,'owner','review',card,true,'3b846d65-6bd6-4e6c-8a61-985eb08db952',state,now)
 const restored=restoreSession(storage,'owner','review',card,true,now).state
 assert.equal(restored.exercise.question_id,state.exercise.question_id);assert.equal(restored.phase,'prompt')
 assert.equal(restored.attempts.length,0)
 const restarted=reduce(restored,{type:'restart'})
 assert.equal(restarted.kind,'variation');assert.equal(restarted.phase,'prompt')
})

import {saveAttempts} from './cloudApi.ts'
test('original-only attempts request v2 too, preserving original/category identifiers without AI',async t=>{
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.ok(url.endsWith('/cards/card/attempts'))
  const body=JSON.parse(init.body);assert.equal(body.history_version,2);assert.equal(body.complete,false)
  assert.equal(body.attempts[0].exercise_id,'card-sentence')
  return Response.json({saved:1})
 })
 await saveAttempts('card',[{event_id:'event',exercise_id:'card-sentence',input_mode:'flashcard',answer:null,ai_result:null,self_rating:'again',prompt:card.japanese,reference:card.english,practiced_at:now.toISOString()}],false,true)
})
