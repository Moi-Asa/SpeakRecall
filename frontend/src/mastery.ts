import type {StoredPhrase} from './phraseStorage'
import {japanDay} from './reviewQueue.ts'
export type Mastery='learning'|'practicing'|'mastering'
export type MasteryProgress={level:Mastery;successDays:number;failureSessions:number;lastSuccessDay:string|null}
export const MASTERY_SUCCESS_DAYS=2
export const MASTERY_FAILURE_SESSIONS=2
export function masteryOf(card?:StoredPhrase):MasteryProgress{
 const value=card?.mastery
 return value&&['learning','practicing','mastering'].includes(value.level)&&Number.isInteger(value.successDays)&&value.successDays>=0&&Number.isInteger(value.failureSessions)&&value.failureSessions>=0?value:{level:'learning',successDays:0,failureSessions:0,lastSuccessDay:null}
}
export function advanceMastery(progress:MasteryProgress,success:boolean,now:Date):MasteryProgress{
 const day=japanDay(now)!
 if(progress.level==='learning')return {...progress,level:'practicing',successDays:0,failureSessions:0,lastSuccessDay:null}
 if(progress.level==='practicing'){
  const successDays=success&&progress.lastSuccessDay!==day?progress.successDays+1:success?progress.successDays:0
  return {level:successDays>=MASTERY_SUCCESS_DAYS?'mastering':'practicing',successDays,failureSessions:0,lastSuccessDay:success?day:null}
 }
 const failures=success?0:progress.failureSessions+1
 return failures>=MASTERY_FAILURE_SESSIONS?{level:'practicing',successDays:0,failureSessions:0,lastSuccessDay:null}:{...progress,failureSessions:failures}
}
