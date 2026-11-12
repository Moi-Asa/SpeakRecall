import test from 'node:test'
import assert from 'node:assert/strict'
import {practicePresentation} from '../../shared/domain/practicePresentation.ts'
import {exerciseByStage} from './practiceModel.ts'
test('each practice kind has its own instruction, independent of context',()=>{
 const values=['original','variation','conversation'].map(kind=>practicePresentation(kind,{context:''}))
 assert.equal(new Set(values.map(v=>v.instruction)).size,3)
 assert.ok(values[0].instruction.includes('日本語'))
 assert.ok(values[1].instruction.includes('別の場面'))
 assert.ok(values[2].instruction.includes('返答'))
})
test('empty and synthetic instruction contexts do not become scenes',()=>{
 for(const context of ['','  ','登録した英文を声に出しましょう。','登録したフレーズを声に出しましょう。','場面に合う表現を声に出しましょう。'])for(const kind of ['original','variation','conversation'])assert.equal(practicePresentation(kind,{context}).context,'')
})
test('original setting is retained for the original, not reused for a new variation',()=>{
 const context='友人と旅行の予定を話している。'
 assert.equal(practicePresentation('original',{context},context).context,context)
 assert.equal(practicePresentation('variation',{context},context).context,'')
 assert.equal(practicePresentation('original',{context:'登録した英文を声に出しましょう。'},'').context,'')
})
test('specific conversation and independent sample settings remain visible without changing exercises',()=>{
 const exercise={...exerciseByStage.transfer},snapshot=JSON.stringify(exercise)
 assert.equal(practicePresentation('conversation',exercise,'元の場面').context,exercise.context)
 assert.equal(practicePresentation('variation',exerciseByStage.fluency).context,exerciseByStage.fluency.context)
 assert.equal(JSON.stringify(exercise),snapshot)
})
