import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInitialState,practiceReducer as reduce} from './practiceModel.ts'
import {savePhrase,readPhrases} from './phraseStorage.ts'
import {wireMaterials,createCard,listCards} from './cloudApi.ts'

const examples=[
 {type:'pattern',english:'I ended up not going.',target:'end up + -ing',forms:['ended up'],pairs:[['結局それを買った','I ended up buying it.'],['結局家にいた','I ended up staying home.'],['結局バスに乗った','I ended up taking the bus.']]},
 {type:'vocabulary',english:'I was reluctant to go.',target:'reluctant',forms:['reluctant'],pairs:[['彼女は答えるのをためらった','She was reluctant to answer.'],['彼は帰るのをためらった','He was reluctant to leave.'],['私たちは払うのをためらった','We were reluctant to pay.']]},
 {type:'reaction',english:'No way!',target:'No way!',forms:[],pairs:[['友達が宝くじに当たった。驚きを伝える','No way!'],['友達が有名人に会った。驚きを伝える','No way!'],['友達が優勝した。驚きを伝える','No way!']]},
]
function draft(e){return {japanese:'登録した元の日本語',english:e.english,context:'友達と話す',explanation:'表現の説明',materials:{english:e.english,explanation:'表現の説明',practice_type:e.type,target_structure:e.target,target_forms:e.forms,sentence_practice:{prompt:'元の表現を言う',reference:e.english},variations:e.pairs.map(([prompt,reference])=>({prompt,reference,structure:e.target})),conversation_practice:{context:'友達と話す',partner:'What happened?',prompt:e.pairs[2][0],reference:e.pairs[2][1]}}}}
function answer(state,rating){return reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value:rating}),{type:'next',random:state.kind==='variation' && state.variationCursor===1?0.9:0})}
for(const example of examples)test(`${example.type}: stored question/answer pairs survive rotation, Again and history without AI`,t=>{
 t.mock.method(globalThis,'fetch',()=>{throw Error('Practice must not call AI')})
 let data=null;const storage={getItem:()=>data,setItem:(_,value)=>{data=value}}
 savePhrase(storage,draft(example));const card=readPhrases(storage)[0]
 assert.deepEqual(wireMaterials(card.materials).variations,card.materials.variations)
 for(const [index,[prompt,reference]] of example.pairs.entries()){
  let state=createInitialState('flashcard',card)
  state=reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value:'hard'}),{type:'next',random:index/example.pairs.length})
  assert.equal(state.exercise.prompt,prompt);assert.equal(state.exercise.reference,reference)
  state=answer(state,'again')
  assert.equal(state.kind,'original');assert.equal(state.exercise.prompt,card.japanese);assert.equal(state.exercise.reference,card.english)
  assert.equal(state.attempts.at(-1).prompt,prompt);assert.equal(state.attempts.at(-1).reference,reference)
 }
})
for(const damage of ['missing-answer','missing-conversation'])test(`legacy ${damage}: original remains reviewable without fabricated application answer`,()=>{
 const card={...draft(examples[0]),id:'legacy',createdAt:'2026-11-05'}
 if(damage==='absent')delete card.materials.variations
 if(damage==='missing-answer')delete card.materials.variations[1].reference
 if(damage==='copied-original')card.materials.variations[1].reference=card.english
 if(damage==='missing-conversation')delete card.materials.conversation_practice
 let state=createInitialState('flashcard',card)
 assert.equal(state.lesson.needsRegeneration,true);assert.deepEqual(state.lesson.variations,[])
 assert.equal(state.exercise.prompt,card.japanese);assert.equal(state.exercise.reference,card.english)
 state=answer(state,'good');assert.equal(state.phase,'complete');assert.equal(state.attempts.length,1)
})

for(const example of examples)test(`${example.type}: cloud API round trip preserves each pair`,async t=>{
 let row
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(init.method==='POST'){
   row={...JSON.parse(init.body),id:'cloud-card',created_at:'2026-11-05T00:00:00Z'}
   return Response.json(row)
  }
  return Response.json([row])
 })
 const saved=await createCard(draft(example))
 const [loaded]=await listCards()
 assert.deepEqual(loaded.materials.variations,saved.materials.variations)
 let state=createInitialState('flashcard',loaded)
 state=answer(state,'hard')
 assert.equal(state.exercise.prompt,example.pairs[0][0])
 assert.equal(state.exercise.reference,example.pairs[0][1])
})
