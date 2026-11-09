import { test } from 'node:test'
import assert from 'node:assert/strict'
import { savePhrase, readPhrases, PHRASE_STORAGE_KEY } from './phraseStorage.ts'
import { createInitialState, practiceReducer as reduce, MAX_ATTEMPTS } from './practiceModel.ts'

export const draft = {japanese:'予約を変更したいです',context:'ホテルで予約日を変更する',english:'I would like to change my reservation.',explanation:'丁寧に希望を伝える表現です。',materials:{english:'I would like to change my reservation.',explanation:'丁寧に希望を伝える表現です。',target_structure:'I would like to + verb',sentence_practice:{prompt:'部屋を変更したいと伝えてください。',reference:'I would like to change my room.'},conversation_practice:{context:'カフェで飲み物を注文する',partner:'What would you like?',prompt:'紅茶を注文しましょう。',reference:'I would like to order tea.'}}}
function memory() { const values = new Map(); return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)} }
function answer(state,rating) { return reduce(reduce(reduce(state,{type:'reveal'}),{type:'rate',value:rating}),{type:'next',random:state.kind==='variation' && state.variationCursor===1?0.9:0}) }

test('save and reload preserves edited English and all generated exercises', () => {
  const storage=memory()
  const first=savePhrase(storage,{...draft,english:'I would like to update my booking.',materials:{...draft.materials,english:'I would like to update my booking.'}})
  const second=savePhrase(storage,{...draft,japanese:'別のフレーズ'})
  const restored=readPhrases(storage)
  assert.equal(restored.length,2)
  assert.equal(restored[0].id,second.id)
  assert.equal(restored[1].english,first.english)
  assert.deepEqual(restored[1].materials,{...draft.materials,english:first.english})
  assert.notEqual(first.id,second.id)
})
test('invalid or blocked storage is not silently overwritten', () => {
  for(const raw of ['bad JSON', JSON.stringify({version:2,phrases:[]}),JSON.stringify({version:1,phrases:[{id:'incomplete'}]})]) {
    const storage=memory();storage.setItem(PHRASE_STORAGE_KEY,raw)
    assert.throws(()=>readPhrases(storage))
    assert.throws(()=>savePhrase(storage,draft))
    assert.equal(storage.getItem(PHRASE_STORAGE_KEY),raw)
  }
  const blocked={getItem:()=>null,setItem:()=>{throw new Error('quota')}}
  assert.throws(()=>savePhrase(blocked,draft))
})
test('saved lesson uses user English, generated variation and new-context conversation', () => {
  const phrase=savePhrase(memory(),{...draft,english:'I would like to update my booking.',materials:{...draft.materials,english:'I would like to update my booking.'}})
  let state=createInitialState('flashcard',phrase)
  assert.equal(state.exercise.reference,phrase.english)
  assert.equal(state.exercise.prompt,phrase.japanese)
  state=answer(state,'again')
  assert.equal(state.stage,'recall')
  assert.equal(state.exercise.reference,phrase.english)
  assert.equal(state.exercise.hint,undefined)
  state=answer(state,'hard')
  assert.equal(state.exercise.prompt,phrase.materials.sentence_practice.prompt)
  assert.equal(state.exercise.reference,phrase.materials.sentence_practice.reference)
  state=answer(createInitialState('flashcard',phrase),'good')
  assert.equal(state.exercise.context,phrase.materials.conversation_practice.context)
  assert.equal(state.exercise.partner,phrase.materials.conversation_practice.partner)
  assert.equal(state.exercise.reference,phrase.materials.conversation_practice.reference)
  state=answer(state,'good')
  assert.equal(state.phase,'complete')
  assert.ok(state.attempts.every(item=>item.phraseId===phrase.id))
  const restarted=reduce(state,{type:'restart'})
  assert.equal(restarted.exercise.reference,phrase.english)
  assert.equal(restarted.lesson.phraseId,phrase.id)
})
test('auxiliary evaluation and attempt limit keep the saved lesson; no saved data uses sample', () => {
  const phrase=savePhrase(memory(),draft)
  let state=createInitialState('flashcard',phrase)
  state=reduce(reduce(state,{type:'reveal'}),{type:'rate',value:'good'})
  state=reduce(state,{type:'evaluate',value:'uncertain'})
  state=reduce(state,{type:'next',random:state.kind==='variation' && state.variationCursor===1?0.9:0})
  assert.equal(state.stage,'transfer')
  assert.equal(state.exercise.reference,phrase.materials.conversation_practice.reference)
  while(state.phase!=='complete') state=answer(state,'again')
  assert.equal(state.attempts.length,MAX_ATTEMPTS)
  assert.equal(createInitialState().lesson.phraseId,null)
  assert.equal(createInitialState().exercise.id,'sentence-repeat-request')
})

