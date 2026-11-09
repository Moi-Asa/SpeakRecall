import {masteryOf} from './mastery.ts'
import {japanDay} from './reviewQueue.ts'
import type {StoredPhrase} from './phraseStorage'
export type LearningStats={today:string;today_completed:boolean;current_streak:number;longest_streak:number;active_days:number;total_sessions:number;days:{day:string;sessions:number}[]}
export type MasteryCounts={new:number;learning:number;review:number;mastered:number}
export function masteryCounts(cards:StoredPhrase[]):MasteryCounts{
 const counts:MasteryCounts={new:0,learning:0,review:0,mastered:0}
 for(const card of cards){
  const level=masteryOf(card).level
  if(level==='mastering')counts.mastered++
  else if(level==='practicing')counts.review++
  else if(card.hasReviewed===true||(card.attempts?.length??0)>0||(card.learningHistory?.attemptCount??0)>0||(card.reviews?.length??0)>0)counts.learning++
  else counts.new++
 }
 return counts
}
export function dayBefore(day:string,amount=1){return new Date(Date.parse(day+'T00:00:00Z')-amount*86400000).toISOString().slice(0,10)}
export function localLearningStats(cards:StoredPhrase[],now=new Date()):LearningStats{
 const today=japanDay(now)!,events=new Map<string,string>()
 for(const card of cards){
  for(const event of card.reviews??[]){const day=japanDay(event.practicedAt);if(day&&day<=today)events.set(event.eventId,day)}
  for(const attempt of card.attempts??[]){
   const sid=attempt.session_id
   if(!sid||!(card.reviewSessions?.[sid]?.complete||card.completedSessions?.includes(sid)))continue
   const day=japanDay(attempt.practiced_at)
   if(day&&day<=today&&(!events.has(sid)||(events.get(sid)??'')<day))events.set(sid,day)
  }
 }
 const daily=new Map<string,number>();for(const day of events.values())daily.set(day,(daily.get(day)??0)+1)
 let longest=0,run=0,previous=''
 for(const day of [...daily.keys()].sort()){run=previous===dayBefore(day)?run+1:1;longest=Math.max(longest,run);previous=day}
 let cursor=daily.has(today)?today:dayBefore(today),current=0
 while(daily.has(cursor)){current++;cursor=dayBefore(cursor)}
 return {today,today_completed:daily.has(today),current_streak:current,longest_streak:longest,active_days:daily.size,total_sessions:events.size,days:[...daily.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([day,sessions])=>({day,sessions}))}
}
