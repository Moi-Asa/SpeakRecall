import {PHRASE_STORAGE_KEY,readPhrases,saveLocalAttempts} from './phraseStorage.ts'
import type {StoredPhrase,SavedAttempt} from './phraseStorage'
// Update the visible snapshot only after the server has accepted these attempts.
export function rememberAttempts(card:StoredPhrase,attempts:SavedAttempt[],complete:boolean,schedule:boolean):StoredPhrase{
 let raw=JSON.stringify({version:1,phrases:[card]})
 const storage={getItem:(key:string)=>key===PHRASE_STORAGE_KEY?raw:null,setItem:(_key:string,value:string)=>{raw=value}}
 saveLocalAttempts(storage,card.id,attempts,complete,schedule)
 const updated=readPhrases(storage)[0],history=card.learningHistory
 if(!history)return updated
 const seen=new Set(history.recent.map(item=>item.eventId))
 const added=attempts.filter(item=>!seen.has(item.event_id))
 return {...updated,learningHistory:{...history,attemptCount:history.attemptCount+added.length,recent:[...added.map(item=>({eventId:item.event_id,rating:item.self_rating,practicedAt:item.practiced_at})),...history.recent].sort((a,b)=>b.practicedAt.localeCompare(a.practicedAt)).slice(0,20)}}
}
