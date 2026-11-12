import type {Exercise,ExerciseKind} from './practiceModel'
const generalInstructions=new Set([
 '登録した英文を声に出しましょう。',
 '登録したフレーズを声に出しましょう。',
 '場面に合う表現を声に出しましょう。',
 '伝えたい内容とお願いの形を、もう一度確認しましょう。',
])
export function practicePresentation(kind:ExerciseKind,exercise:Pick<Exercise,'context'>,originalContext?:string){
 const instruction=kind==='variation'?'覚えた表現を別の場面で使ってみましょう。':kind==='conversation'?'相手の言葉に、覚えた表現で返答しましょう。':'日本語を見て英語で言ってみましょう。'
 // Variations currently inherit the original card's context. Do not describe
 // that inherited text as the setting of a different application question.
 let context=(kind==='original'&&originalContext!==undefined?originalContext:exercise.context??'').trim()
 if(generalInstructions.has(context)||(kind==='variation'&&originalContext!==undefined&&context===originalContext.trim()))context=''
 return {instruction,context}
}
