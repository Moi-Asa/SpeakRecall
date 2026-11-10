import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'

test('anonymous voice has durable daily, burst, shared budget and duplicate limits',async()=>{
 const db=new PGlite(),actor='a'.repeat(64)
 try{
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);')
  await db.exec(await readFile(new URL('../../supabase/migrations/20261110_asa71.sql',import.meta.url),'utf8'))
  const sql=await readFile(new URL('../../supabase/migrations/20261110_demo_voice.sql',import.meta.url),'utf8')
  await db.exec(sql);await db.exec(sql)
  await db.exec('set role anon')
  await assert.rejects(db.query('select * from public.voice_demo_requests'),/permission denied/)
  await assert.rejects(db.query('select public.speakrecall_begin_demo_voice($1,$2,$3,$4,$5,$6)',[actor,randomUUID(),'evaluate','hash',10000,100000]),/permission denied/)
  await db.exec('reset role;set role service_role')
  const reserve=async(id=randomUUID(),who=actor,budget=100000)=>(await db.query('select public.speakrecall_begin_demo_voice($1,$2,$3,$4,$5,$6) v',[who,id,'evaluate','hash',10000,budget])).rows[0].v
  const id=randomUUID();assert.equal((await reserve(id)).allowed,true)
  assert.equal((await reserve(id)).error,'voice_request_used')
  assert.equal((await reserve(randomUUID(),'b'.repeat(64),10000)).error,'voice_budget')
  for(let i=0;i<3;i++)assert.equal((await reserve()).allowed,true)
  assert.equal((await reserve()).error,'voice_rate_limit')
  await db.exec("update public.voice_demo_requests set created_at=now()-interval '2 minutes'")
  assert.equal((await reserve()).allowed,true);assert.equal((await reserve()).allowed,true)
  assert.equal((await reserve()).error,'voice_quota')
  assert.equal((await db.query('select reserved_microusd::int n from public.voice_budget')).rows[0].n,60000)
  await db.exec('reset role');await db.exec(sql)
  assert.equal((await db.query('select count(*)::int n from public.voice_demo_requests')).rows[0].n,6)
 }finally{await db.close()}
})
