import type {PracticeState} from './practiceModel.ts'
import type {SavedAttempt} from './phraseStorage.ts'
import {attemptEventId} from './practiceSessionStorage.ts'
export function nativeAttemptRecords(state:PracticeState,sessionId:string):SavedAttempt[]{
 return state.attempts.map((attempt,index)=>({recall_context:attempt.recall_context,...(attempt.practiceMethods?.length?{practiceMethods:attempt.practiceMethods}:{}),...(attempt.question_id?{question_id:attempt.question_id,category:attempt.category,grammar:attempt.grammar??null}:{}),event_id:attemptEventId(sessionId,index),exercise_id:attempt.exerciseId,input_mode:'flashcard',answer:null,ai_result:null,self_rating:attempt.rating,is_recalled:attempt.rating==='recalled',session_id:sessionId,prompt:attempt.prompt??'',reference:attempt.reference??'',practiced_at:attempt.practicedAt!}))
}
