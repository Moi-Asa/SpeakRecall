import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RequestCache, registrationKey } from './registrationCache.ts'

test('repeated and concurrent requests with identical input call provider once',async()=>{
  const cache=new RequestCache(); let calls=0
  const provider=async()=>{calls++;return {english:'No way!!'}}
  const key=registrationKey('信じられない','場面','No way!!')
  const first=cache.request(key,provider)
  assert.equal(first,cache.request(key,provider))
  await Promise.all([first,cache.request(key,provider)])
  await cache.request(key,provider)
  assert.equal(calls,1)
})
test('changing English, Japanese or context invalidates reuse; switching back reuses matching materials',async()=>{
  const cache=new RequestCache();let calls=0
  const provider=async()=>++calls
  const original=registrationKey('日本語','状況','No way!!')
  assert.equal(await cache.request(original,provider),1)
  await cache.request(registrationKey('日本語','状況','Really?'),provider)
  await cache.request(registrationKey('別の日本語','状況','No way!!'),provider)
  await cache.request(registrationKey('日本語','別の状況','No way!!'),provider)
  assert.equal(await cache.request(original,provider),1)
  assert.equal(calls,4)
})
test('failed or aborted generation is not cached and a new phrase resets the session cache',async()=>{
  const cache=new RequestCache();let calls=0
  await assert.rejects(cache.request('key',async()=>{calls++;throw new Error('network')}))
  await cache.request('key',async()=>++calls)
  assert.equal(calls,2)
  cache.clear()
  await cache.request('key',async()=>++calls)
  assert.equal(calls,3)
})
