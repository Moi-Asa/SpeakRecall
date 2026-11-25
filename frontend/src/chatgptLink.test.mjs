import test from 'node:test'
import assert from 'node:assert/strict'
import {CHATGPT_APP_URL,chatgptChatUrl,chatgptPrompt,chatgptPrompts} from '../../shared/chatgptLink.ts'
import english from '../../shared/uiEnglish.ts'
test('saving is offered only once SpeakRecall is listed in ChatGPT',()=>{
 assert.equal(chatgptPrompt(''),chatgptPrompts.talk)
 assert.equal(chatgptPrompt('https://chatgpt.com/apps/speakrecall/x'),chatgptPrompts.save)
 assert.ok(!chatgptPrompts.talk.includes('SpeakRecall'))
 assert.ok(CHATGPT_APP_URL===''||CHATGPT_APP_URL.startsWith('https://chatgpt.com/'))
})
test('the prompt survives the address and has an English version',()=>{
 for(const prompt of Object.values(chatgptPrompts))for(const text of [prompt,english[prompt]]){
  const url=new URL(chatgptChatUrl(text))
  assert.equal(url.origin,'https://chatgpt.com');assert.equal(url.searchParams.get('q'),text);assert.equal([...url.searchParams].length,1)
 }
})
