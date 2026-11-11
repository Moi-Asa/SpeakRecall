import test from 'node:test'
import assert from 'node:assert/strict'
import {voiceFeedbackDetails,voiceNuance} from '../../shared/voice.ts'
const bad={meaning:'incorrect',grammar:'correct',target:'used',confidence:'high',label:'Bad',recommended_rating:'not_yet',feedback:'意味が異なります。',mistake:'肯定になっています。',improvement:'否定形に直しましょう。'}
test('Bad shows a separate concise issue and fix on both clients',()=>{
 assert.deepEqual(voiceFeedbackDetails(bad),{mistake:bad.mistake,improvement:bad.improvement})
})
test('legacy responses, partial details, Good and uncertain results use existing feedback',()=>{
 for(const value of [{...bad,mistake:undefined},{...bad,improvement:''},{...bad,label:'Good'},{...bad,label:'判断不能'}])assert.equal(voiceFeedbackDetails(value),null)
})
test('only Good displays the learners nuance, with legacy feedback as fallback',()=>{
 const result={...bad,label:'Good',nuance:'最終的な結果に焦点を当てた言い方です。'}
 assert.equal(voiceNuance(result),result.nuance)
 for(const label of ['Bad','Perfect','判断不能'])assert.equal(voiceNuance({...result,label}),null)
 assert.equal(voiceNuance({...result,nuance:undefined}),null)
 assert.equal(voiceNuance({...result,nuance:'  '}),null)
})
