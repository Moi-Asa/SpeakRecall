import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInitialState,practiceReducer as reduce,chooseDifferent,MAX_ATTEMPTS} from './practiceModel.ts'
import {generateMaterials} from './api.ts'
import {savePhrase,readPhrases} from './phraseStorage.ts'
import {createCard,listCards} from './cloudApi.ts'
const english='I ended up not going.'
const pairs=[['結局それを買った','I ended up buying it.'],['結局家にいた','I ended up staying home.'],['結局バスに乗った','I ended up taking the bus.'],['結局歩いた','I ended up walking.'],['結局泳いだ','I ended up swimming.']]
const conversations=[{context:'週末の予定を友達に話す',partner:'Did you go out?',prompt:'結局家にいたと伝える',reference:'I ended up staying home.'},{context:'通勤について同僚に話す',partner:'Did you take the train?',prompt:'結局歩いたと伝える',reference:'I ended up walking.'}]
const materials={english,explanation:'結果を表す構文',practice_type:'pattern',target_structure:'end up + -ing',target_forms:['ended up'],sentence_practice:{prompt:'元の表現を言う',reference:english},variations:pairs.map(([prompt,reference])=>({prompt,reference,structure:'end up + -ing'})),conversation_practice:conversations[0],conversations}
const draft={japanese:'結局行かなかった',english,context:'',explanation:materials.explanation,materials}
const card={...draft,id:'saved',createdAt:'2026-11-05T00:00:00Z'}
const answer=(state,value,random=0)=>reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value}),{type:'next',random})

test('all five variations and both conversations survive local reload and cloud round trip',async t=>{
 let json=null;const store={getItem:()=>json,setItem:(_,value)=>{json=value}}
 savePhrase(store,draft);const loaded=readPhrases(store)[0]
 assert.deepEqual(loaded.materials,materials)
 let row
 t.mock.method(globalThis,'fetch',async(_,init)=>{if(init.method==='POST'){row={...JSON.parse(init.body),id:'cloud',created_at:card.createdAt};return Response.json(row)}return Response.json([row])})
 await createCard(draft);const [cloud]=await listCards()
 assert.deepEqual(cloud.materials,materials)
 assert.equal(createInitialState('flashcard',cloud).lesson.variations.length,5)
 assert.equal(createInitialState('flashcard',cloud).lesson.conversations.length,2)
})
test('Hard always selects an application; Good always a conversation unless complete',()=>{
 for(const first of ['again','hard','good'])for(const next of ['hard','good']){
  let state=answer(createInitialState('flashcard',card),first,0.8)
  const previous=state.exercise.id
  state=answer(state,next,0.9)
  if(first==='good'&&next==='good'){assert.equal(state.phase,'complete');continue}
  assert.equal(state.kind,next==='hard'?'variation':'conversation')
  assert.notEqual(state.exercise.id,previous)
 }
})
test('random selection reaches every saved candidate and excludes the immediate previous one',()=>{
 const lesson=createInitialState('flashcard',card).lesson
 for(const pool of [lesson.variations,lesson.conversations]){
  const seen=new Set([0,0.24,0.49,0.74,0.99].map(random=>chooseDifferent(pool,'original',random).id))
  assert.equal(seen.size,pool.length)
  for(const current of pool)for(const random of [0,0.5,0.99])assert.notEqual(chooseDifferent(pool,current.id,random).id,current.id)
 }
})
test('manual switching resets Show answer, retains category, consumes no attempts and calls no API',t=>{
 t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected API')})
 for(const rating of ['hard','good']){
  let state=answer(createInitialState('flashcard',card),rating)
  for(let i=0;i<20;i++){
   const before=state;state=reduce(state,{type:'reveal'});state=reduce(state,{type:'change-question',random:(i%5)/5})
   assert.equal(state.kind,before.kind);assert.notEqual(state.exercise.id,before.exercise.id)
   assert.equal(state.phase,'prompt');assert.deepEqual(state.attempts,before.attempts)
   const pair=(state.kind==='variation'?materials.variations:materials.conversations).find(item=>item.prompt===state.exercise.prompt)
   assert.equal(state.exercise.reference,pair.reference)
  }
 }
})
for(const sequence of [['good','good'],['good','hard','good','good'],['again','hard','again','hard'],['good','hard','good','again'],['hard','hard','hard','hard']])test(`completion: ${sequence.join('→')}`,()=>{
 let state=createInitialState('flashcard',card)
 for(const rating of sequence)state=answer(state,rating)
 assert.equal(MAX_ATTEMPTS,4);assert.equal(state.phase,'complete');assert.equal(state.attempts.length,sequence.length)
 assert.equal(reduce(state,{type:'change-question'}),state)
})
test('Again returns to the original while history records the actual switched pair',()=>{
 let state=answer(createInitialState('flashcard',card),'hard')
 state=reduce(state,{type:'change-question',random:0.99});const question=state.exercise
 state=answer(state,'again')
 assert.equal(state.kind,'original');assert.equal(state.exercise.id,state.lesson.initial.id);assert.equal(state.exercise.reference,card.english)
 assert.equal(state.attempts.at(-1).prompt,question.prompt);assert.equal(state.attempts.at(-1).reference,question.reference)
})
test('missing category never switches to the other category',()=>{
 let state=createInitialState('flashcard',card);state={...state,lesson:{...state.lesson,variations:[]}}
 state=answer(state,'hard');assert.equal(state.phase,'complete');assert.equal(state.kind,'original')
})
for(const damage of ['short','missing','duplicate-scene','bad-second-answer'])test(`invalid new generation rejected: ${damage}`,async t=>{
 const output=structuredClone(materials)
 if(damage==='short')output.variations=output.variations.slice(0,3)
 if(damage==='missing')delete output.conversations
 if(damage==='duplicate-scene')output.conversations[1]={...output.conversations[0]}
 if(damage==='bad-second-answer')output.conversations[1].reference='Unrelated answer.'
 t.mock.method(globalThis,'fetch',async()=>Response.json(output))
 await assert.rejects(generateMaterials(card.japanese,'',english,new AbortController().signal))
})
