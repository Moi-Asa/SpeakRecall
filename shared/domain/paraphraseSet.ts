/** A plain word (show) and the more precise words that can replace it (indicate, reveal, ...). */
export type ParaphraseSetOption={word:string;nuance:string;example:string;source:string}
export type ParaphraseSet={base:string;options:ParaphraseSetOption[]}
const japanese=/[぀-ヿ㐀-鿿]/u
/** Rejects anything the server would not have returned, so a broken response never becomes cards. */
export function parseParaphraseSet(data:unknown):ParaphraseSet{
 const value=data as ParaphraseSet
 const text=(item:unknown,max:number)=>typeof item==='string'&&!!item.trim()&&item.length<=max&&!japanese.test(item)
 if(!value||!text(value.base,40)||!Array.isArray(value.options)||value.options.length<3||value.options.length>5||!value.options.every(o=>text(o?.word,40)&&text(o?.nuance,100)&&text(o?.example,100)&&text(o?.source,86)))throw new Error('言い換えの候補を確認できませんでした。')
 return {base:value.base,options:value.options.map(o=>({word:o.word,nuance:o.nuance,example:o.example,source:o.source}))}
}
/** One chosen word becomes one card: the task says the plain sentence, the answer is the example with the word. */
export function setCardInput(set:ParaphraseSet,option:ParaphraseSetOption){
 return {japanese:`Rephrase: "${option.source}"`,english:option.example,paraphraseBase:set.base,paraphraseSiblings:set.options.map(o=>o.word).filter(word=>word!==option.word).slice(0,5)}
}
