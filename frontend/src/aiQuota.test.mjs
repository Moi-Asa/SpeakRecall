import test from 'node:test'
import assert from 'node:assert/strict'
import {spentQuota} from '../../shared/aiQuota.ts'
const usage=(used,limit=30,month='2026-11-01')=>({month,limit,used})
test('the notice appears only when the allowance is used up',()=>{
 assert.equal(spentQuota(null),null);assert.equal(spentQuota(undefined),null)
 assert.equal(spentQuota(usage(29)),null);assert.equal(spentQuota(usage(30,300)),null)
 assert.deepEqual(spentQuota(usage(30)),{used:30,limit:30,reset:{ja:'12月1日',en:'Dec 1'}})
 assert.equal(spentQuota(usage(31)).used,31)
})
test('December resets in January and a malformed month shows nothing',()=>{
 assert.deepEqual(spentQuota(usage(30,30,'2026-12-01')).reset,{ja:'1月1日',en:'Jan 1'})
 assert.equal(spentQuota(usage(30,30,'')),null);assert.equal(spentQuota(usage(30,30,'2026-13-01')),null)
})