import test from 'node:test'
import assert from 'node:assert/strict'
import {keyboardLift,keyboardVisible} from './keyboardViewport.ts'

test('visible input stays in place, with only an 8px keyboard gap',()=>{
 assert.equal(keyboardLift(300,450),0)
 assert.equal(keyboardLift(450,450),8)
 assert.equal(keyboardLift(520,450),78)
})
test('repeated viewport events do not accumulate upward movement',()=>{
 assert.equal(keyboardLift(442,450,78),78)
 assert.equal(keyboardLift(442,500,78),28)
 assert.equal(keyboardLift(300,500,78),0)
})
test('browser toolbar changes are not treated as a keyboard',()=>{
 assert.equal(keyboardVisible(844,780,true),false)
 assert.equal(keyboardVisible(844,500,true),true)
 assert.equal(keyboardVisible(844,500,false),false)
})
