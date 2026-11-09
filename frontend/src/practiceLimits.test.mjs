import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createInitialState,practiceReducer as reduce,MAX_ATTEMPTS} from './practiceModel.ts'
import {saveSession,restoreSession,sessionKey} from './practiceSessionStorage.ts'
const source=JSON.parse(readFileSync(new URL('../../scripts/evals/curated_v2.json',import.meta.url),'utf8'))[0]
const card={...source,id:'limits',createdAt:'2026-11-09T00:00:00Z',hasReviewed:true,mastery:{level:'practicing',successDays:0,failureSessions:0,lastSuccessDay:null},materials:{...source.materials,variations:source.materials.variations.slice(0,5)}}
const now=new Date('2026-11-09T00:00:00Z')
const answer=(s,r)=>reduce(reduce(reduce(s,{type:'reveal'}),{type:'rate',value:r,practicedAt:now.toISOString()}),{type:'next',random:0,practicedAt:now.toISOString()})
test('five new applications start reviewed cards; third rating finishes and no fourth is recorded',()=>{
 assert.equal(MAX_ATTEMPTS,3)
 let state=createInitialState('flashcard',card,true,0)
 assert.equal(state.kind,'variation');assert.equal(state.lesson.variations.length,5)
 state=answer(state,'hard');state=answer(state,'hard');assert.equal(state.phase,'prompt')
 state=answer(state,'again');assert.equal(state.phase,'complete');assert.equal(state.attempts.length,3)
 assert.equal(answer(state,'good').attempts.length,3)
})
test('Good twice still finishes after two answers with five applications',()=>{
 const state=answer(answer(createInitialState('flashcard',card,true,0),'good'),'good')
 assert.equal(state.phase,'complete');assert.equal(state.attempts.length,2);assert.equal(state.completionReason,'good-streak')
})
test('old in-progress four-answer checkpoint keeps history and completes without another answer',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
 const state=answer(answer(createInitialState('flashcard',card,true,0),'hard'),'hard')
 saveSession(storage,'owner','review',card,true,id,state,now)
 const key=sessionKey('owner','review'),raw=JSON.parse(storage.getItem(key))
 raw.attempts=[...raw.attempts,...raw.attempts];raw.phase='prompt';raw.stage='fluency';raw.rating=null;storage.setItem(key,JSON.stringify(raw))
 const restored=restoreSession(storage,'owner','review',card,true,now)
 assert.equal(restored.state.phase,'complete');assert.equal(restored.state.attempts.length,4);assert.equal(restored.sessionId,id)
 assert.equal(reduce(restored.state,{type:'next'}),restored.state)
})

test('Good streak on the third answer retains its reason after restoring',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
 let state=createInitialState('flashcard',card,true,0)
 for(const rating of ['hard','good','good'])state=answer(state,rating)
 assert.equal(state.completionReason,'good-streak')
 saveSession(storage,'owner','review',card,true,id,state,now)
 assert.equal(restoreSession(storage,'owner','review',card,true,now).state.completionReason,'good-streak')
})
