import {test} from 'node:test'
import assert from 'node:assert/strict'
import {classifyExpression,generateMaterials} from './api.ts'
const choice={practiceType:'pattern',targetExpression:'I believe + clause',replaceablePart:'信じている内容の節'}
const material={english:'I believe it was...',practiceType:'pattern',targetExpression:choice.targetExpression,target_forms:['I believe'],explanation:'内容を入れ替える型です。',sentence_practice:{prompt:'月曜日だったと伝えましょう。',reference:'I believe it was Monday.'},variations:['Tuesday','Wednesday','Friday','Saturday','next Monday'].map((day,i)=>({prompt:`応用場面${i}`,reference:`I believe it was ${day}.`,structure:choice.targetExpression})),conversation_practice:{context:'友達と日程を確認しています。',partner:'Was it Thursday?',prompt:'日曜日だった気がすると伝えましょう。',reference:'I believe it was Sunday.'}}
material.conversations=[material.conversation_practice,{context:'同僚と日程を話す',partner:'Was it Friday?',prompt:'木曜日だった気がすると伝える',reference:'I believe it was Thursday.'}]

test('classification proposal is a separate explicit request without exercises',async t=>{
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.ok(url.endsWith('/classify'));assert.equal(JSON.parse(init.body).english,material.english)
  return Response.json({...choice,explanation:'後ろを入れ替えられます。',example:'I believe it was Monday.'})
 })
 const result=await classifyExpression('だった気がする','',material.english,new AbortController().signal)
 assert.equal(result.practiceType,'pattern');assert.equal(result.replaceablePart,choice.replaceablePart)
})
test('materials send confirmed choice and preserve exact type and target',async t=>{
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.ok(url.endsWith('/materials'));assert.deepEqual(JSON.parse(init.body).learning_choice,choice)
  return Response.json(material)
 })
 const result=await generateMaterials('だった気がする','',material.english,new AbortController().signal,undefined,choice)
 assert.equal(result.practice_type,'pattern');assert.equal(result.target_structure,choice.targetExpression)
})
test('changed target from provider cannot be saved as the confirmed choice',async t=>{
 const changed={...material,targetExpression:'I believe it was + noun',variations:material.variations.map(item=>({...item,structure:'I believe it was + noun'}))}
 t.mock.method(globalThis,'fetch',async()=>Response.json(changed))
 await assert.rejects(generateMaterials('だった気がする','',material.english,new AbortController().signal,undefined,choice),/確認した学び方/)
})
