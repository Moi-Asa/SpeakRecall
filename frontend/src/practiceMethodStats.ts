import type {SavedAttempt} from './phraseStorage'
import {validMethods} from './grammar.ts'
// Self-assessment counts only. Recall conditions remain separate; no ability diagnosis or weighting.
export function practiceMethodCounts(attempts:SavedAttempt[]){
 const groups=new Map<string,{method:string;recallContext:string;again:number;hard:number;good:number;recalled:number;not_yet:number;questions:Set<string>}>(),seen=new Set<string>()
 for(const item of attempts){
  if(!item||seen.has(item.event_id)||!item.question_id||!['application','conversation'].includes(item.category??'')||!['again','hard','good','recalled','not_yet'].includes(item.self_rating)||!validMethods(item.practiceMethods))continue
  seen.add(item.event_id)
  const recallContext=item.recall_context??'unknown'
  for(const method of item.practiceMethods){
   const key=`${method}:${recallContext}`,group=groups.get(key)??{method,recallContext,again:0,hard:0,good:0,recalled:0,not_yet:0,questions:new Set<string>()}
   group[item.self_rating]++;group.questions.add(item.question_id);groups.set(key,group)
  }
 }
 return [...groups.values()].map(({questions,...group})=>({...group,total:group.again+group.hard+group.good+group.recalled+group.not_yet,questionCount:questions.size,hasMinimumSample:group.again+group.hard+group.good+group.recalled+group.not_yet>=5&&questions.size>=3,referenceOnly:true as const}))
}
