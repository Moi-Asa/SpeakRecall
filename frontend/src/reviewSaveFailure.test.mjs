import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewSaveFailure} from './reviewSaveFailure.ts'
import {saveAttempts} from './cloudApi.ts'

test('save failures distinguish network, login, SQL, and conflicting history',()=>{
 assert.match(reviewSaveFailure(new TypeError('private text')).message,/通信/)
 assert.match(reviewSaveFailure({status:401}).message,/ログイン/)
 assert.match(reviewSaveFailure({status:503,code:'practice_update_required'}).message,/SQL/)
 assert.deepEqual(reviewSaveFailure({status:409,code:'event_conflict'}).detail,'HTTP 409 / event_conflict')
 assert.match(reviewSaveFailure({status:422,code:'invalid_question'}).message,/設問/)
})
test('unknown errors do not disclose raw server bodies or private strings',()=>{
 const result=reviewSaveFailure({status:503,code:'secret-account-value',message:'private input'})
 assert.equal(result.detail,'HTTP 503')
 assert.doesNotMatch(JSON.stringify(result),/secret-account|private input/)
})
test('attempt save preserves HTTP status and backend code without exposing backend message',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({detail:{code:'event_conflict',message:'private input'}},{status:409}))
 await assert.rejects(saveAttempts('card',[],true,true),error=>{
  assert.equal(error.status,409);assert.equal(error.code,'event_conflict')
  assert.doesNotMatch(error.message,/private input/)
  return true
 })
})
test('a refusal that can never pass offers a way on; a temporary failure offers a retry',()=>{
 for(const cause of [{status:422},{status:422,code:'invalid_question'},{status:422,code:'invalid_grammar'},{status:409,code:'event_conflict'},Error('Conflicting attempt'),Error('Completed session')])assert.equal(reviewSaveFailure(cause).action,'restart')
 assert.equal(reviewSaveFailure({status:404,code:'card_not_found'}).action,'skip')
 for(const cause of [new TypeError('x'),{status:401},{status:403},{status:503,code:'database_error'},Error('x'),null])assert.equal(reviewSaveFailure(cause).action,'retry')
})
