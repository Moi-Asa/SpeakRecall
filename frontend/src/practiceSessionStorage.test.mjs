import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInitialState,practiceReducer as reduce,exerciseByStage,sentenceExercise} from './practiceModel.ts'
import {saveSession,restoreSession,resumableCard,clearSession,attemptEventId,sessionKey} from './practiceSessionStorage.ts'
import {savePhrase,saveLocalAttempts,readPhrases} from './phraseStorage.ts'
const now=new Date('2026-11-05T04:00:00Z'),sessionId='af5fdbd5-8e19-4f83-a271-82b47b156d62'
const card={id:'card',createdAt:now.toISOString(),japanese:'もう一度言って',english:sentenceExercise.reference,context:'',explanation:'丁寧な依頼',materials:{english:sentenceExercise.reference,explanation:'丁寧な依頼',target_structure:sentenceExercise.structure,sentence_practice:sentenceExercise,variations:[exerciseByStage.fluency,{...exerciseByStage.fluency,prompt:'書いてもらう',reference:'Could you write that down, please?'},{...exerciseByStage.fluency,prompt:'単語を説明してもらう',reference:'Could you explain that word, please?'}],conversation_practice:exerciseByStage.transfer}}
function memory(){const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)}}
function answer(state,value){return reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value,practicedAt:now.toISOString()}),{type:'next',random:0,practicedAt:now.toISOString()})}
for(const phase of ['prompt','revealed','rated'])test(`resume ${phase} preserves current pair, count and one selected rating`,()=>{
 const storage=memory();let state=answer(createInitialState('flashcard',card),'hard')
 state=reduce(state,{type:'change-question',random:0.99})
 if(phase!=='prompt')state=reduce(state,{type:'reveal'})
 if(phase==='rated')state=reduce(state,{type:'rate',value:'good'})
 saveSession(storage,'alice','review',card,true,sessionId,state,now)
 const restored=restoreSession(storage,'alice','review',card,true,now)
 assert.ok(restored);assert.equal(restored.sessionId,sessionId)
 assert.equal(restored.state.exercise.prompt,state.exercise.prompt);assert.equal(restored.state.exercise.reference,state.exercise.reference)
 assert.equal(restored.state.phase,state.phase);assert.equal(restored.state.rating,state.rating);assert.deepEqual(restored.state.attempts,state.attempts)
 if(phase==='rated')assert.equal(reduce(restored.state,{type:'next',random:0,practicedAt:now.toISOString()}).attempts.length,2)
})
test('one Good survives reopening and the second Good ends without a third question',()=>{
 const storage=memory();const first=answer(createInitialState('flashcard',card),'good')
 saveSession(storage,'alice','review',card,true,sessionId,first,now)
 const final=answer(restoreSession(storage,'alice','review',card,true,now).state,'good')
 assert.equal(final.phase,'complete');assert.equal(final.attempts.length,2)
})
test('fifth attempt survives pending completion replay without changing server event identities',()=>{
 const storage=memory(),saved=savePhrase(storage,{...card,source:'ai'},card.id)
 let state=createInitialState('flashcard',saved)
 for(let i=0;i<5;i++)state=answer(state,'hard')
 saveSession(storage,'alice','review',saved,true,sessionId,state,now)
 const restored=restoreSession(storage,'alice','review',saved,true,now)
 assert.equal(restored.state.phase,'complete');assert.equal(restored.state.attempts.length,5)
 const records=restored.state.attempts.map((item,index)=>({event_id:attemptEventId(restored.sessionId,index),exercise_id:item.exerciseId,input_mode:'flashcard',answer:null,ai_result:null,self_rating:item.rating,prompt:item.prompt,reference:item.reference,practiced_at:item.practicedAt}))
 assert.equal(new Set(records.map(item=>item.event_id)).size,5)
 saveLocalAttempts(storage,saved.id,records,true,true);saveLocalAttempts(storage,saved.id,records,true,true)
 const result=readPhrases(storage)[0];assert.equal(result.attempts.length,5);assert.equal(result.reviews.length,1)
})
test('checkpoints are isolated by account and scheduled/individual mode and cleared on logout',()=>{
 const storage=memory(),state=createInitialState('flashcard',card)
 saveSession(storage,'alice','review',card,true,sessionId,state,now)
 assert.equal(restoreSession(storage,'bob','review',card,true,now),null)
 assert.equal(restoreSession(storage,'alice','individual',card,false,now),null)
 assert.equal(restoreSession(storage,'alice','review',card,false,now),null)
 clearSession(storage,'alice');assert.equal(restoreSession(storage,'alice','review',card,true,now),null)
})
test('date change, deletion and changed materials safely invalidate only checkpoints',()=>{
 const storage=memory(),state=createInitialState('flashcard',card)
 saveSession(storage,'alice','review',card,true,sessionId,state,now)
 assert.equal(restoreSession(storage,'alice','review',card,true,new Date('2026-11-05T15:00:00Z')),null)
 assert.equal(restoreSession(storage,'alice','review',{...card,english:'Changed.'},true,now),null)
 assert.equal(resumableCard(storage,'alice','review',[],true,now),undefined)
 assert.equal(storage.getItem(sessionKey('alice','review')),'null')
})
test('corrupt checkpoint, unknown question, invalid count and storage denial never crash restoration',()=>{
 const storage=memory(),state=createInitialState('flashcard',card)
 for(const damage of ['json','id','count']){
  saveSession(storage,'alice','review',card,true,sessionId,state,now)
  const raw=JSON.parse(storage.getItem(sessionKey('alice','review')))
  if(damage==='id')raw.exerciseId='deleted-question'
  if(damage==='count')raw.attempts=Array(6).fill({})
  storage.setItem(sessionKey('alice','review'),damage==='json'?'bad JSON':JSON.stringify(raw))
  assert.equal(restoreSession(storage,'alice','review',card,true,now),null)
 }
 const denied={getItem:()=>{throw Error('Denied')},setItem:()=>{throw Error('Denied')}}
 assert.equal(restoreSession(denied,'alice','review',card,true,now),null)
 assert.doesNotThrow(()=>clearSession(denied,'alice'))
})

test('changed exercise material and already-completed due lists do not resume an obsolete card',()=>{
 const storage=memory(),state=answer(createInitialState('flashcard',card),'hard')
 saveSession(storage,'alice','review',card,true,sessionId,state,now)
 const changed={...card,materials:{...card.materials,variations:card.materials.variations.map((item,index)=>index?item:{...item,reference:'Could you speak slowly, please?'})}}
 assert.equal(restoreSession(storage,'alice','review',changed,true,now),null)
 assert.equal(resumableCard(storage,'alice','review',[],true,now),undefined)
})
test('an Again hint is preserved but changing to a new problem does not invent a hint after reopening',()=>{
 const storage=memory();let state=answer(createInitialState('flashcard',card),'hard')
 state=answer(state,'again');saveSession(storage,'alice','review',card,true,sessionId,state,now)
 assert.equal(restoreSession(storage,'alice','review',card,true,now).state.exercise.hint,state.exercise.hint)
 state=reduce(state,{type:'change-question',random:0.9});saveSession(storage,'alice','review',card,true,sessionId,state,now)
 assert.equal(restoreSession(storage,'alice','review',card,true,now).state.exercise.hint,undefined)
})
