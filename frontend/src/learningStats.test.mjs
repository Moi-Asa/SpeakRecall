import test from 'node:test'
import assert from 'node:assert/strict'
import {masteryCounts,localLearningStats,dayBefore} from './learningStats.ts'
const now=new Date('2026-11-09T03:00:00Z')
const card=(extra={})=>({id:'one',japanese:'問題',english:'Answer',context:'',explanation:'',source:'manual',materials:null,createdAt:now.toISOString(),...extra})
let eventSequence=0
const attempt=(sid,stamp)=>({event_id:String(++eventSequence),session_id:sid,practiced_at:stamp})
test('four mastery categories partition cards without treating every default as learning',()=>{
 const counts=masteryCounts([card({hasReviewed:false}),card({hasReviewed:true}),card({attempts:[attempt('partial',now.toISOString())]}),card({hasReviewed:false,mastery:{level:'practicing',successDays:0,failureSessions:0,lastSuccessDay:null}}),card({mastery:{level:'mastering',successDays:2,failureSessions:0,lastSuccessDay:'2026-11-09'}})])
 assert.deepEqual(counts,{new:1,learning:2,review:1,mastered:1})
})
test('unfinished attempts never light the fire',()=>{
 const stats=localLearningStats([card({attempts:[attempt('a',now.toISOString())],reviewSessions:{a:{complete:false,scheduled:true}}})],now)
 assert.equal(stats.today_completed,false);assert.equal(stats.current_streak,0)
})
test('misses and individual sessions count after completion, once per session',()=>{
 const stats=localLearningStats([card({attempts:[attempt('a',now.toISOString()),attempt('a',now.toISOString())],reviewSessions:{a:{complete:true,scheduled:false}}})],now)
 assert.equal(stats.total_sessions,1);assert.equal(stats.today_completed,true);assert.equal(stats.active_days,1)
})
test('JST midnight, current streak grace, and longest streak across gaps',()=>{
 const reviews=['2026-11-05T15:00:00Z','2026-11-06T15:00:00Z','2026-11-07T15:00:00Z'].map((practicedAt,i)=>({eventId:String(i),practicedAt}))
 const stats=localLearningStats([card({reviews})],now)
 assert.equal(stats.current_streak,3);assert.equal(stats.today_completed,false);assert.equal(stats.longest_streak,3)
 const broken=localLearningStats([card({reviews})],new Date('2026-11-10T00:00:00Z'))
 assert.equal(broken.current_streak,0);assert.equal(broken.longest_streak,3)
})
test('future and malformed dates are ignored and leap-day navigation is stable',()=>{
 const stats=localLearningStats([card({reviews:[{eventId:'future',practicedAt:'2026-12-01T00:00:00Z'},{eventId:'bad',practicedAt:'bad'}]})],now)
 assert.equal(stats.total_sessions,0);assert.equal(dayBefore('2024-03-01'),'2024-02-29')
})
