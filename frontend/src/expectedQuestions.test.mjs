import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createInitialState,practiceReducer as reduce,expectedQuestions,MAX_ATTEMPTS} from './practiceModel.ts'
const source=JSON.parse(readFileSync(new URL('../../scripts/evals/curated_v2.json',import.meta.url),'utf8'))[0]
const card=level=>({...source,id:'expected',createdAt:'2026-11-09T00:00:00Z',hasReviewed:true,mastery:{level,successDays:0,failureSessions:0,lastSuccessDay:null}})
const answer=(state,value)=>reduce(reduce(state,{type:'reveal'}),{type:'rate',value,practicedAt:'2026-11-09T00:00:00Z'})
const sequences=Array.from({length:16},(_,bits)=>[0,1,2,3].map(bit=>bits>>bit&1?'not_yet':'recalled'))
for(const [level,first] of [['learning',2],['practicing',2],['mastering',1]])test(`${level}: the shown total matches every possible session and never shrinks`,()=>{
 for(const sequence of sequences){
  let state=createInitialState('flashcard',card(level),true,0),shown=expectedQuestions(state)
  assert.equal(state.lesson.manual,false);assert.equal(shown,first)
  for(const value of sequence){
   const next=answer(state,value)
   if(next.phase==='complete')assert.equal(next.attempts.length,shown,sequence.join())
   assert.ok(expectedQuestions(next)>=shown);shown=expectedQuestions(next);state=next
   if(state.phase!=='complete')assert.equal(shown,Math.min(MAX_ATTEMPTS,state.attempts.length+(value==='recalled'?1:2)))
   if(state.phase==='complete')break
  }
  assert.equal(state.phase,'complete');assert.equal(shown,state.attempts.length)
 }
})
test('a card without materials shows one question either way',()=>{
 for(const value of ['recalled','not_yet']){
  const state=createInitialState('flashcard',{...card('learning'),materials:null},true,0)
  assert.equal(expectedQuestions(state),1)
  const done=answer(state,value);assert.equal(done.phase,'complete');assert.equal(expectedQuestions(done),1)
 }
})