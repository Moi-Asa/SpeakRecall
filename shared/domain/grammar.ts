export const practiceMethods=['transformation','expansion','context'] as const
export type PracticeMethod=typeof practiceMethods[number]
export function validMethods(value:unknown):value is PracticeMethod[]{return Array.isArray(value)&&value.length<=3&&new Set(value).size===value.length&&value.every(item=>practiceMethods.includes(item))}
export const tenseTimes=['present','past','future_reference','not_applicable'] as const
export const aspects=['simple','perfect','progressive','perfect_progressive','not_applicable'] as const
export const structures=['passive','conditional','modal','infinitive','gerund','past_participle'] as const
export type GrammarLabel={tense_time:typeof tenseTimes[number];aspect:typeof aspects[number];polarity:'affirmative'|'negative';sentence_type:'statement'|'question'|'other';structures:(typeof structures[number])[];primary_skill:typeof tenseTimes[number]|typeof aspects[number]|typeof structures[number]|'affirmative'|'negative'|'statement'|'question'|'other'|null}
export type QuestionCategory='original'|'application'|'conversation'
export type QuestionMetadata={practiceMethods?:PracticeMethod[];recall_context?:'independent'|'after_reference'|null;question_id?:string|null;category?:QuestionCategory|null;grammar?:GrammarLabel|null}
export function validGrammar(value:unknown):value is GrammarLabel{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const g=value as Record<string,any>
 if(Object.keys(g).length!==6||!tenseTimes.includes(g.tense_time)||!aspects.includes(g.aspect)||!['affirmative','negative'].includes(g.polarity)||!['statement','question','other'].includes(g.sentence_type)||!Array.isArray(g.structures)||g.structures.length>6||g.structures.some((s:unknown)=>!structures.includes(s as typeof structures[number]))||new Set(g.structures).size!==g.structures.length)return false
 return g.primary_skill===null||g.primary_skill==='not_applicable'||[g.tense_time,g.aspect,g.polarity,g.sentence_type,...g.structures].includes(g.primary_skill)
}
export function validQuestionMetadata(value:QuestionMetadata,category:'application'|'conversation',flexible=false){
 if(value.practiceMethods!==undefined&&!validMethods(value.practiceMethods))return false
 if(value.question_id==null&&value.category==null&&value.grammar==null)return true
 return typeof value.question_id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value.question_id)&&value.category===category&&(value.grammar==null?flexible||category==='conversation':validGrammar(value.grammar))
}

export function questionMetadataKey(value:QuestionMetadata){const g=value.grammar;return JSON.stringify([value.practiceMethods??[],value.recall_context??null,value.question_id??null,value.category??null,g?[g.tense_time,g.aspect,g.polarity,g.sentence_type,g.structures,g.primary_skill]:null])}
