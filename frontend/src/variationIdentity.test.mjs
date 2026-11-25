import test from 'node:test'
import assert from 'node:assert/strict'
import {createLesson} from './practiceModel.ts'
// The database finds an untagged question by its place in the saved list.
test('an untagged question keeps its saved place when a duplicate before it is dropped',()=>{
 const english='I ended up staying home.',pair=(prompt,reference)=>({prompt,reference,structure:'end up + -ing'})
 const conversation={context:'友達と話す',partner:'What happened?',prompt:'結局歩いたと伝える',reference:'I ended up walking.'}
 const variations=[pair('結局買った','I ended up buying it.'),pair('結局買った','I ended up buying it.'),pair('結局走った','I ended up running.')]
 const lesson=createLesson({id:'card',createdAt:'2026-11-25T00:00:00Z',japanese:'結局家にいた',english,context:'',explanation:'',materials:{english,explanation:'結果',practice_type:'pattern',target_structure:'end up + -ing',sentence_practice:{prompt:'結局家にいた',reference:english},variations,conversation_practice:conversation}})
 assert.equal(lesson.manual,false)
 assert.deepEqual(lesson.variations.map(item=>[item.id,item.reference]),[['card-variation-0',variations[0].reference],['card-variation-2',variations[2].reference]])
})
