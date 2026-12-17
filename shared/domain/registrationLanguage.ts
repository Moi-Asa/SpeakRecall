export type InputLanguage='auto'|'ja'|'en'
const japanese=(s:string)=>/[\u3040-\u30ff\u3400-\u9fff]/u.test(s)
const latin=(s:string)=>/[A-Za-z]/.test(s)
export function detectLanguage(value:string):{language:'ja'|'en';ambiguous:boolean}{
 const jp=japanese(value),en=latin(value)
 return {language:jp?'ja':'en',ambiguous:(jp&&en)||(!jp&&!en)||value.trim().length<=6}
}
export type RegistrationPlan={operation:'suggest'|'reverse'|'confirm';japanese:string;english:string;fromEnglish:boolean}
/** ja: Japanese recall tasks (the default). en: English-to-English cards, whose task is written in English.
 * paraphrase: English cards whose tasks give another English sentence to say again with the phrase. */
export type PromptLanguage='ja'|'en'|'paraphrase'
/** CEFR level of paraphrase cards. B1 everyday, B2 about IELTS 6, C1 IELTS 7 or higher (academic). */
export type ParaphraseLevel='b1'|'b2'|'c1'
export const paraphraseLevels:{value:ParaphraseLevel;label:string}[]=[{value:'b1',label:'B1・日常'},{value:'b2',label:'B2・IELTS 6'},{value:'c1',label:'C1・IELTS 7+'}]
const reverseLabel=(prompt:PromptLanguage)=>prompt==='en'?'英語の設問を作る':prompt==='paraphrase'?'言い換えの問題を作る':'日本語の設問を作る'
export function registrationActionLabel(value:string,language:InputLanguage,other='',prompt:PromptLanguage='ja'){
 try{
  const plan=registrationPlan(value,language,other)
  return plan.operation==='confirm'?'日英の内容を確認':plan.operation==='reverse'?reverseLabel(prompt):'英訳する'
 }catch{
  return englishInput(value,language)?reverseLabel(prompt):'英訳する'
 }
}
/** A word or short phrase rather than a sentence: paraphrase mode then offers a set of upgrade words. */
export function wordInput(value:string,language:InputLanguage){
 const text=value.trim()
 return englishInput(text,language)&&!/[.!?]$/u.test(text)&&text.split(/\s+/u).length<=4
}
/** True when the typed phrase will be treated as English (an English-to-English card is then possible). */
export function englishInput(value:string,language:InputLanguage){
 return language==='en'||(language==='auto'&&!!value.trim()&&detectLanguage(value).language==='en')
}
/** Saved cards: the materials say so once ready; before that, a task without Japanese text is an English task. */
export function cardPromptLanguage(card:{japanese:string;materials?:{promptLanguage?:string}|null}):PromptLanguage{
 if(card.materials?.promptLanguage==='paraphrase'||(!card.materials?.promptLanguage&&/^Rephrase:/i.test(card.japanese.trim())))return 'paraphrase'
 return card.materials?.promptLanguage==='en'||(card.materials?.promptLanguage!=='ja'&&!!card.japanese.trim()&&!japanese(card.japanese))?'en':'ja'
}
export function registrationPlan(value:string,language:InputLanguage,other=''):RegistrationPlan{
 const input=value.trim(),paired=other.trim()
 if(!input)throw Error('日本語または英語のフレーズを入力してください。')
 if(!japanese(input)&&!latin(input))throw Error('日本語または英語のフレーズを入力してください。')
 // Clearly separated bilingual lines can be used together without an AI round trip.
 const lines=input.split(/\r?\n/).map(s=>s.replace(/^(?:Japanese|English|日本語|英語)\s*[:：]\s*/i,'').trim()).filter(Boolean)
 if(language==='auto'&&!paired&&lines.length===2){
  const jp=lines.find(s=>japanese(s)&&!latin(s)),en=lines.find(s=>latin(s)&&!japanese(s))
  if(jp&&en)return {operation:'confirm',japanese:jp,english:en,fromEnglish:true}
 }
 const current=language==='auto'?detectLanguage(input).language:language
 const english=current==='en'?input:paired,jp=current==='ja'?input:paired
 if(english&&jp){
  if(jp.length>1000||english.length>2000)throw Error('日本語は1000文字、英語は2000文字以内で入力してください。')
  return {operation:'confirm',japanese:jp,english,fromEnglish:true}
 }
 if(current==='en'){
  if(input.length>500||lines.length>3)throw Error('一度に1つの短いフレーズを入力してください。長文は分けて登録できます。')
  return {operation:'reverse',japanese:'',english:input,fromEnglish:true}
 }
 if(input.length>1000)throw Error('日本語は1000文字以内で入力してください。')
 return {operation:'suggest',japanese:input,english:'',fromEnglish:false}
}
export function duplicateAiCard<T extends {source?:string;japanese:string;english:string;context:string}>(cards:T[],input:{japanese:string;english:string;context:string}):T|undefined{
 return cards.find(c=>c.source==='ai'&&c.english===input.english&&c.japanese.trim()===input.japanese.trim()&&c.context.trim()===input.context.trim())
}
