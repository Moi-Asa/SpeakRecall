import {test} from 'node:test'
import assert from 'node:assert/strict'
import {saveQueuedCard,retryMaterials} from './cloudApi.ts'
import {createInitialState,practiceReducer} from './practiceModel.ts'
import {readPhrases,PHRASE_STORAGE_KEY} from './phraseStorage.ts'
import {cacheLibrary,cachedLibrary} from './libraryCache.ts'
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const input={japanese:'何とか終わった',english:'I managed to finish it.',context:'',generationId:id}
const row={id,japanese:input.japanese,english:input.english,context:'',source:'ai',materials:null,material_status:'pending',material_revision:1,created_at:'2026-11-09T00:00:00Z'}
test('Save posts confirmed English once and resolves with a real persisted card before any materials call',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{calls.push(url);assert.ok(url.endsWith('/cards/ai'));const body=JSON.parse(init.body);assert.equal(body.id,id);assert.equal(body.english,input.english);assert.equal(body.generation_id,id);return Response.json(row)})
 const card=await saveQueuedCard(input,id,'owner')
 assert.equal(calls.length,1);assert.equal(card.materials,null);assert.equal(card.materialStatus,'pending');assert.equal(card.materialRevision,1)
 for(const level of ['learning','practicing','mastering']){
  const s=createInitialState('flashcard',{...card,mastery:{level,successDays:0,failureSessions:0,lastSuccessDay:null}},true)
  assert.equal(s.kind,'original');assert.equal(s.exercise.reference,input.english);assert.equal(s.phase,'prompt')
  assert.equal(practiceReducer(practiceReducer(s,{type:'reveal'}),{type:'rate',value:'recalled'}).phase,'complete')
 }
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
 storage.setItem(PHRASE_STORAGE_KEY,JSON.stringify({version:1,phrases:[card]}));assert.equal(readPhrases(storage)[0].materialStatus,'pending')
 cacheLibrary(storage,'owner',[card],null);assert.equal(cachedLibrary(storage,'owner').phrases[0].materialStatus,'pending')
 assert.equal(cachedLibrary(storage,'other'),null)
})
test('Retry updates the saved card without a new generation id or monthly card slot',async t=>{
 t.mock.method(globalThis,'fetch',async(url,init)=>{assert.ok(url.endsWith(`/cards/${id}/materials/retry`));assert.deepEqual(JSON.parse(init.body),{});return Response.json({...row,material_status:'pending'})})
 assert.equal((await retryMaterials(id,'owner')).id,id)
})
