import test from 'node:test'
import assert from 'node:assert/strict'
import {answerTarget} from '../../shared/domain/answerTarget.ts'
const marked=result=>result.parts.filter(part=>part.target).map(part=>part.text)
test('points at the applied expression rather than the entire original sentence',()=>{
 const answer="I can't get back to you today, but I will tomorrow."
 const result=answerTarget(answer,'get back to you',['get back to'],true)
 assert.equal(result.label,'get back to you')
 assert.deepEqual(marked(result),['get back to you'])
 assert.equal(result.parts.map(p=>p.text).join(''),answer)
 assert.deepEqual(marked(answerTarget(answer,'get back to you',['back to you'],true)),['get back to you'])
})
test('pattern forms highlight saved inflections and preserve contractions',()=>{
 const result=answerTarget("I didn't use to work.",'used to',['used to'],true)
 assert.deepEqual(marked(result),['use to'])
 assert.deepEqual(marked(answerTarget('I ended up waiting.','end up + -ing',['end up'],true)),['ended up'])
 assert.equal(result.parts.map(p=>p.text).join(''),"I didn't use to work.")
 assert.deepEqual(marked(answerTarget('I use to work.','used to',['used to'],true)),[])
})
test('missing metadata is readable and does not guess a target or gloss',()=>{
 for(const target of [undefined,'','  ']){
  const result=answerTarget('An old answer.',target)
  assert.equal(result.label,null);assert.deepEqual(marked(result),[])
 }
 assert.deepEqual(marked(answerTarget('No match here.','get back to you')),[])
})
test('matches whole words, case and repeated targets without overlapping text',()=>{
 assert.deepEqual(marked(answerTarget('At the party.','art',['art'])),[])
 const result=answerTarget('Get back to you, then get back to you.','get back to you',['get back to'])
 assert.deepEqual(marked(result),['Get back to you','get back to you'])
 assert.equal(result.parts.map(p=>p.text).join(''),'Get back to you, then get back to you.')
})
test('placeholder-only legacy targets remain labels without fabricated highlighting',()=>{
 const result=answerTarget('Could you say that again, please?','Could you …, please?')
 assert.equal(result.label,'Could you …, please?');assert.deepEqual(marked(result),[])
})
test('long legacy answers remain unchanged and do not trigger unbounded matching',()=>{
 const text='word '.repeat(200),result=answerTarget(text,'word',['word'],true)
 assert.equal(result.parts.map(p=>p.text).join(''),text);assert.deepEqual(marked(result),[])
})
