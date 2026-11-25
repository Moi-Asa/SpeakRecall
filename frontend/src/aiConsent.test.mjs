import test from 'node:test'
import assert from 'node:assert/strict'
import {createAiConsent,aiConsentKey} from '../../shared/aiConsent.ts'
import {requireAiConsent,setAiConsentHost,withdrawAiConsent} from './aiConsent.ts'
import {saveQueuedCard,retryMaterials} from './cloudApi.ts'
import {suggestExpressions} from './api.ts'
import {createVoiceApi} from './voiceApi.ts'
const memory=()=>{const map=new Map();return {map,read:k=>map.get(k)??null,write:(k,v)=>{map.set(k,v)},remove:k=>{map.delete(k)}}}
test('consent is asked once per account, shared by simultaneous requests, and can be withdrawn',async()=>{
 const store=memory();let asked=0
 const consent=createAiConsent(store,async()=>{asked++;return true})
 await Promise.all([consent.require('a'),consent.require('a')]);await consent.require('a');assert.equal(asked,1)
 await consent.require('b');assert.equal(asked,2)
 await createAiConsent(store,async()=>{throw Error('already answered')}).require('a')
 await consent.withdraw('a');await consent.require('a');assert.equal(asked,3)
})
test('declining sends nothing, is not remembered, and unreadable storage asks again',async()=>{
 const store=memory();let asked=0
 const declined=createAiConsent(store,async()=>{asked++;return false})
 await assert.rejects(declined.require('a'),/同意/);await assert.rejects(declined.require('a'),/同意/)
 assert.equal(asked,2);assert.equal(store.map.size,0)
 const broken=createAiConsent({read(){throw Error()},write(){throw Error()},remove(){}},async()=>true)
 await broken.require('a')
})
test('every web request that reaches the AI waits for consent; nothing is fetched when it is declined',async t=>{
 const data=new Map();globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
 let fetched=0,agree=false;t.mock.method(globalThis,'fetch',async()=>{fetched++;return Response.json({},{status:500})})
 setAiConsentHost({owner:'a',ask:async()=>agree})
 const signal=new AbortController().signal,voice=createVoiceApi('a',async()=>({Authorization:'Bearer x'}),async()=>{fetched++;return Response.json({},{status:500})},'https://api.example')
 const calls=[()=>saveQueuedCard({japanese:'a',context:'',english:'b',generationId:'c'},'c','a'),()=>retryMaterials('c','a'),()=>suggestExpressions('a','',signal),()=>voice.transcribe('c','e','id',new ArrayBuffer(8),signal),()=>voice.evaluate('c','e','id','x',signal)]
 try{
  for(const call of calls)await assert.rejects(call(),/同意/)
  assert.equal(fetched,0)
  agree=true;for(const call of calls)await assert.rejects(call(),error=>!/同意/.test(error.message))
  assert.equal(fetched,calls.length);assert.equal(data.get(aiConsentKey('a')),'agreed')
  await withdrawAiConsent('a');assert.equal(data.size,0)
  setAiConsentHost({owner:'a',ask:async()=>{setAiConsentHost({owner:'b',ask:async()=>true});return true}})
  await assert.rejects(requireAiConsent(),/ログイン状態/)
 }finally{setAiConsentHost(null);delete globalThis.localStorage}
})
