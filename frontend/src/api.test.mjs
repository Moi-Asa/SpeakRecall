import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generatePhrase } from './api.ts'

const suggestion = {english:'Could you repeat that?',explanation:'丁寧な表現です。',target_structure:'Could you …?',sentence_practice:{prompt:'聞き直しましょう',reference:'Could you repeat that?'},conversation_practice:{context:'駅で',partner:'Six fifteen.',prompt:'時刻を聞き直しましょう',reference:'Could you repeat the time?'}}
suggestion.variations = [1,2,3,4,5].map((index) => ({prompt:'応用問題'+index,reference:'Reference '+index,structure:suggestion.target_structure}))
suggestion.conversations=[suggestion.conversation_practice,{context:'ホテルで',partner:'How can I help?',prompt:'場所を聞き直しましょう',reference:'Could you repeat the place?'}]

test('generation sends only learner data and returns editable result', async (t) => {
  t.mock.method(globalThis,'fetch',async (url, init) => {
    assert.equal(url,'http://127.0.0.1:8000/api/v1/phrases/generate')
    assert.equal(init.method,'POST')
    assert.deepEqual(JSON.parse(init.body),{japanese:'もう一度お願いします',context:'英会話'})
    assert.deepEqual(init.headers,{'Content-Type':'application/json'})
    return Response.json(suggestion)
  })
  assert.deepEqual(await generatePhrase('もう一度お願いします','英会話',new AbortController().signal),suggestion)
})
test('friendly provider errors do not expose internal messages', async (t) => {
  t.mock.method(globalThis,'fetch',async () => Response.json({detail:{code:'ai_not_configured',message:'private-secret'}},{status:503}))
  await assert.rejects(generatePhrase('test','',new AbortController().signal), /AI生成の設定/)
})
test('invalid response and disconnected backend are handled', async (t) => {
  const fetchMock=t.mock.method(globalThis,'fetch',async () => Response.json({english:'only english'}))
  await assert.rejects(generatePhrase('test','',new AbortController().signal), /候補の形式/)
  fetchMock.mock.mockImplementation(async () => {throw new TypeError('offline')})
  await assert.rejects(generatePhrase('test','',new AbortController().signal), /サーバーに接続/)
})



test('duplicate generated Japanese or English is rejected before saving', async (t) => {
  const fetchMock=t.mock.method(globalThis,'fetch',async () => Response.json({...suggestion,variations:suggestion.variations.map(item=>({...item,prompt:'元の日本語。'}))}))
  await assert.rejects(generatePhrase('元の日本語','',new AbortController().signal), /重複/)
  fetchMock.mock.mockImplementation(async () => Response.json({...suggestion,variations:suggestion.variations.map(item=>({...item,reference:suggestion.english}))}))
  await assert.rejects(generatePhrase('日本語','',new AbortController().signal), /重複/)
})

import { suggestExpressions, generateMaterials } from './api.ts'
test('suggestion request returns only options and sends no confirmed English',async(t)=>{
  const options={main:{english:'I ended up not going.',explanation:'結果'},alternatives:[{english:'In the end, I did not go.',explanation:'結論'}]}
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.ok(url.endsWith('/suggest'))
    assert.deepEqual(JSON.parse(init.body),{japanese:'結局行かなかった',context:''})
    return Response.json(options)
  })
  assert.deepEqual(await suggestExpressions('結局行かなかった','',new AbortController().signal),options)
})
test('confirmed English is sent only when generating materials and cannot be replaced',async(t)=>{
  const mock=t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.ok(url.endsWith('/materials'))
    assert.equal(JSON.parse(init.body).english,suggestion.english)
    return Response.json(suggestion)
  })
  assert.equal((await generateMaterials('例','',suggestion.english,new AbortController().signal)).english,suggestion.english)
  mock.mock.mockImplementation(async()=>Response.json(suggestion))
  await assert.rejects(generateMaterials('例','','Do not change this.',new AbortController().signal),/一致しません/)
})
test('reaction practice accepts repeated reference with different situation prompts',async(t)=>{
  const result={...suggestion,practice_type:'reaction',english:'That makes sense.',target_structure:'That makes sense.',variations:[1,2,3,4,5].map(i=>({prompt:`場面${i}で納得を伝えてください`,reference:'That makes sense.',structure:'That makes sense.'}))}
  result.sentence_practice = {...result.sentence_practice, reference: result.english}
  result.conversation_practice = {...result.conversation_practice, reference: result.english}
  result.conversations=[result.conversation_practice,{context:'友達と相談',partner:'This explains everything.',prompt:'納得を伝える',reference:result.english}]
  t.mock.method(globalThis,'fetch',async()=>Response.json(result))
  assert.equal((await generateMaterials('なるほど','','That makes sense.',new AbortController().signal)).practice_type,'reaction')
})


test('No way conversation must not turn into a different question',async(t)=>{
  const result={...suggestion,practice_type:'reaction',english:'No way!!',target_structure:'No way!!',sentence_practice:{prompt:'驚いてください',reference:'No way!!'},variations:[1,2,3,4,5].map(i=>({prompt:`場面${i}で驚いてください`,reference:'No way!!',structure:'No way!!'})),conversation_practice:{context:'友達から大きなニュースを聞く',partner:'I won the lottery!',prompt:'驚きましょう',reference:'Did you hear what happened?'}}
  t.mock.method(globalThis,'fetch',async()=>Response.json(result))
  await assert.rejects(generateMaterials('信じられない','','No way!!',new AbortController().signal),/登録表現と一致/)
})

test('canonical practiceType and targetExpression are received and mapped to saved materials',async(t)=>{
  const response={...suggestion,practiceType:'reaction',targetExpression:'No way!!',english:'No way!!',sentence_practice:{prompt:'驚きましょう',reference:'No way!!'},conversation_practice:{context:'友達のニュース',partner:'I won the lottery!',prompt:'驚いて返答しましょう',reference:'No way!!'},variations:[1,2,3,4,5].map(i=>({prompt:`ニュース${i}に驚きましょう`,reference:'No way!!',structure:'No way!!'}))}
  response.conversations=[response.conversation_practice,{context:'同僚のニュース',partner:'I won a gold medal!',prompt:'信じられないと伝える',reference:response.english}]
  delete response.target_structure
  t.mock.method(globalThis,'fetch',async()=>Response.json(response))
  const result=await generateMaterials('信じられない','','No way!!',new AbortController().signal)
  assert.equal(result.practice_type,'reaction')
  assert.equal(result.target_structure,'No way!!')
})
