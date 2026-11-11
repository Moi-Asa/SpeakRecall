import test from 'node:test'
import assert from 'node:assert/strict'
import {historySaveQueue} from '../../shared/historySaveQueue.ts'
import {createInitialState,practiceReducer as reduce} from './practiceModel.ts'
import {nativeAttemptRecords} from '../../shared/domain/nativeHistory.ts'
import {savePhrase,readPhrases,saveLocalAttempts} from './phraseStorage.ts'
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject}}

test('slow history coalesces cumulative snapshots and never starts overlapping requests',async()=>{
 const first=deferred(),last=deferred(),calls=[],statuses=[]
 const queue=historySaveQueue(async value=>{calls.push(value);await (calls.length===1?first:last).promise},(status,value)=>statuses.push([status,value]))
 queue.enqueue('1',[1]);queue.enqueue('1',[1]);queue.enqueue('2',[1,2]);queue.enqueue('3',[1,2,3])
 assert.deepEqual(calls,[[1]])
 first.resolve();await tick();assert.deepEqual(calls,[[1],[1,2,3]])
 assert.deepEqual(statuses.map(s=>s[0]),['saving'])
 last.resolve();await tick();assert.deepEqual(statuses,[['saving',[1]],['saved',[1,2,3]]])
 queue.enqueue('3',[1,2,3]);await tick();assert.equal(calls.length,2)
})
test('failure retains the latest snapshot; retry uses the same IDs after a lost response',async()=>{
 const first=deferred(),writes=new Map(),calls=[],states=[]
 const queue=historySaveQueue(async records=>{calls.push(records);for(const row of records)writes.set(row.id,row);if(calls.length===1)await first.promise},status=>states.push(status))
 queue.enqueue('1',[{id:'stable-1'}]);queue.enqueue('2',[{id:'stable-1'},{id:'stable-2'}])
 first.reject(Error('Response lost after commit'));await tick()
 assert.equal(states.at(-1),'error');assert.equal(calls.length,1)
 queue.enqueue('3',[{id:'stable-1'},{id:'stable-2'},{id:'stable-3'}]);await tick();assert.equal(calls.length,1)
 queue.retry();queue.retry();await tick()
 assert.equal(calls.length,2);assert.equal(writes.size,3);assert.equal(states.at(-1),'saved')
})
test('unmount suppresses notifications and unsent work; checkpoint replay keeps event IDs',async()=>{
 const hold=deferred(),calls=[],statuses=[]
 const queue=historySaveQueue(async value=>{calls.push(value);await hold.promise},status=>statuses.push(status))
 queue.enqueue('1','first');queue.enqueue('2','latest');queue.dispose();hold.resolve();await tick()
 assert.deepEqual(calls,['first']);assert.deepEqual(statuses,['saving'])
 const recovered=historySaveQueue(async value=>calls.push(value),()=>{})
 recovered.enqueue('2','latest');await tick();assert.deepEqual(calls,['first','latest'])
})
test('reveals keep the same history key, immediate ratings advance while save is pending',async()=>{
 let state=createInitialState('flashcard'),sent=0
 const hold=deferred(),queue=historySaveQueue(async()=>{sent++;await hold.promise},()=>{})
 const publish=()=>{if(state.attempts.length)queue.enqueue(String(state.attempts.length),state)}
 state=reduce(state,{type:'reveal'});publish();assert.equal(sent,0)
 state=reduce(state,{type:'rate',value:'not_yet',practicedAt:'2026-11-11T10:00:00Z'});publish();assert.equal(sent,1)
 state=reduce(state,{type:'reveal'});publish();assert.equal(state.phase,'revealed');assert.equal(sent,1)
 state=reduce(state,{type:'rate',value:'not_yet',practicedAt:'2026-11-11T10:00:01Z'});publish()
 assert.equal(state.attempts.length,2);assert.equal(sent,1)
 hold.resolve();await tick();assert.equal(sent,2)
})
for(const scheduled of [true,false])test(`retry is idempotent and preserves schedule=${scheduled}`,async()=>{
 const data=new Map(),storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
 const card=savePhrase(storage,{japanese:'行かなかった',english:'I did not go.',context:'',explanation:'',materials:null,source:'manual'})
 const initial=createInitialState('flashcard',card,scheduled)
 const rated=reduce(reduce(initial,{type:'reveal'}),{type:'rate',value:'recalled',practicedAt:'2026-11-11T10:00:00Z'})
 const sid='00000000-0000-4000-8000-000000000000',records=nativeAttemptRecords(rated,sid)
 let loseResponse=true
 const queue=historySaveQueue(async snapshot=>{saveLocalAttempts(storage,card.id,snapshot,true,scheduled);if(loseResponse){loseResponse=false;throw Error('Response lost')}},()=>{})
 queue.enqueue(sid,records);await tick();queue.retry();await tick()
 const saved=readPhrases(storage)[0]
 assert.equal(saved.attempts.length,1)
 assert.equal((saved.completedSessions??[]).length,scheduled?1:0)
 assert.deepEqual(saved.reviewSessions[sid],{scheduled,complete:true})
 if(!scheduled){assert.equal(saved.nextReviewAt,card.nextReviewAt);assert.equal(saved.mastery,card.mastery)}
 assert.equal(Boolean(saved.hasReviewed),scheduled)
})
