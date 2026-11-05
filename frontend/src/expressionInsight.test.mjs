import test from 'node:test'
import assert from 'node:assert/strict'
import {validInsight,savedInsight,selectedInsight,retainInsight} from './expressionInsight.ts'
const insight={keyExpression:'end up + -ing',coreImage:'最終的な結果を表します。',usageNote:'予想と違う結果にも使えます。'}
test('insights stay optional and bounded',()=>{for(const value of [null,{},'bad',{...insight,coreImage:'長'.repeat(101)},{...insight,example:42}])assert.equal(validInsight(value),undefined);assert.deepEqual(validInsight(insight),insight)})
test('selected candidate must match English; edits and manual input drop insight',()=>{const option={english:'I ended up staying.',insight};assert.equal(selectedInsight(option,'I stayed.'),undefined);assert.equal(selectedInsight(undefined,option.english),undefined);assert.deepEqual(selectedInsight(option,option.english),{...insight,english:option.english})})
test('saved insights never transfer to a different English sentence',()=>{const value={...insight,english:'No way!'};assert.equal(savedInsight(value,'That is impossible.'),undefined);assert.deepEqual(savedInsight(value,'No way!'),value)})
test('same-English regeneration preserves insight and a changed sentence removes it',()=>{const value={...insight,english:'No way!'};assert.deepEqual(retainInsight({english:'No way!'},value).expressionInsight,value);assert.equal(retainInsight({english:'Different.',expressionInsight:value},value).expressionInsight,undefined)})
