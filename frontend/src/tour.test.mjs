import test from 'node:test'
import assert from 'node:assert/strict'
import {guideLine,guideNext,guideTabs,guideTargets,guideText} from '../../shared/tour.ts'
import {chatgptSteps} from '../../shared/chatgptLink.ts'
import english from '../../shared/uiEnglish.ts'
test('the guide visits each real tab once and then ends',()=>{
 const seen=[];for(let tab=guideTabs[0];tab;tab=guideNext(tab))seen.push(tab)
 assert.deepEqual(seen,['add','review','phrases'])
})
test('it speaks about the control on screen, and still says something when there is none',()=>{
 for(const tab of guideTabs){assert.ok(guideLine(tab,null));for(const target of guideTargets[tab])assert.equal(guideLine(tab,target),guideText[target])}
 assert.notEqual(guideLine('review',null),guideText.sample)
 assert.match(guideText.answer,/「答えを見る」/);assert.match(guideText.sample,/「見本で始める」/)
})
test('every word of the guide has English',()=>{for(const text of [...Object.values(guideText),...chatgptSteps,'スキップ','次へ','はじめる','はじめの案内','はじめの案内をもう一度見る'])assert.ok(english[text],text);assert.match(chatgptSteps.join(),/今日はここまで/)})
