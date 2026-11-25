import test from 'node:test'
import assert from 'node:assert/strict'
import {CHATGPT_APP_URL,chatgptChatUrl,chatgptPrompt} from '../../shared/chatgptLink.ts'
import english from '../../shared/uiEnglish.ts'
test('the prompt names SpeakRecall first and still works without it',()=>{
 assert.ok(chatgptPrompt.startsWith('SpeakRecall'));assert.match(chatgptPrompt,/使えないときは/);assert.match(chatgptPrompt,/最大3件/)
 assert.match(english[chatgptPrompt],/SpeakRecall/);assert.match(english[chatgptPrompt],/not available/)
 assert.ok(CHATGPT_APP_URL===''||CHATGPT_APP_URL.startsWith('https://chatgpt.com/'))
})
test('the prompt survives the address',()=>{
 for(const text of [chatgptPrompt,english[chatgptPrompt]]){
  const url=new URL(chatgptChatUrl(text))
  assert.equal(url.origin,'https://chatgpt.com');assert.equal(url.searchParams.get('q'),text);assert.equal([...url.searchParams].length,1)
 }
})
