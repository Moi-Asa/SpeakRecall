import test from 'node:test'
import assert from 'node:assert/strict'
import {capturePreference,readCapturePreference,writeCapturePreference} from './capturePreferences.ts'
import {setTokenProvider} from './session.ts'

test('unknown preference never becomes ON and literal OFF remains OFF',()=>{
 assert.equal(capturePreference({enabled:false,mode:'conversation_end',max_phrases:3}),false)
 assert.equal(capturePreference({enabled:true,mode:'conversation_end',max_phrases:3}),true)
 for(const data of [null,{}, {enabled:'true',mode:'conversation_end',max_phrases:3},
 {enabled:true,mode:'always',max_phrases:3},{enabled:true,mode:'conversation_end',max_phrases:30}])assert.throws(()=>capturePreference(data))
})
test('settings use the authenticated account and send only the explicit boolean',async()=>{
 const original=globalThis.fetch,calls=[]
 try{
  setTokenProvider(async owner=>{assert.equal(owner,'owner-a');return 'first-party-session'})
  globalThis.fetch=async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify({enabled:options.method==='PUT',mode:'conversation_end',max_phrases:3}))}
  assert.equal(await readCapturePreference('owner-a'),false)
  assert.equal(await writeCapturePreference('owner-a',true),true)
  assert.equal(calls[0].options.headers.Authorization,'Bearer first-party-session')
  assert.deepEqual(JSON.parse(calls[1].options.body),{enabled:true})
  assert.equal(calls[1].options.method,'PUT')
  assert.equal(calls[0].options.cache,'no-store')
  globalThis.fetch=async()=>new Response('{}',{status:503})
  await assert.rejects(writeCapturePreference('owner-a',false))
 }finally{globalThis.fetch=original;setTokenProvider(async()=>null)}
})