test('new variation materials persist with no loss and work alongside legacy records', () => {
  const storage=memory()
  const legacy=savePhrase(storage,draft)
  const materials={...draft.materials,variations:[1,2,3].map(index=>({prompt:`問題${index}`,reference:`I would like to try option ${index}.`,structure:draft.materials.target_structure}))}
  const saved=savePhrase(storage,{...draft,materials})
  assert.deepEqual(readPhrases(storage)[0].materials.variations,materials.variations)
  assert.equal(readPhrases(storage)[1].id,legacy.id)
  assert.equal(createInitialState('flashcard',legacy).lesson.variations.length,1)
  const state=createInitialState('flashcard',saved)
  assert.equal(state.lesson.variations.length,3)
  const first=answer(state,'hard')
  assert.equal(first.exercise.prompt,materials.variations[0].prompt)
  const second=answer(first,'hard')
  assert.equal(second.exercise.prompt,materials.variations[1].prompt)
  assert.equal(answer(first,'again').exercise.id,state.lesson.initial.id)
})

import { distinctVariations } from './variationValidation.ts'

test('legacy repeated original is not presented as a variation and remains readable', () => {
  const storage=memory()
  const repeated={...draft,materials:{...draft.materials,sentence_practice:{prompt:draft.japanese+'。',reference:draft.english}}}
  const saved=savePhrase(storage,repeated)
  const restored=readPhrases(storage)[0]
  assert.equal(restored.id,saved.id)
  let state=createInitialState('flashcard',restored)
  assert.equal(state.lesson.variations.length,0)
  assert.equal(state.exercise.prompt,draft.japanese)
  state=answer(state,'hard')
  assert.equal(state.phase,'complete')
  assert.equal(state.kind,'original')
})
test('old stored duplicate arrays are filtered for practice without modifying storage', () => {
  const storage=memory()
  const variations=[
    {prompt:draft.japanese+'。',reference:'A different English answer.',structure:draft.materials.target_structure},
    {prompt:'別の日本語',reference:'I would like to order tea.',structure:draft.materials.target_structure},
    {prompt:'別の日本語。',reference:'I would like to order coffee.',structure:draft.materials.target_structure},
  ]
  savePhrase(storage,{...draft,materials:{...draft.materials,variations}})
  const raw=storage.getItem(PHRASE_STORAGE_KEY)
  const state=createInitialState('flashcard',readPhrases(storage)[0])
  assert.equal(state.lesson.variations.length,1)
  assert.equal(state.lesson.variations[0].reference,'I would like to order tea.')
  assert.equal(storage.getItem(PHRASE_STORAGE_KEY),raw)
  assert.equal(distinctVariations(variations,draft.japanese,draft.english).length,1)
})

