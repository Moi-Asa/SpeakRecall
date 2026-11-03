import {test} from 'node:test'
import assert from 'node:assert/strict'
import {getAccess} from './cloudApi.ts'
test('authenticated denial remains a status, rather than being interpreted as signed out',async t=>{
 t.mock.method(globalThis,'fetch',async url=>{
  assert.ok(url.endsWith('/access'))
  return Response.json({authenticated:true,private_enabled:true,allowed:false})
 })
 assert.equal((await getAccess()).allowed,false)
})
test('unknown access response fails closed',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({}))
 await assert.rejects(getAccess(),/利用権限の確認/)
})
test('missing session is distinct from denied membership',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({}, {status:401}))
 await assert.rejects(getAccess(),/ログイン/)
})
