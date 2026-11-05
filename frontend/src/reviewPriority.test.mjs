import {test} from 'node:test'
import assert from 'node:assert/strict'
import {phrasePriority,PRIORITY_HISTORY_LIMIT} from './reviewPriority.ts'
import {dueCards} from './reviewQueue.ts'
import {listCards} from './cloudApi.ts'
import {resumableCard,saveSession} from './practiceSessionStorage.ts'
import {createInitialState} from './practiceModel.ts'
const now=new Date('2026-11-05T06:00:00Z')
const observation=(rating,index=0,age=0)=>({eventId:`event-${index}`,rating,practicedAt:new Date(now.getTime()-age*86400000-index*1000).toISOString()})
const card=(id,ratings=[],age=0)=>({id,japanese:id,english:id,context:'',source:'manual',explanation:'',materials:null,createdAt:'2026-11-01T00:00:00Z',nextReviewAt:'2026-11-05T00:00:00Z',hasReviewed:true,learningHistory:{attemptCount:ratings.length,recent:ratings.map((rating,index)=>observation(rating,index,age))}})
test('only due cards are reordered by recent self-ratings; schedules and inputs are untouched',()=>{
 const good=card('good',['good','good']),hard=card('hard',['hard','hard']),again=card('again',['again','again'])
 const future={...card('future',Array(20).fill('again')),nextReviewAt:'2099-01-01T00:00:00Z'}
 const cards=[good,hard,again,future],before=structuredClone(cards)
 assert.deepEqual(dueCards(cards,now).map(item=>item.id),['again','hard','good'])
 assert.deepEqual(cards,before)
})
test('missing history preserves existing due date/id order, including manual and legacy cards',()=>{
 const cards=[{...card('b'),learningHistory:undefined},{...card('a'),learningHistory:undefined},{...card('old'),learningHistory:undefined,nextReviewAt:'2026-11-01T00:00:00Z'}]
 assert.deepEqual(dueCards(cards,now).map(item=>item.id),['old','a','b'])
 assert.equal(phrasePriority(cards[0],now).score,0)
})
test('large, small, improving and old samples are bounded and explainable',()=>{
 const persistent=phrasePriority(card('persistent',Array(1000).fill('again')),now)
 const single=phrasePriority(card('single',['again']),now)
 const improving=phrasePriority(card('improving',Array(20).fill('good')),now)
 assert.equal(persistent.recentCount,PRIORITY_HISTORY_LIMIT);assert.equal(persistent.totalAttempts,1000)
 assert.ok(persistent.score>single.score);assert.ok(single.score>improving.score)
 assert.ok(persistent.score<1);assert.equal(single.lastRating,'again')
 assert.ok(phrasePriority(card('old',['again'],90),now).score<single.score)
 assert.ok(phrasePriority(card('improved',['good','hard']),now).score<phrasePriority(card('worse',['hard','good']),now).score)
})
test('event replays, invalid values and future-dated observations cannot inflate priority',()=>{
 const base=card('base',['again'])
 const duplicate={...base,learningHistory:{attemptCount:100,recent:[...base.learningHistory.recent,...base.learningHistory.recent,{...observation('again',2),practicedAt:'invalid'},{...observation('again',3),practicedAt:'2099-01-01T00:00:00Z'},observation('unknown',4)]}}
 assert.equal(phrasePriority(duplicate,now).score,phrasePriority(base,now).score)
 assert.equal(phrasePriority(duplicate,now).recentCount,1)
})
test('local attempts and legacy final reviews work without double-counting both streams',()=>{
 const local={...card('local'),learningHistory:undefined,attempts:[{event_id:'local',self_rating:'hard',practiced_at:now.toISOString()}],reviews:[observation('again',8)]}
 assert.equal(phrasePriority(local,now).lastRating,'hard')
 assert.equal(phrasePriority(local,now).recentCount,1)
 assert.equal(phrasePriority({...local,attempts:[]},now).lastRating,'again')
})
test('cloud list loads bounded rating metadata in its existing request and excludes other payload fields',async t=>{
 let calls=0
 t.mock.method(globalThis,'fetch',async(url)=>{calls++;assert.ok(url.endsWith('/cards?offset=0'));return Response.json([{id:'cloud',japanese:'日本語',english:'English.',context:'',source:'manual',materials:null,created_at:'2026-11-01T00:00:00Z',next_review_at:'2026-11-05T00:00:00Z',review_history:[{count:2}],attempt_totals:[{count:32}],recent_attempts:[{event_id:'mine',self_rating:'again',practiced_at:now.toISOString(),prompt:'not required'}],recent_reviews:[]}])})
 const [loaded]=await listCards()
 assert.equal(calls,1);assert.equal(loaded.learningHistory.attemptCount,32)
 assert.deepEqual(Object.keys(loaded.learningHistory.recent[0]).sort(),['eventId','practicedAt','rating'])
 assert.equal(phrasePriority(loaded,now).lastRating,'again')
})
test('interrupted card can stay first without losing weakness order for the remaining due set',()=>{
 const map=new Map(),storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)}
 const weak=card('weak',['again']),interrupted=card('interrupted',['good']),other=card('other',['hard'])
 saveSession(storage,'owner','review',interrupted,true,'37ee0c77-8d31-4f03-9a4b-75e8520a2d48',createInitialState('flashcard',interrupted),now)
 const due=dueCards([interrupted,other,weak],now),resume=resumableCard(storage,'owner','review',due,true,now)
 assert.deepEqual([resume,...due.filter(item=>item.id!==resume.id)].map(item=>item.id),['interrupted','weak','other'])
})
