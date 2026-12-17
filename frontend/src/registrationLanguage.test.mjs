import {test} from 'node:test'
import assert from 'node:assert/strict'
import {detectLanguage,registrationPlan,duplicateAiCard} from './registrationLanguage.ts'
import {generateJapanesePrompt} from './api.ts'
test('Japanese and English start automatically; short and mixed inputs remain overridable',()=>{
 assert.equal(registrationPlan('結局行かなかった','auto').operation,'suggest')
 for(const english of ['OK','No way!',"I didn't use to drink coffee.",'Sorry. I can’t make it.']){
  const plan=registrationPlan(english,'auto');assert.equal(plan.operation,'reverse');assert.equal(plan.english,english);assert.equal(plan.fromEnglish,true)
 }
 assert.equal(detectLanguage('OK').ambiguous,true)
 assert.equal(detectLanguage('I visited 京都 yesterday.').ambiguous,true)
 assert.equal(registrationPlan('I visited 京都 yesterday.','en').operation,'reverse')
 assert.equal(registrationPlan('OK','ja').operation,'suggest')
})
test('clear bilingual lines or explicit pair skip both generation calls',()=>{
 for(const text of ['結局行かなかった\nI ended up not going.','English: I ended up not going.\n日本語：結局行かなかった']){
  assert.deepEqual(registrationPlan(text,'auto'),{operation:'confirm',japanese:'結局行かなかった',english:'I ended up not going.',fromEnglish:true})
 }
 assert.equal(registrationPlan('結局行かなかった','auto','I ended up not going.').operation,'confirm')
 assert.equal(registrationPlan('No way!','en','驚いて返答する。').english,'No way!')
})
test('empty, symbols and bulk English do not silently become cards',()=>{
 for(const input of ['','😀','a'.repeat(501),'One\nTwo\nThree\nFour'])assert.throws(()=>registrationPlan(input,'auto'))
})
test('duplicate detection preserves exact English and never aliases another context or a manual card',()=>{
 const card={source:'ai',japanese:'驚く',english:'No way!',context:'友人のニュース'}
 assert.equal(duplicateAiCard([card],{...card}),card)
 for(const changed of [{english:'NO WAY!'},{context:'誘いを断る'},{japanese:'強く拒否する'}])assert.equal(duplicateAiCard([card],{...card,...changed}),undefined)
 assert.equal(duplicateAiCard([{...card,source:'manual'}],card),undefined)
})
test('English-only registration calls reverse endpoint once and keeps its original answer outside AI output',async t=>{
 const english='I wish I’d known.';let calls=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{calls++;assert.ok(url.endsWith('/japanese-prompt'));assert.deepEqual(JSON.parse(init.body),{english,context:''});return Response.json({japanese:'知っていればよかったと後悔を伝える。',explanation:'過去の後悔です。'})})
 const result=await generateJapanesePrompt(english,'',new AbortController().signal)
 assert.equal(calls,1);assert.equal(result.english,undefined);assert.match(result.japanese,/後悔/);assert.equal(english,'I wish I’d known.')
})
test('malformed reverse response rejects without substituting a rewritten English',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({japanese:'Say I agree.',explanation:'Bad question.'}))
 await assert.rejects(generateJapanesePrompt('OK','',new AbortController().signal),/日本語の設問/)
})
test('English input can become an English-to-English card, and saved cards report their question language',async()=>{
 const {registrationActionLabel,englishInput,cardPromptLanguage}=await import('./registrationLanguage.ts')
 assert.equal(englishInput('I ended up staying home.','auto'),true)
 assert.equal(englishInput('結局家にいた','auto'),false)
 assert.equal(registrationActionLabel('I ended up staying home.','auto','','en'),'英語の設問を作る')
 assert.equal(registrationActionLabel('I ended up staying home.','auto'),'日本語の設問を作る')
 assert.equal(registrationActionLabel('結局家にいた','auto','','en'),'英訳する')
 assert.equal(cardPromptLanguage({japanese:'Tell a friend you stayed home.'}),'en')
 assert.equal(cardPromptLanguage({japanese:'結局家にいたと伝える。'}),'ja')
 assert.equal(cardPromptLanguage({japanese:'OK',materials:{promptLanguage:'ja'}}),'ja')
 assert.equal(cardPromptLanguage({japanese:'Say it.',materials:{promptLanguage:'en'}}),'en')
})
test('The English prompt request is sent to its own endpoint and rejects Japanese',async()=>{
 const {generateEnglishPrompt}=await import('./api.ts')
 const original=globalThis.fetch;let url=''
 try{
  globalThis.fetch=async(input)=>{url=String(input);return new Response(JSON.stringify({prompt:'Tell a friend you stayed home.',explanation:'Outcome.'}),{status:200,headers:{'Content-Type':'application/json'}})}
  const result=await generateEnglishPrompt('I ended up staying home.','',new AbortController().signal)
  assert.equal(result.prompt,'Tell a friend you stayed home.');assert.match(url,/english-prompt$/)
  globalThis.fetch=async()=>new Response(JSON.stringify({prompt:'結局家にいた',explanation:'x'}),{status:200,headers:{'Content-Type':'application/json'}})
  await assert.rejects(generateEnglishPrompt('I ended up staying home.','',new AbortController().signal))
 }finally{globalThis.fetch=original}
})
test('Paraphrase cards have their own label and are recognised once saved',async()=>{
 const {registrationActionLabel,cardPromptLanguage}=await import('./registrationLanguage.ts')
 assert.equal(registrationActionLabel('I ended up staying home.','auto','','paraphrase'),'言い換えの問題を作る')
 assert.equal(cardPromptLanguage({japanese:'Rephrase: "In the end, I stayed in."'}),'paraphrase')
 assert.equal(cardPromptLanguage({japanese:'Say it.',materials:{promptLanguage:'paraphrase'}}),'paraphrase')
 const {generateEnglishPrompt}=await import('./api.ts')
 const original=globalThis.fetch;let sent
 try{
  globalThis.fetch=async(_url,init)=>{sent=JSON.parse(init.body);return new Response(JSON.stringify({prompt:'Rephrase: "In the end, I stayed in."',explanation:'x'}),{status:200,headers:{'Content-Type':'application/json'}})}
  await generateEnglishPrompt('I ended up staying home.','',new AbortController().signal,undefined,'c1')
  assert.equal(sent.prompt_language,'paraphrase');assert.equal(sent.paraphrase_level,'c1')
 }finally{globalThis.fetch=original}
})
