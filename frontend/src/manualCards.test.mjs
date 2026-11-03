import {test} from 'node:test'
import assert from 'node:assert/strict'
import {savePhrase,readPhrases,editManualPhrase,deletePhrase,recordLocalReview} from './phraseStorage.ts'
import {createInitialState,practiceReducer as reduce} from './practiceModel.ts'
const draft={japanese:'ありえない！',english:'No way!',context:'驚いたとき',source:'manual',materials:null,explanation:''}
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
test('250 manual cards survive reload without AI or arbitrary count limit',()=>{
 const storage=memory()
 for(let i=0;i<250;i++)savePhrase(storage,{...draft,japanese:`フレーズ${i}`})
 assert.equal(readPhrases(storage).length,250)
 assert.ok(readPhrases(storage).every(p=>p.materials===null&&p.source==='manual'))
})
test('manual practice uses only the saved phrase for every rating',()=>{
 const phrase=savePhrase(memory(),draft)
 for(const rating of ['again','hard','good']){
  let s=createInitialState('flashcard',phrase)
  assert.equal(s.exercise.reference,draft.english)
  assert.deepEqual(s.lesson.variations,[])
  s=reduce(reduce(reduce(s,{type:'reveal'}),{type:'rate',value:rating}),{type:'next'})
  assert.equal(s.phase,'complete');assert.equal(s.attempts.length,1)
 }
})
test('manual editing and deletion preserve other cards',()=>{
 const storage=memory(),first=savePhrase(storage,draft),other=savePhrase(storage,draft)
 const updated=editManualPhrase(storage,first.id,{japanese:'まさか',english:'No way!',context:''})
 assert.equal(updated.materials,null);assert.equal(updated.id,first.id)
 deletePhrase(storage,first.id)
 assert.deepEqual(readPhrases(storage).map(p=>p.id),[other.id])
})
test('local review retries are idempotent and Again resets the interval',()=>{
 const storage=memory(),card=savePhrase(storage,draft),now=new Date('2026-11-03T00:00:00Z')
 for(const [i,days] of [1,3,7].entries()){
  const updated=recordLocalReview(storage,card.id,'good',`event${i}`,'original',now)
  assert.equal(Date.parse(updated.nextReviewAt)-now.getTime(),days*86400000)
 }
 const retried=recordLocalReview(storage,card.id,'good','event2','original',now)
 assert.equal(retried.reviews.length,3)
 const again=recordLocalReview(storage,card.id,'again','event3','original',now)
 assert.equal(again.reviewStep,0);assert.equal(Date.parse(again.nextReviewAt)-now.getTime(),86400000)
})
