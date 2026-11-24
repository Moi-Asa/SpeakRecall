import {test} from 'node:test'
import assert from 'node:assert/strict'
import {taggedDraft} from '../tests/grammarSamples.ts'
import {createInitialState,practiceReducer as reduce,ratings,MAX_ATTEMPTS} from './practiceModel.ts'
import {masteryOf,advanceMastery} from './mastery.ts'
import {savePhrase,readPhrases,saveLocalAttempts} from './phraseStorage.ts'
import {saveSession,restoreSession,attemptEventId,sessionKey} from './practiceSessionStorage.ts'
const now=new Date('2026-11-09T03:00:00Z'),sid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const card={...taggedDraft(),id:'card',createdAt:now.toISOString(),hasReviewed:true}
const progress=level=>({level,successDays:0,failureSessions:0,lastSuccessDay:null})
const start=level=>createInitialState('flashcard',{...card,mastery:progress(level)},true,0)
const answer=(s,ok)=>reduce(reduce(s,{type:'reveal'}),{type:'rate',value:ok?'recalled':'not_yet',practicedAt:now.toISOString()})
const memory=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}}
test('only two current ratings; maximum is four at user request',()=>{
 assert.deepEqual(ratings.map(r=>r.label),['まだ','言えた']);assert.equal(MAX_ATTEMPTS,4)
})
for(const [level,kind] of [['learning','original'],['practicing','variation'],['mastering','conversation']])test(`${level} starts ${kind} with answer closed and independent`,()=>{
 const state=start(level);assert.equal(state.kind,kind);assert.equal(state.phase,'prompt');assert.equal(state.recallContext,'independent');assert.equal(state.exercise.hint,undefined)
})
test('old Good/Hard history never infers new mastery',()=>{
 const legacy={...card,reviews:[{rating:'good',eventId:'old',practicedAt:now.toISOString(),nextReviewAt:now.toISOString()}]}
 assert.equal(masteryOf(legacy).level,'learning');assert.equal(createInitialState('flashcard',legacy,true).kind,'original')
})
test('mastered successful conversation ends after one; a miss steps down without changing persisted mastery',()=>{
 assert.equal(answer(start('mastering'),true).phase,'complete')
 let s=answer(start('mastering'),false);assert.equal(s.kind,'variation');assert.equal(s.mastery,'mastering');assert.equal(s.phase,'prompt')
 s=answer(s,false);assert.equal(s.kind,'original');s=answer(s,true);assert.equal(s.phase,'prompt');s=answer(s,true);assert.equal(s.phase,'complete');assert.equal(s.attempts.length,4)
})
test('learning succeeds in two; practicing succeeds in two; four misses stop and repeated actions cannot append',()=>{
 for(const level of ['learning','practicing']){
  let s=answer(start(level),true);assert.equal(s.phase,'prompt');s=answer(s,true);assert.equal(s.phase,'complete');assert.equal(s.attempts.length,2)
  s=start(level);for(let i=0;i<3;i++)s=answer(s,false)
  assert.equal(s.phase,'prompt');s=answer(s,false)
  assert.equal(s.phase,'complete');assert.equal(answer(s,false),s)
 }
})
test('two recalled in a row finish at any point; a miss between them does not count',()=>{
 const run=sequence=>{let s=start('learning');for(const mark of sequence)s=answer(s,mark==='o');return s}
 for(const [sequence,phase] of [['oo','complete'],['xo','prompt'],['xoo','complete'],['ox','prompt'],['oxo','prompt'],['oxoo','complete'],['xxoo','complete'],['oxox','complete'],['xxxx','complete']]){
  const s=run(sequence);assert.equal(s.phase,phase,sequence);assert.equal(s.attempts.length,sequence.length)
 }
 let mastered=answer(start('mastering'),false);mastered=answer(mastered,true);assert.equal(mastered.phase,'prompt');assert.equal(answer(mastered,true).phase,'complete')
})
test('no grade before reveal; switching closes answer and does not record an assessment',()=>{
 let s=start('practicing');assert.equal(reduce(s,{type:'rate',value:'recalled'}),s)
 const id=s.exercise.id;s=reduce(reduce(s,{type:'reveal'}),{type:'change-question',random:.99})
 assert.notEqual(s.exercise.id,id);assert.equal(s.phase,'prompt');assert.equal(s.attempts.length,0);assert.equal(s.recallContext,'after_reference')
})
test('missing materials and manual mastered cards safely use original and finish in one',()=>{
 const s=createInitialState('flashcard',{...card,source:'manual',materials:null,mastery:progress('mastering')},true)
 assert.equal(s.kind,'original');assert.equal(answer(s,false).phase,'complete')
})
test('separate days promote; repeat same day cannot promote; two failed sessions demote',()=>{
 let p=advanceMastery(progress('learning'),false,now);assert.equal(p.level,'practicing')
 p=advanceMastery(p,true,now);assert.equal(p.successDays,1)
 p=advanceMastery(p,true,now);assert.equal(p.level,'practicing');assert.equal(p.successDays,1)
 p=advanceMastery(p,true,new Date('2026-11-10T03:00:00Z'));assert.equal(p.level,'mastering')
 p=advanceMastery(p,false,now);assert.equal(p.level,'mastering');assert.equal(p.failureSessions,1)
 p=advanceMastery(p,false,now);assert.equal(p.level,'practicing')
})
test('binary checkpoint resumes exact question, closed answer, and event identities',()=>{
 const storage=memory(),c={...card,mastery:progress('mastering')},s=answer(createInitialState('flashcard',c,true,0),false)
 saveSession(storage,'owner','review',c,true,sid,s,now)
 const r=restoreSession(storage,'owner','review',c,true,now)
 assert.equal(r.sessionId,sid);assert.equal(r.state.exercise.id,s.exercise.id);assert.equal(r.state.mastery,'mastering');assert.deepEqual(r.state.attempts,s.attempts)
 const raw=JSON.parse(storage.getItem(sessionKey('owner','review')));raw.version=1;storage.setItem(sessionKey('owner','review'),JSON.stringify(raw))
 assert.equal(restoreSession(storage,'owner','review',c,true,now),null)
})
test('session schedule/mastery only once; a single miss makes final result fail; individual never updates mastery',()=>{
 const storage=memory(),c=savePhrase(storage,taggedDraft(),'card')
 let s=answer(createInitialState('flashcard',c,true),false);s=answer(s,true);s=answer(s,true)
 const records=s.attempts.map((a,i)=>({event_id:attemptEventId(sid,i),session_id:sid,is_recalled:a.rating==='recalled',self_rating:a.rating,exercise_id:a.exerciseId,input_mode:'flashcard',answer:null,ai_result:null,prompt:a.prompt,reference:a.reference,practiced_at:a.practicedAt}))
 saveLocalAttempts(storage,c.id,records,false,true);assert.equal(readPhrases(storage)[0].mastery,undefined)
 saveLocalAttempts(storage,c.id,records,true,true);const first=readPhrases(storage)[0]
 assert.equal(first.mastery.level,'practicing');assert.equal(first.reviewStep,0);assert.equal(first.completedSessions.length,1)
 saveLocalAttempts(storage,c.id,records,true,true);assert.deepEqual(readPhrases(storage)[0],first)
 const individual=records.map((r,i)=>({...r,event_id:attemptEventId('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',i),session_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}))
 saveLocalAttempts(storage,c.id,individual,true,false);assert.deepEqual(readPhrases(storage)[0].mastery,first.mastery)
})
