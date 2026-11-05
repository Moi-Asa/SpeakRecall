import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInitialState,practiceReducer as reduce,exerciseByStage,sentenceExercise} from './practiceModel.ts'
import {savePhrase,readPhrases,saveLocalAttempts} from './phraseStorage.ts'
import {dueCards} from './reviewQueue.ts'
const draft={japanese:'もう一度言ってもらえますか',english:sentenceExercise.reference,context:'',explanation:'丁寧な依頼',materials:{english:sentenceExercise.reference,explanation:'丁寧な依頼',target_structure:sentenceExercise.structure,sentence_practice:sentenceExercise,variations:[exerciseByStage.fluency,{...exerciseByStage.fluency,prompt:'それを書いてもらいましょう',reference:'Could you write that down, please?'},{...exerciseByStage.fluency,prompt:'単語を説明してもらいましょう',reference:'Could you explain that word, please?'}],conversation_practice:exerciseByStage.transfer}}
const sequences=[['good','good'],['again','hard','again','hard','good'],['good','hard','good','good'],['again','again','again','again','again']]
for(const sequence of sequences)for(const scheduled of [true,false])test(`${sequence.join('→')}: completed history is idempotent, schedule=${scheduled}`,()=>{
 const map=new Map(),storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)}
 const next=savePhrase(storage,{japanese:'次のカード',english:'Next.',context:'',explanation:'',materials:null,source:'manual'})
 const card=savePhrase(storage,draft),snapshot=dueCards([{...card,nextReviewAt:'2020-01-01T00:00:00Z'},{...next,nextReviewAt:'2020-01-02T00:00:00Z'}])
 assert.equal(snapshot[0].id,card.id)
 let state=createInitialState('flashcard',card)
 for(const [index,value] of sequence.entries()){
  assert.notEqual(state.phase,'complete')
  state=reduce(state,{type:'reveal'})
  state=reduce(state,{type:'rate',value,practicedAt:'2026-11-05T00:00:00Z'})
  state=reduce(state,{type:'next',random:0,practicedAt:'2026-11-05T00:00:00Z'})
  assert.equal(state.attempts.length,index+1)
  const attempts=state.attempts.map((attempt,i)=>({event_id:`event-${i}`,exercise_id:attempt.exerciseId,input_mode:'flashcard',answer:null,ai_result:null,self_rating:attempt.rating,prompt:attempt.prompt,reference:attempt.reference,practiced_at:attempt.practicedAt}))
  const complete=state.phase==='complete'
  saveLocalAttempts(storage,card.id,attempts,complete,scheduled)
  saveLocalAttempts(storage,card.id,attempts,complete,scheduled)
  const saved=readPhrases(storage).find(item=>item.id===card.id)
  assert.equal(saved.attempts.length,index+1)
  assert.equal(saved.reviews?.length??0,complete&&scheduled?1:0)
 }
 assert.equal(state.phase,'complete');assert.equal(state.attempts.length,sequence.length)
 assert.equal(reduce(state,{type:'next'}),state)
 const saved=readPhrases(storage).find(item=>item.id===card.id)
 assert.deepEqual(saved.attempts.map(item=>item.self_rating),sequence)
 if(scheduled){
  assert.equal(saved.reviews[0].rating,sequence.at(-1))
  assert.equal(saved.reviews[0].exerciseId,state.attempts.at(-1).exerciseId)
  assert.deepEqual(dueCards(readPhrases(storage)).map(item=>item.id),[next.id])
 }else assert.equal(saved.nextReviewAt,card.nextReviewAt)
 // The captured queue's next card remains available after the current one completes.
 assert.equal(snapshot[1].id,next.id)
})
