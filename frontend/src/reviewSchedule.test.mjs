import {test} from 'node:test'
import assert from 'node:assert/strict'
import {nextReview} from './reviewSchedule.ts'
import {japanDay,dueCards} from './reviewQueue.ts'
import {savePhrase,recordLocalReview,readPhrases} from './phraseStorage.ts'
test('Good progresses 1,3,7 and remains at 7; Hard preserves stage; Again resets',()=>{
 const now=new Date('2026-11-03T10:00:00Z')
 let step=0
 for(const days of [1,3,7,7]){const result=nextReview(step,'good',now);assert.equal(Date.parse(result.nextReviewAt)-now.getTime(),days*86400000);step=result.reviewStep}
 assert.equal(nextReview(2,'hard',now).reviewStep,2)
 const reset=nextReview(2,'again',now)
 assert.equal(reset.reviewStep,0);assert.equal(Date.parse(reset.nextReviewAt)-now.getTime(),86400000)
 assert.equal(nextReview(reset.reviewStep,'good',now).reviewStep,1)
})
test('JST scheduling crosses month, year and leap day without browser timezone dependence',()=>{
 for(const [instant,expected] of [['2026-12-31T14:59:59Z','2027-01-01'],['2026-11-30T15:00:00Z','2026-12-02'],['2028-02-28T03:00:00Z','2028-02-29']]){
  const result=nextReview(0,'good',new Date(instant))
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
