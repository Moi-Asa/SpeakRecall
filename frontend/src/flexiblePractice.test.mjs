import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createInitialState,practiceReducer as reduce,createLesson} from './practiceModel.ts'
import {hasValidLearningReferences} from './variationValidation.ts'
import {savePhrase,readPhrases} from './phraseStorage.ts'
import {wireMaterials,createCard,listAttempts} from './cloudApi.ts'
import {saveSession,restoreSession} from './practiceSessionStorage.ts'
const fixtures=JSON.parse(readFileSync(new URL('../../scripts/evals/curated_v2.json',import.meta.url),'utf8'))
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}}
const date=new Date('2026-11-05T00:00:00Z')
const answer=(s,r)=>reduce(reduce(reduce(s,{type:'reveal'}),{type:'rate',value:r,practicedAt:date.toISOString()}),{type:'next',random:0,practicedAt:date.toISOString()})
for(const draft of fixtures)test(`${draft.id}: flexible 5+2 survive storage and review without AI`,t=>{
 t.mock.method(globalThis,'fetch',()=>{throw Error('No AI in review')})
 assert.equal(hasValidLearningReferences(draft.materials),true)
 const storage=memory(),card=savePhrase(storage,draft),read=readPhrases(storage)[0]
 assert.equal(createLesson(read).manual,false)
 assert.deepEqual(wireMaterials(read.materials).variations,draft.materials.variations)
 let state=createInitialState('flashcard',{...card,hasReviewed:true,mastery:{level:'practicing',successDays:0,failureSessions:0,lastSuccessDay:null}},true,0)
 assert.equal(state.kind,'variation');assert.equal(state.recallContext,'independent')
 assert.deepEqual(state.exercise.practiceMethods,draft.materials.variations[0].practiceMethods)
 state=answer(state,'hard');assert.equal(state.kind,'variation');assert.equal(state.recallContext,'after_reference')
 state=answer(state,'good');assert.equal(state.kind,'conversation');assert.equal(state.attempts[0].recall_context,'independent')
 assert.equal(state.attempts[1].recall_context,'after_reference')
 state=answer(state,'good');assert.equal(state.phase,'complete');assert.equal(state.attempts.length,3)
})
test('reveal then change question is cued even before the first rating; restart/checkpoint preserve condition',()=>{
 const storage=memory(),card={...savePhrase(storage,fixtures[0]),hasReviewed:true,mastery:{level:'practicing',successDays:0,failureSessions:0,lastSuccessDay:null}}
 let state=createInitialState('flashcard',card,true,0)
 state=reduce(reduce(state,{type:'reveal'}),{type:'change-question',random:0})
 assert.equal(state.recallContext,'after_reference');assert.equal(state.attempts.length,0)
 saveSession(storage,'test','review',card,true,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',state,date)
 const restored=restoreSession(storage,'test','review',card,true,date)
 assert.equal(restored.state.recallContext,'after_reference');assert.equal(restored.state.referenceSeen,true)
 state=answer(restored.state,'again');assert.equal(state.kind,'original');assert.equal(state.recallContext,'after_reference')
})
test('edited/wrong labels cannot enforce exact reaction answers in v2; duplicates are still rejected',()=>{
 const material=structuredClone(fixtures[3].materials);material.practice_type='reaction'
 assert.equal(hasValidLearningReferences(material),true)
 material.variations[1].reference=material.variations[0].reference
 assert.equal(hasValidLearningReferences(material),false)
})

test('method counts keep independent, cued and unknown records separate',async()=>{
 const {practiceMethodCounts}=await import('./practiceMethodStats.ts')
 const base={question_id:'q',category:'application',self_rating:'good',practiceMethods:['expansion','context']}
 const counts=practiceMethodCounts([{...base,event_id:'1',recall_context:'independent'},{...base,event_id:'2',recall_context:'after_reference'},{...base,event_id:'3'},{...base,event_id:'2',recall_context:'after_reference'}])
 assert.equal(counts.length,6);assert.ok(counts.every(row=>row.total===1&&!row.hasMinimumSample&&row.referenceOnly))
})

test('restart within the same session does not become an independent recall',()=>{
 const card={...fixtures[0],id:'restart',createdAt:date.toISOString(),hasReviewed:true,mastery:{level:'practicing',successDays:0,failureSessions:0,lastSuccessDay:null}}
 let state=createInitialState('flashcard',card,true,0)
 state=reduce(reduce(state,{type:'reveal'}),{type:'restart'})
 assert.equal(state.recallContext,'after_reference');assert.equal(state.referenceSeen,true)
})

for(const record of JSON.parse(readFileSync(new URL('../../scripts/evals/live_v11.json',import.meta.url),'utf8')))test(`live replay ${record.id}: serialized nullable tags remain usable`,()=>{
 const material={...record.result,practice_type:record.result.practiceType,target_structure:record.result.targetExpression}
 assert.equal(hasValidLearningReferences(material),true)
 assert.equal(createLesson({id:record.id,japanese:'テスト',english:material.english,context:'',materials:material}).manual,false)
})
test('cloud save/read preserves methods and nullable grammar inside materials JSON',async t=>{
 const draft=fixtures[0]
 t.mock.method(globalThis,'fetch',async(_url,init)=>{const body=JSON.parse(init.body);return Response.json({...body,id:'cloud',created_at:date.toISOString()})})
 const card=await createCard(draft)
 assert.equal(card.materials.exerciseVersion,2)
 assert.deepEqual(card.materials.variations,draft.materials.variations)
 assert.equal(card.materials.variations[0].grammar,null)
})

test('cloud history reads snake-case database method tags back into the client contract',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json([{question_id:'q',category:'application',practice_methods:['expansion'],recall_context:'independent',grammar:null}]))
 const [item]=await listAttempts('cloud')
 assert.deepEqual(item.practiceMethods,['expansion']);assert.equal(item.recall_context,'independent')
})
