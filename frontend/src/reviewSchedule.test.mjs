import {test} from 'node:test'
import assert from 'node:assert/strict'
import {nextReview,reviewResult,REVIEW_DAYS} from './reviewSchedule.ts'
import {japanDay,dueCards} from './reviewQueue.ts'
import {savePhrase,recordLocalReview,readPhrases} from './phraseStorage.ts'
const day=86400000,now=new Date('2026-11-03T10:00:00Z')
const of=text=>reviewResult([...text].map(c=>c==='o'))
const after=(step,text)=>{const r=nextReview(step,of(text),now);return [(Date.parse(r.nextReviewAt)-now.getTime())/day,r.reviewStep]}
test('a clean review lengthens the interval up to 120 days',()=>{
 let step=0;const days=[]
 for(let i=0;i<8;i++){const [d,next]=after(step,'oo');days.push(d);step=next}
 assert.deepEqual(days,[1,3,7,14,30,60,120,120])
})
test('one miss goes back one step, two in a row two, three in a row start over',()=>{
 const steps=[0,1,2,3,4,5,6]
 assert.deepEqual(steps.map(s=>after(s,'xoo')),[[1,0],[1,0],[3,1],[7,2],[14,3],[30,4],[60,5]])
 assert.deepEqual(steps.map(s=>after(s,'xxoo')),[[1,0],[1,0],[1,0],[3,1],[7,2],[14,3],[30,4]])
 // Not recovered: the same step back, but tomorrow.
 assert.deepEqual(steps.map(s=>after(s,'xoxo')),[[1,0],[1,0],[1,1],[1,2],[1,3],[1,4],[1,5]])
 assert.deepEqual(steps.map(s=>after(s,'oxxo')),[[1,0],[1,0],[1,0],[1,1],[1,2],[1,3],[1,4]])
 for(const text of ['xxxo','oxxx','xxxx'])assert.deepEqual(steps.map(s=>after(s,text)),steps.map(()=>[1,0]))
 assert.deepEqual([after(-4,'o'),after(99,'o'),after(NaN,'o')],[[1,1],[120,6],[1,1]])
 assert.throws(()=>nextReview(0,{misses:NaN,recovered:false},now));assert.throws(()=>nextReview(0,of('o'),new Date(NaN)))
})
test('misses are counted in a row and recovery needs two recalled at the end',()=>{
 for(const [text,misses,recovered] of [['o',0,false],['oo',0,false],['x',1,false],['xo',1,false],['xoo',1,true],['oxoo',1,true],['xoxo',1,false],['oxox',1,false],['xxoo',2,true],['xxox',2,false],['oxxo',2,false],['xoxx',2,false],['xxxo',3,false],['xxxx',4,false]])assert.deepEqual(of(text),{misses,recovered},text)
 assert.throws(()=>reviewResult([]));assert.equal(REVIEW_DAYS.length,7)
})
test('JST scheduling crosses month, year and leap day without browser timezone dependence',()=>{
 for(const [instant,expected] of [['2026-12-31T14:59:59Z','2027-01-01'],['2026-11-30T15:00:00Z','2026-12-02'],['2028-02-28T03:00:00Z','2028-02-29']]){
  const result=nextReview(0,{misses:0,recovered:false},new Date(instant))
  assert.equal(japanDay(result.nextReviewAt),expected)
  const card={id:'test',createdAt:instant,nextReviewAt:result.nextReviewAt,hasReviewed:true}
  assert.equal(dueCards([card],new Date(instant)).length,0)
  assert.equal(dueCards([card],new Date(result.nextReviewAt)).length,1)
 }
})
test('retry preserves due date; conflicting retry is rejected without overwriting history',()=>{
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}
 const card=savePhrase(storage,{japanese:'はい',english:'Yes.',context:'',materials:null,source:'manual',explanation:''})
 const first=recordLocalReview(storage,card.id,'good','same','original',new Date('2026-11-03T01:00:00Z'))
 const repeat=recordLocalReview(storage,card.id,'good','same','original',new Date('2026-11-04T01:00:00Z'))
 assert.equal(repeat.nextReviewAt,first.nextReviewAt)
 assert.throws(()=>recordLocalReview(storage,card.id,'again','same','original'))
 assert.equal(readPhrases(storage)[0].reviews.length,1)
})
