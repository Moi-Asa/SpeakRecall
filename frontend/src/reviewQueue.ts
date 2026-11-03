import type {StoredPhrase} from './phraseStorage'

export function japanDay(value:Date|string|number):string|null {
 const timestamp=new Date(value).getTime()
 if(!Number.isFinite(timestamp))return null
 return new Date(timestamp+9*3600000).toISOString().slice(0,10)
}

export function dueCards(cards:StoredPhrase[],now:Date=new Date()):StoredPhrase[]{
 const today=japanDay(now)!
 const seen=new Set<string>()
 return cards.filter(card=>{
  if(seen.has(card.id))return false
  seen.add(card.id)
  const day=card.nextReviewAt?japanDay(card.nextReviewAt):null
  return card.hasReviewed===false||!day||day<=today
 }).sort((a,b)=>(a.nextReviewAt??a.createdAt).localeCompare(b.nextReviewAt??b.createdAt)||a.id.localeCompare(b.id))
}