test('three distinct mock Japanese/English pairs survive reload and each card switch', () => {
  const pairs=[
    {prompt:'結局それを買った',reference:'I ended up buying it.',structure:'end up + -ing'},
    {prompt:'結局家にいた',reference:'I ended up staying home.',structure:'end up + -ing'},
    {prompt:'結局考えが変わった',reference:'I ended up changing my mind.',structure:'end up + -ing'},
  ]
  const storage=memory()
  savePhrase(storage,{...draft,japanese:'結局行かなかった',english:'I ended up not going.',materials:{...draft.materials,english:'I ended up not going.',target_structure:'end up + -ing',variations:pairs}})
  for(let reload=0;reload<2;reload++) {
    let state=createInitialState('flashcard',readPhrases(storage)[0])
    assert.equal(state.exercise.prompt,'結局行かなかった')
    assert.equal(state.exercise.reference,'I ended up not going.')
    state=answer(state,'hard')
    for(const pair of pairs) {
      assert.equal(state.phase,'prompt')
      assert.equal(state.exercise.prompt,pair.prompt)
      assert.equal(state.exercise.reference,pair.reference)
      const revealed=reduce(state,{type:'reveal'})
      assert.equal(revealed.phase,'revealed')
      assert.equal(revealed.exercise.reference,pair.reference)
      state=reduce(revealed,{type:'change-question',random:pairs.indexOf(pair)===0?0:0.99})
    }
  }
})

import { updatePhraseMaterials } from './phraseStorage.ts'
test('adding generated materials upgrades an old phrase without losing original or other records', () => {
  const storage=memory()
  const phrase=savePhrase(storage,draft)
  const other=savePhrase(storage,{...draft,japanese:'別のフレーズ'})
  const materials={...draft.materials,variations:[1,2,3].map(index=>({prompt:`追加問題${index}`,reference:`I would like to try option ${index}.`,structure:draft.materials.target_structure}))}
  const updated=updatePhraseMaterials(storage,phrase.id,materials)
  assert.equal(updated.id,phrase.id)
  assert.equal(updated.createdAt,phrase.createdAt)
  assert.equal(updated.english,phrase.english)
  assert.equal(updated.japanese,phrase.japanese)
  assert.equal(readPhrases(storage).length,2)
  assert.equal(readPhrases(storage)[0].id,other.id)
  const state=reduce(createInitialState('flashcard',phrase),{type:'replace-lesson',phrase:updated})
  assert.equal(state.lesson.variations.length,3)
  assert.equal(state.phase,'prompt')
  assert.equal(readPhrases(storage).find(item=>item.id===phrase.id).materials.variations.length,3)
})

test('reaction lessons reuse the expression across contexts and preserve practice type on reload',()=>{
  const storage=memory()
  const materials={...draft.materials,practice_type:'reaction',english:'That makes sense.',target_structure:'That makes sense.',variations:[1,2,3].map(i=>({prompt:`相手の説明${i}を理解したことを伝えましょう。`,reference:'That makes sense.',structure:'That makes sense.'}))}
  materials.sentence_practice = {...materials.sentence_practice, reference: materials.english}
  materials.conversation_practice = {...materials.conversation_practice, reference: materials.english}
  savePhrase(storage,{...draft,japanese:'なるほど',english:'That makes sense.',materials})
  const restored=readPhrases(storage)[0]
  assert.equal(restored.materials.practice_type,'reaction')
  let state=createInitialState('flashcard',restored)
  state=answer(state,'hard')
  assert.equal(state.exercise.title,'Situation practice')
  assert.equal(state.exercise.reference,'That makes sense.')
  const first=state.exercise.prompt
  state=answer(state,'hard')
  assert.notEqual(state.exercise.prompt,first)
  assert.equal(state.exercise.reference,'That makes sense.')
})


