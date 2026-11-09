import {validGrammar} from './grammar.ts'
import type {SavedAttempt} from './phraseStorage'
// Reference counts only. This function does not diagnose ability or change selection odds.
export function grammarCounts(attempts:SavedAttempt[]){
 const seen=new Set<string>(),groups=new Map<string,{again:number;hard:number;good:number;recalled:number;not_yet:number;questions:Set<string>;recallConditions:{independent:number;after_reference:number;unknown:number}}>()
 for(const item of attempts){
  if(!item||!['application','conversation'].includes(item.category??'')||!item.question_id||!validGrammar(item.grammar)||!['again','hard','good','recalled','not_yet'].includes(item.self_rating)||seen.has(item.event_id))continue
  seen.add(item.event_id)
  const g=item.grammar
  if(g.tense_time==='not_applicable'&&g.aspect==='not_applicable'&&(g.primary_skill===null||g.primary_skill==='not_applicable'))continue
  const labels=[`tense_time:${g.tense_time}`,`aspect:${g.aspect}`,`polarity:${g.polarity}`,`sentence_type:${g.sentence_type}`,...g.structures.map(value=>`structure:${value}`),...(g.primary_skill?[`primary_skill:${g.primary_skill}`]:[])]
  for(const label of new Set(labels.filter(value=>!value.endsWith(':not_applicable')))){
   const group=groups.get(label)??{again:0,hard:0,good:0,recalled:0,not_yet:0,questions:new Set<string>(),recallConditions:{independent:0,after_reference:0,unknown:0}}
   group[item.self_rating]++;group.recallConditions[item.recall_context??'unknown']++;group.questions.add(item.question_id);groups.set(label,group)
  }
 }
 return [...groups.entries()].map(([label,g])=>({label,recallConditions:g.recallConditions,again:g.again,hard:g.hard,good:g.good,recalled:g.recalled,not_yet:g.not_yet,total:g.again+g.hard+g.good+g.recalled+g.not_yet,questionCount:g.questions.size,hasMinimumSample:g.again+g.hard+g.good+g.recalled+g.not_yet>=5&&g.questions.size>=3,referenceOnly:true as const}))
}
