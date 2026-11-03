import {test} from 'node:test'
import assert from 'node:assert/strict'
import {savePhrase,readPhrases,saveLocalAttempts} from './phraseStorage.ts'
import {createInitialState,practiceReducer} from './practiceModel.ts'
test('speaking attempt snapshots persist and individual practice never changes schedule',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}
 const card=savePhrase(storage,{japanese:'まさか',english:'No way!',context:'',source:'manual',materials:null,explanation:''})
 let state=createInitialState('flashcard',card)
 state=practiceReducer(state,{type:'reveal'})
 state=practiceReducer(state,{type:'rate',value:'good'})
 state=practiceReducer(state,{type:'next',practicedAt:'2026-11-03T00:00:00Z'})
 assert.equal(state.attempts[0].reference,'No way!')
 const attempt={event_id:'event',exercise_id:state.attempts[0].exerciseId,input_mode:'flashcard',answer:null,ai_result:null,self_rating:'good',prompt:state.attempts[0].prompt,reference:state.attempts[0].reference,practiced_at:state.attempts[0].practicedAt}
 saveLocalAttempts(storage,card.id,[attempt],true,false)
 saveLocalAttempts(storage,card.id,[attempt],true,false)
 let stored=readPhrases(storage)[0]
 assert.equal(stored.attempts.length,1);assert.equal(stored.nextReviewAt,card.nextReviewAt)
 saveLocalAttempts(storage,card.id,[attempt],true,true)
 stored=readPhrases(storage)[0]
 assert.equal(stored.reviews.length,1);assert.equal(stored.hasReviewed,true)
})
