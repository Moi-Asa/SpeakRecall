import test from 'node:test'
import assert from 'node:assert/strict'
import {demoCards,memoryCards} from '../src/lib/demo.ts'
import {createInitialState,createLesson,practiceReducer,MAX_ATTEMPTS} from '../../shared/domain/practiceModel.ts'
import {nativeAttemptRecords} from '../../shared/domain/nativeHistory.ts'
import {saveSession,restoreSession} from '../../shared/domain/practiceSessionStorage.ts'
import {readPhrases,saveLocalAttempts,savePhrase} from '../../shared/domain/phraseStorage.ts'
import {createNativeApi} from '../src/lib/apiClient.ts'
const sid='0f94f78f-cce5-446f-8b4e-c8992a030167'
const answer=(state,rating)=>practiceReducer(practiceReducer(state,{type:'reveal'}),{type:'rate',value:rating,practicedAt:'2026-11-10T04:00:00.000Z'})
test('demo includes five usable applications, two conversations, and an isolated manual card',()=>{
 const cards=demoCards(),lesson=createLesson(cards[0]);assert.equal(cards.length,2);assert.equal(lesson.manual,false);assert.equal(lesson.variations.length,5);assert.equal(lesson.conversations.length,2);assert.equal(createLesson(cards[1]).manual,true)
 const memory=memoryCards(cards);savePhrase(memory,{japanese:'こんにちは',english:'Hello.',context:'',explanation:'',materials:null,source:'manual'},'new-demo-card');assert.equal(readPhrases(memory).length,3);assert.equal(demoCards().length,2)
})
test('native review uses the same maximum three questions and two-success finish',()=>{
 const card=demoCards()[0];let state=createInitialState('flashcard',card,true)
 state=answer(state,'recalled');assert.notEqual(state.phase,'complete');state=answer(state,'recalled');assert.equal(state.phase,'complete');assert.equal(state.attempts.length,2)
 state=createInitialState('flashcard',card,true);for(let i=0;i<MAX_ATTEMPTS;i++)state=answer(state,'not_yet');assert.equal(MAX_ATTEMPTS,3);assert.equal(state.phase,'complete');assert.equal(state.attempts.length,3)
})
test('resume produces identical event IDs, timestamps, metadata and an idempotent completed session',()=>{
 const card=demoCards()[0],memory=memoryCards([card]),checkpoints=memoryCards();let state=answer(createInitialState('flashcard',card,true),'recalled')
 saveSession(checkpoints,'demo','review',card,true,sid,state);const restored=restoreSession(checkpoints,'demo','review',card,true);assert.ok(restored);assert.equal(restoreSession(checkpoints,'another-owner','review',card,true),null)
 assert.deepEqual(nativeAttemptRecords(restored.state,restored.sessionId),nativeAttemptRecords(state,sid))
 state=answer(restored.state,'recalled');const attempts=nativeAttemptRecords(state,sid);saveLocalAttempts(memory,card.id,attempts,true,true);const first=readPhrases(memory)[0];saveLocalAttempts(memory,card.id,attempts,true,true);const retried=readPhrases(memory)[0];assert.deepEqual(retried,first);assert.equal(retried.attempts.length,2);assert.equal(retried.completedSessions.length,1)
})
test('individual practice saves history without moving scheduled mastery or due date',()=>{
 const card=demoCards()[1],memory=memoryCards([card]),state=answer(createInitialState('flashcard',card,false),'recalled');saveLocalAttempts(memory,card.id,nativeAttemptRecords(state,sid),true,false);const result=readPhrases(memory)[0];assert.equal(result.nextReviewAt,card.nextReviewAt);assert.equal(result.hasReviewed,false);assert.equal(result.attempts.length,1)
})
test('queue retries keep generation id; binary snapshots preserve the exact saved request',async()=>{
 const calls=[],api=createNativeApi('https://api.example',async()=>({owner:'owner',accessToken:'user-token'}),async(url,init)=>{calls.push({url,body:JSON.parse(init.body),auth:init.headers.Authorization});return new Response(JSON.stringify({id:'card',source:'ai',materials:null}),{status:200})})
 const input={japanese:'もう一度',english:'Could you repeat that?',context:'',generationId:sid};await api.queue(input);await api.queue(input);assert.deepEqual(calls[0],calls[1]);assert.equal(calls[0].body.generation_id,sid)
 const state=answer(createInitialState('flashcard',demoCards()[1],false),'recalled'),records=nativeAttemptRecords(state,sid);await api.attempts('card',records,true,false);await api.attempts('card',records,true,false);assert.deepEqual(calls[2],calls[3]);assert.equal(calls[2].body.history_version,3);assert.equal(calls[2].body.schedule,false)
})
