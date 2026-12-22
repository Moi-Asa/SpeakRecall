import test from 'node:test'
import assert from 'node:assert/strict'
import {guideFirst,guideFollow,guideSteps,guideWaiting} from '../../shared/tour.ts'
import {chatgptSteps} from '../../shared/chatgptLink.ts'
import english from '../../shared/uiEnglish.ts'
const at=id=>guideSteps.findIndex(step=>step.id===id),none=new Set(),on=(...ids)=>new Set(ids)
test('the guide goes through each tab once, in order',()=>{
 assert.deepEqual(guideSteps.map(step=>step.tab).filter((tab,i,all)=>tab!==all[i-1]),['add','review','phrases'])
 assert.equal(new Set(guideSteps.map(step=>step.id)).size,guideSteps.length)
 assert.equal(guideFirst('review'),at('sample'))
})
test('the review part starts at whatever is on screen',()=>{
 assert.equal(guideWaiting(at('sample'),none),true)
 assert.equal(guideWaiting(at('sample'),on('sample')),false)
 assert.equal(guideFollow(at('sample'),on('sample'),none),at('sample'))
 assert.equal(guideFollow(at('sample'),on('question','answer'),none),at('question'))
 assert.equal(guideFollow(at('sample'),on('question','rating'),none),at('rating'))
})
test('using the real buttons moves the guide along, and never back',()=>{
 for(const id of ['question','voice','answer'])assert.equal(guideFollow(at(id),on('question','voice','rating'),none),at('rating'))
 assert.equal(guideFollow(at('voice'),on('question','answer'),none),at('answer'))
 assert.equal(guideFollow(at('rating'),on('rating','confirm'),on('rating')),at('confirm'))
 assert.equal(guideFollow(at('confirm'),on('question','answer'),on('rating','confirm')),at('later'))
 // Reading ahead without answering is allowed.
 assert.equal(guideFollow(at('confirm'),on('question','answer'),on('question','answer')),at('confirm'))
 assert.equal(guideFollow(at('later'),on('question','rating'),none),at('later'))
 assert.equal(guideFollow(at('input'),on('rating'),none),at('input'))
})
test('each explanation fits two lines and has English',()=>{
 for(const text of guideSteps.flatMap(step=>[step.text,step.ios].filter(Boolean))){assert.ok([...text].length<=40,text);assert.ok(english[text],text)}
 for(const text of [...chatgptSteps,'スキップ','次へ','はじめる','はじめの案内','はじめの案内をもう一度見る'])assert.ok(english[text],text)
 assert.match(chatgptSteps.join(),/今日はここまで/)
})
