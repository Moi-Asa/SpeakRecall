import {test} from 'node:test'
import assert from 'node:assert/strict'
import {savePhrase,readPhrases} from './phraseStorage.ts'
import {createCard} from './cloudApi.ts'
const draft={japanese:'結局行かなかった',english:'I ended up not going.',context:'',explanation:'',source:'manual',materials:null}
test('a lost save response can be retried with the same identity without adding a second card',()=>{
 const data=new Map(),storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
 const id='f0a7db1e-4baf-4c86-9f8e-50931472da59'
 const first=savePhrase(storage,draft,id)
 const retry=savePhrase(storage,draft,id)
 assert.equal(retry.id,first.id);assert.equal(readPhrases(storage).length,1)
 savePhrase(storage,draft,'f0a7db1e-4baf-4c86-9f8e-50931472da60')
 assert.equal(readPhrases(storage).length,2)
})
test('cloud save identity uses the existing owner scoped idempotent card endpoint',async t=>{
 const identities=[]
 t.mock.method(globalThis,'fetch',async(_,init)=>{const body=JSON.parse(init.body);identities.push(body.legacy_id);assert.equal(body.user_id,undefined);return Response.json({...body,id:'saved-card',created_at:'2026-11-05T00:00:00Z'})})
 await createCard(draft,'stable-save-id');await createCard(draft,'stable-save-id')
 assert.deepEqual(identities,['stable-save-id','stable-save-id'])
})
