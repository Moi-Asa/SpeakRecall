import {savePhrase,readPhrases,PHRASE_STORAGE_KEY} from '../../../shared/domain/phraseStorage.ts'
import type {StoredPhrase,StorageAccess} from '../../../shared/domain/phraseStorage.ts'
import type {ExpressionSuggestions,PhraseSuggestion} from '../../../shared/domain/apiTypes.ts'
export function memoryCards(cards:StoredPhrase[]=[]):StorageAccess{
 const values=new Map<string,string>([[PHRASE_STORAGE_KEY,JSON.stringify({version:1,phrases:cards})]])
 return {getItem:key=>values.get(key)??null,setItem:(key,value)=>{values.set(key,value)}}
}
/** A fixed sample so the AI flow can be tried without a network or AI request. */
export const demoSuggestion:{japanese:string}&ExpressionSuggestions={
 japanese:'思ったより簡単だった。',
 main:{english:'It was easier than I expected.',explanation:'予想と実際を比べる、自然な言い方です。',insight:{keyExpression:'than I expected',coreImage:'予想していた程度と、実際の程度を比べる。',usageNote:'easier や better など、比べる言葉と一緒に使います。',example:null}},
 alternatives:[{english:'It turned out to be easier than I thought.',explanation:'やってみて分かった、という結果が伝わります。',insight:null}],
}
export function demoCards(){
 const storage=memoryCards(),structure='Could you …, please?'
 const conversations=[{context:'駅で電車の案内を聞き逃しました。',partner:'The train leaves at six fifteen.',prompt:'出発時刻をもう一度教えてもらってください。',reference:'Could you repeat the departure time, please?'},{context:'ホテルで朝食会場の説明を聞き逃しました。',partner:'Breakfast is on the second floor.',prompt:'朝食会場の場所をもう一度聞いてください。',reference:'Could you repeat where breakfast is, please?'}]
 const material:PhraseSuggestion={english:'Could you say that again, please?',explanation:'Could you …, please? で丁寧にお願いできます。',target_structure:structure,practice_type:'pattern',target_forms:['could you'],sentence_practice:{prompt:'もう一度言ってもらえますか？',reference:'Could you say that again, please?'},variations:[['もう少しゆっくり話してもらえますか？','Could you speak a little more slowly, please?'],['名前を書いてもらえますか？','Could you write down your name, please?'],['この単語を説明してもらえますか？','Could you explain this word, please?'],['窓を閉めてもらえますか？','Could you close the window, please?'],['写真を撮ってもらえますか？','Could you take a photo, please?']].map(([prompt,reference])=>({prompt,reference,structure})),conversation_practice:conversations[0],conversations}
 savePhrase(storage,{japanese:'もう一度言ってもらえますか？',english:material.english,context:'友達の言葉を聞き返す場面',source:'ai',materials:material,explanation:material.explanation},'ed180d28-a061-4fb2-8608-69121979e401')
 savePhrase(storage,{japanese:'結局行かなかった',english:"I ended up not going.",context:'予定が変わったことを話す',source:'manual',materials:null,explanation:''},'ed180d28-a061-4fb2-8608-69121979e402')
 return readPhrases(storage).reverse()
}
