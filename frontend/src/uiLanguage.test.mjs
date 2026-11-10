import test from 'node:test'
import assert from 'node:assert/strict'
import {createUiLanguageStore,parseUiLanguage,translateUi} from '../../shared/uiLanguage.ts'

test('language preferences accept only supported values and notify without replacing learning state',()=>{
 assert.equal(parseUiLanguage('fr'),'ja')
 const store=createUiLanguageStore('en'),learning={answer:'結局行かなかった',rating:'not_yet'}
 let updates=0;const unsubscribe=store.subscribe(()=>updates++)
 store.set('ja');store.set('ja');assert.equal(updates,1)
 assert.deepEqual(learning,{answer:'結局行かなかった',rating:'not_yet'})
 unsubscribe();store.set('en');assert.equal(updates,1)
})
test('UI is bilingual while unknown learner content and inserted values remain intact',()=>{
 assert.equal(translateUi('保存','ja'),'保存')
 assert.equal(translateUi('保存','en'),'Save')
 assert.equal(translateUi('言えた','en'),'Recalled')
 assert.equal(translateUi('結局行かなかった','en'),'結局行かなかった')
 assert.equal(translateUi('{phrase}の操作','en',{phrase:'結局行かなかった'}),'Actions for 結局行かなかった')
 assert.equal(translateUi('{current}問目 / 最大{max}問','en',{current:1,max:3}),'Question 1 / 3 max')
})
