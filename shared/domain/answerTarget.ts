import {matchesTarget,normalizeForm} from './targetMatching.ts'
export type AnswerPart={text:string;target:boolean}
export const targetGuide='今回の表現で自然に意味を伝えられたら「言えた」。模範と同じ文でなくてOK。'
export const answerGuide='自然に意味を伝えられたら「言えた」。模範と同じ文でなくてOK。'

// Highlight only bounded, word-aligned occurrences supported by the existing
// target matcher. Never invent a gloss or replace the saved question/answer.
export function answerTarget(reference:string,structure?:string,forms:string[]=[],flexible=false):{label:string|null;parts:AnswerPart[]} {
 const label=typeof structure==='string'&&structure.trim()?structure.trim():null
 const words=[...reference.matchAll(/[a-z0-9]+(?:['’][a-z]+)?/gi)]
 const anchors=[...(label?[label]:[]),...forms].filter(value=>typeof value==='string'&&value.trim()&&value.length<=500&&!/[+…<>\[\]]|\.\.\.|\b(?:clause|verb|noun|ing)\b/i.test(value)).slice(0,9).flatMap(form=>
  flexible&&normalizeForm(form)==='used to'&&/\bdid(?:\s+not|n['’]t)\s+use\s+to\b/i.test(reference)?[form,'use to']:[form])
 const spans:{start:number;end:number;anchor:string}[]=[]
 if(label&&words.length<=100)for(const form of anchors){
  const limit=Math.min(32,(form.match(/[a-z0-9]+(?:['’][a-z]+)?/gi)?.length??0)+4)
  for(let start=0;start<words.length;start++)for(let size=1;size<=limit&&start+size<=words.length;size++){
   const from=words[start].index!,last=words[start+size-1],to=last.index!+last[0].length
   if(matchesTarget(reference.slice(from,to),[form],flexible)){spans.push({start:from,end:to,anchor:form});break}
  }
 }
 // A minimal match found at a later word should not highlight preceding words.
 const minimal=spans.filter(span=>!spans.some(other=>other.anchor===span.anchor&&other.start>span.start&&other.end<=span.end))
 const merged:{start:number;end:number}[]=[]
 for(const span of minimal.sort((a,b)=>a.start-b.start||b.end-a.end)){
  const previous=merged.at(-1)
  if(previous&&span.start<previous.end)previous.end=Math.max(previous.end,span.end)
  else merged.push({...span})
 }
 const parts:AnswerPart[]=[];let cursor=0
 for(const span of merged){if(span.start>cursor)parts.push({text:reference.slice(cursor,span.start),target:false});parts.push({text:reference.slice(span.start,span.end),target:true});cursor=span.end}
 if(cursor<reference.length)parts.push({text:reference.slice(cursor),target:false})
 return {label,parts:parts.length?parts:[{text:reference,target:false}]}
}
