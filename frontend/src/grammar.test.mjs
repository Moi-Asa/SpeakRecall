import {test} from 'node:test'
import assert from 'node:assert/strict'
import {taggedDraft} from '../tests/grammarSamples.ts'
import {validGrammar} from './grammar.ts'
import {grammarCounts} from './grammarStats.ts'
import {createInitialState,practiceReducer as reduce} from './practiceModel.ts'
import {savePhrase,readPhrases,saveLocalAttempts} from './phraseStorage.ts'
import {saveSession,restoreSession} from './practiceSessionStorage.ts'
const now=new Date('2026-11-05T00:00:00Z'),memory=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}}
const answer=(state,value)=>reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value,practicedAt:now.toISOString()}),{type:'next',random:0,practicedAt:now.toISOString()})
for(const kind of ['pattern','vocabulary','reaction'])test(`${kind}: tagged pairs survive save, switch, restart and history without AI`,t=>{
 t.mock.method(globalThis,'fetch',()=>{throw Error('No AI in practice')})
 const storage=memory(),card=savePhrase(storage,taggedDraft(kind))
 let state=answer(createInitialState('flashcard',readPhrases(storage)[0]),'hard')
 state=reduce(state,{type:'change-question',random:0.99})
 const question=state.exercise;assert.ok(question.question_id);assert.equal(question.category,'application')
 saveSession(storage,'owner','review',card,true,'76f34340-801b-444a-a178-84ea8a5b05ec',state,now)
 state=restoreSession(storage,'owner','review',card,true,now).state
 assert.deepEqual(state.exercise.grammar,question.grammar);assert.equal(state.exercise.question_id,question.question_id)
 state=answer(state,'again');const last=state.attempts.at(-1)
 assert.equal(last.question_id,question.question_id);assert.equal(last.reference,question.reference)
 const attempts=state.attempts.map((item,index)=>({event_id:`event-${index}`,exercise_id:item.exerciseId,input_mode:'flashcard',answer:null,ai_result:null,self_rating:item.rating,prompt:item.prompt,reference:item.reference,practiced_at:item.practicedAt,...(item.question_id?{question_id:item.question_id,category:item.category,grammar:item.grammar}:{})}))
 saveLocalAttempts(storage,card.id,attempts,false,false);saveLocalAttempts(storage,card.id,attempts,false,false)
 let fluent=answer(createInitialState('flashcard',card),'good');assert.equal(fluent.exercise.category,'conversation');fluent=answer(fluent,'good');assert.equal(fluent.phase,'complete');assert.equal(fluent.attempts.length,2)
 const saved=readPhrases(storage)[0].attempts
 assert.equal(saved.length,2);assert.equal(saved[1].question_id,question.question_id)
 assert.deepEqual(saved[1].grammar,question.grammar)
 assert.ok(saved[0].question_id);assert.equal(saved[0].category,'original')
 assert.throws(()=>saveLocalAttempts(storage,card.id,[{...saved[1],grammar:{...saved[1].grammar,polarity:saved[1].grammar.polarity==='affirmative'?'negative':'affirmative'}}],false,false),/Conflicting/)
})
test('past and perfect/past participle are independent; mismatched and duplicate labels rejected',()=>{
 const questions=taggedDraft().materials.variations
 assert.equal(questions[0].grammar.tense_time,'past');assert.equal(questions[0].grammar.aspect,'simple')
 assert.ok(!questions[0].grammar.structures.includes('past_participle'))
 assert.equal(questions[3].grammar.tense_time,'present');assert.equal(questions[3].grammar.aspect,'perfect');assert.ok(questions[3].grammar.structures.includes('past_participle'))
 assert.equal(validGrammar({...questions[0].grammar,primary_skill:'perfect'}),false)
 assert.equal(validGrammar({...questions[0].grammar,structures:['gerund','gerund']}),false)
})
test('tag counts deduplicate events and require enough distinct questions without diagnosing ability',()=>{
 const grammar=taggedDraft().materials.variations[1].grammar
 const records=Array.from({length:6},(_,i)=>({event_id:`event-${i}`,question_id:`question-${i%3}`,category:'application',grammar,self_rating:i%2?'hard':'again'}))
 const groups=grammarCounts([...records,...records])
 const negative=groups.find(item=>item.label==='polarity:negative')
 assert.equal(negative.total,6);assert.equal(negative.questionCount,3);assert.equal(negative.hasMinimumSample,true);assert.equal(negative.referenceOnly,true)
 assert.equal(grammarCounts(records.slice(0,2))[0].hasMinimumSample,false)
 assert.deepEqual(grammarCounts([{event_id:'old',self_rating:'again'}]),[])
 const fragment=taggedDraft('reaction').materials.variations[0]
 assert.deepEqual(grammarCounts([{event_id:'fragment',question_id:fragment.question_id,category:'application',grammar:fragment.grammar,self_rating:'hard'}]),[])
})

import {saveAttempts,listAttempts} from './cloudApi.ts'
test('cloud history preserves question identity/category/tags after reload using v2',async t=>{
 const question=taggedDraft().materials.variations[1]
 const records=[{event_id:'8301f4ab-b5e0-419f-9f43-ae02ab5c3f72',exercise_id:'card-'+question.question_id,question_id:question.question_id,category:question.category,grammar:question.grammar,input_mode:'flashcard',answer:null,ai_result:null,self_rating:'hard',prompt:question.prompt,reference:question.reference,practiced_at:now.toISOString()}]
 let stored
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.ok(url.includes('/cards/card/attempts'))
  if(init.method==='POST'){const body=JSON.parse(init.body);assert.equal(body.history_version,2);assert.equal(body.schedule,false);stored=body.attempts;return Response.json({saved:1})}
  return Response.json(stored)
 })
 await saveAttempts('card',records,true,false)
 assert.deepEqual(await listAttempts('card'),records)
})
