import test from 'node:test'
import assert from 'node:assert/strict'
import {registrationActionLabel,registrationPlan} from '../../shared/domain/registrationLanguage.ts'
import {practiceTitle} from '../../shared/domain/practicePresentation.ts'
import {translateUi} from '../../shared/uiLanguage.ts'
test('registration labels match actual translation and pair-confirmation operations',()=>{
 for(const [value,language,other,label,operation] of [
  ['結局行かなかった','auto','','英訳する','suggest'],
  ['I ended up not going.','auto','','日本語の設問を作る','reverse'],
  ['結局行かなかった\nI ended up not going.','auto','','日英の内容を確認','confirm'],
  ['結局行かなかった','ja','I ended up not going.','日英の内容を確認','confirm'],
 ]){assert.equal(registrationActionLabel(value,language,other),label);assert.equal(registrationPlan(value,language,other).operation,operation)}
 assert.equal(registrationActionLabel('','auto'),'英訳する')
 assert.equal(registrationActionLabel('','en'),'日本語の設問を作る')
})
test('main labels use Japanese in JA and preserve English UI',()=>{
 for(const [ja,en] of [['答えを見る','Show answer'],['英訳する','Translate to English'],['応用練習','Variation practice'],['会話練習','Mini conversation'],['復習','Review']]){
  assert.equal(translateUi(ja,'ja'),ja);assert.equal(translateUi(ja,'en'),en)
 }
 assert.equal(translateUi(practiceTitle('Sentence practice'),'ja'),'登録フレーズの練習')
 assert.equal(translateUi(practiceTitle('Variation practice'),'en'),'Variation practice')
})
test('learner English and Japanese content are not routed through title translation',()=>{
 const answer='Can I think about it a little more before I get back to you?'
 assert.equal(practiceTitle(answer),answer)
 assert.equal(translateUi(answer,'ja'),answer)
 assert.equal(translateUi('結局行かなかった','en'),'結局行かなかった')
})
