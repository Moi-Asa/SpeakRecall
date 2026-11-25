import test from 'node:test'
import assert from 'node:assert/strict'
import {appleLogin} from './authSession.ts'
import {appleLoginMessage,usesApple} from '../../shared/appleLogin.ts'
test('Apple web login keeps the current origin, asks only for email and hides provider details',async()=>{
 let input
 await appleLogin({signInWithOAuth:async value=>{input=value;return {error:null}}},'https://speakrecall.onrender.com')
 assert.deepEqual(input,{provider:'apple',options:{redirectTo:'https://speakrecall.onrender.com',scopes:'email'}})
 await assert.rejects(appleLogin({signInWithOAuth:async()=>({error:{message:'private-secret'}})},'http://127.0.0.1:5174'),error=>error.message.includes('Appleログイン')&&!error.message.includes('private-secret'))
})
test('Apple is asked again only for accounts that use it',()=>{
 for(const user of [{app_metadata:{provider:'apple'}},{app_metadata:{provider:'google',providers:['google','apple']}},{identities:[{provider:'apple'}]}])assert.equal(usesApple(user),true)
 for(const user of [null,undefined,{},{app_metadata:{providers:'apple'},identities:null},{app_metadata:{provider:'google',providers:['google']}}])assert.equal(usesApple(user),false)
})
test('a hidden or uninvited address is explained; other failures stay generic',()=>{
 for(const code of ['signup_disabled','user_not_found'])assert.match(appleLoginMessage(code),/メールを共有/)
 for(const code of [undefined,'bad_jwt'])assert.match(appleLoginMessage(code),/やり直して/)
})