import { hasValidLearningReferences } from './variationValidation.ts'
function noWayMaterials() {
  return {...draft.materials,practice_type:'reaction',english:'No way!!',target_structure:'No way!!',target_forms:[],sentence_practice:{prompt:'驚きを伝えてください。',reference:'No way!!'},conversation_practice:{context:'友達が宝くじに当たったと聞く',partner:'I won the lottery!',prompt:'驚きを伝えましょう。',reference:'No way!!'},variations:[1,2,3].map(i=>({prompt:`驚く場面${i}で反応しましょう。`,reference:'No way!!',structure:'No way!!'}))}
}
test('all reaction answer locations are checked, including conversation',()=>{
  for(const type of ['reaction','fixed_phrase']) {
    for(const location of ['sentence','variation','conversation']) {
      const material=noWayMaterials();material.practice_type=type
      assert.equal(hasValidLearningReferences(material),true)
      if(location==='sentence')material.sentence_practice.reference='Did you hear what happened?'
      if(location==='variation')material.variations[0].reference='Did you hear what happened?'
      if(location==='conversation')material.conversation_practice.reference='Did you hear what happened?'
      assert.equal(hasValidLearningReferences(material),false)
    }
  }
})
test('bad newly generated materials cannot be saved and old data is quarantined without deletion',()=>{
  const storage=memory()
  const material=noWayMaterials()
  const good=savePhrase(storage,{...draft,english:material.english,materials:material})
  const raw=JSON.parse(storage.getItem(PHRASE_STORAGE_KEY))
  raw.phrases[0].materials.conversation_practice.reference='Did you hear what happened?'
  storage.setItem(PHRASE_STORAGE_KEY,JSON.stringify(raw))
  const bad=readPhrases(storage)[0]
  assert.equal(createInitialState('flashcard',bad).lesson.needsRegeneration,true)
  const originalRaw=storage.getItem(PHRASE_STORAGE_KEY)
  assert.throws(()=>savePhrase(storage,bad))
  assert.equal(storage.getItem(PHRASE_STORAGE_KEY),originalRaw)
  const updated=updatePhraseMaterials(storage,good.id,noWayMaterials())
  assert.equal(createInitialState('flashcard',updated).lesson.needsRegeneration,false)
  assert.equal(updated.id,good.id)
})
test('pattern and vocabulary references retain whole-word targets',()=>{
  for(const type of ['pattern','vocabulary']) {
    const material={...draft.materials,practice_type:type,target_forms:['would like to']}
    assert.equal(hasValidLearningReferences(material),true)
    material.conversation_practice={...material.conversation_practice,reference:'Tea is good.'}
    assert.equal(hasValidLearningReferences(material),false)
  }
  const material={...draft.materials,target_forms:['art']}
  assert.equal(hasValidLearningReferences(material),false)
})


test('saving English with stale materials is rejected; canonical classification is persisted',()=>{
  const storage=memory()
  assert.throws(()=>savePhrase(storage,{...draft,english:'I changed the expression.'}))
  const saved=savePhrase(storage,draft)
  assert.equal(saved.practiceType,'pattern')
  assert.equal(saved.targetExpression,draft.materials.target_structure)
  assert.throws(()=>updatePhraseMaterials(storage,saved.id,{...draft.materials,english:'Different English.'}))
  const raw=JSON.parse(storage.getItem(PHRASE_STORAGE_KEY)).phrases[0]
  assert.equal(raw.practiceType,'pattern')
  assert.equal(raw.targetExpression,draft.materials.target_structure)
})
test('legacy fixed_phrase data remains readable as reaction without overwriting the stored record',()=>{
  const storage=memory()
  const materials=noWayMaterials();materials.practice_type='fixed_phrase'
  const saved=savePhrase(storage,{...draft,english:materials.english,materials})
  const raw=storage.getItem(PHRASE_STORAGE_KEY)
  const loaded=readPhrases(storage)[0]
  assert.equal(loaded.practiceType,'reaction')
  assert.equal(loaded.id,saved.id)
  assert.equal(storage.getItem(PHRASE_STORAGE_KEY),raw)
})

test('overlong generated scene is quarantined without rewriting stored data',()=>{
 const storage=memory()
 const phrase=savePhrase(storage,{...draft,materials:{...draft.materials,conversation_practice:{...draft.materials.conversation_practice,context:'場面'.repeat(50)}}})
 const restored=readPhrases(storage)[0]
 assert.equal(createInitialState('flashcard',restored).lesson.needsRegeneration,true)
 assert.equal(restored.materials.conversation_practice.context.length,100)
 assert.equal(restored.id,phrase.id)
})
