import type {StoredPhrase} from './phraseStorage'
export type RatingObservation={eventId:string;rating:'again'|'hard'|'good'|'recalled'|'not_yet';practicedAt:string}
export type LearningHistory={attemptCount:number;recent:RatingObservation[];fallbackReviews?:RatingObservation[]}
export const PRIORITY_HISTORY_LIMIT=20
const RECENCY_HALF_LIFE_DAYS=14,SMALL_SAMPLE_OFFSET=3,LATEST_WEIGHT=2
export function phrasePriority(card:StoredPhrase,now=new Date()){
 const toAttempt=(value:Record<string,unknown>)=>({eventId:value.event_id,rating:value.self_rating,practicedAt:value.practiced_at})
 const local=Array.isArray(card.attempts)?card.attempts.filter(item=>item&&typeof item==='object').map(item=>toAttempt(item)):[]
 const candidates=[...(Array.isArray(card.learningHistory?.recent)?card.learningHistory.recent:[]),...local]
 function observations(items:unknown):RatingObservation[]{
  if(!Array.isArray(items))return []
  const seen=new Set<string>()
  return items.filter((item):item is RatingObservation=>!!item&&typeof item==='object'&&typeof item.eventId==='string'&&item.eventId.length>0&&['again','hard','good','recalled','not_yet'].includes(item.rating)&&typeof item.practicedAt==='string'&&Number.isFinite(Date.parse(item.practicedAt))&&Date.parse(item.practicedAt)<=now.getTime())
   .sort((a,b)=>Date.parse(b.practicedAt)-Date.parse(a.practicedAt)||a.eventId.localeCompare(b.eventId))
   .filter(item=>{if(seen.has(item.eventId))return false;seen.add(item.eventId);return true}).slice(0,PRIORITY_HISTORY_LIMIT)
 }
 let recent=observations(candidates)
 if(!recent.length)recent=observations(card.learningHistory?.fallbackReviews??(Array.isArray(card.reviews)?card.reviews:[]))
 let weightedDifficulty=0,weightTotal=0
 for(const [index,item] of recent.entries()){
  const days=(now.getTime()-Date.parse(item.practicedAt))/86400000
  const weight=Math.pow(0.5,days/RECENCY_HALF_LIFE_DAYS)*(index===0?LATEST_WEIGHT:1)
  weightTotal+=weight;weightedDifficulty+=weight*((item.rating==='again'||item.rating==='not_yet')?1:item.rating==='hard'?0.5:0)
 }
 // A fixed denominator offset shrinks small samples; this is self-assessment, not ability.
 const score=weightedDifficulty/(SMALL_SAMPLE_OFFSET+weightTotal)
 return {score,recentCount:recent.length,totalAttempts:Math.max(Number.isSafeInteger(card.learningHistory?.attemptCount)&&card.learningHistory!.attemptCount>=0?card.learningHistory!.attemptCount:0,local.length,recent.length),lastRating:recent[0]?.rating??null,lastAt:recent[0]?.practicedAt??null}
}
