import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
test('ASA71 reservations are repeatable, private, idempotent, Pro-only and budget bounded',async()=>{
 const db=new PGlite(),user=randomUUID()
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);`)
  await db.query('insert into auth.users values($1)',[user])
  const migration=await readFile(new URL('../../supabase/migrations/20261110_asa71.sql',import.meta.url),'utf8');await db.exec(migration);await db.exec(migration)
  await db.exec('set role authenticated')
  await assert.rejects(db.query('select * from public.voice_entitlements'),/permission denied/)
  await assert.rejects(db.query('select public.speakrecall_voice_access($1)',[user]),/permission denied/)
  await db.exec('reset role;set role service_role')
  async function reserve(id=randomUUID(),budget=100000){return (await db.query('select public.speakrecall_begin_voice($1,$2,$3,$4,$5,$6) as value',[user,id,'evaluate','a'.repeat(64),10000,budget])).rows[0].value}
  assert.equal((await reserve()).error,'voice_pro_required')
  await db.query('insert into public.voice_entitlements values($1,true,2)',[user])
  const id=randomUUID();assert.equal((await reserve(id)).allowed,true)
  assert.equal((await reserve(id)).error,'voice_request_used')
  assert.equal((await reserve(randomUUID(),10000)).error,'voice_budget')
  assert.equal((await reserve()).allowed,true);assert.equal((await reserve()).error,'voice_quota')
  assert.equal((await db.query('select count(*)::int n from public.voice_requests')).rows[0].n,2)
  assert.equal((await db.query('select reserved_microusd::int n from public.voice_budget')).rows[0].n,20000)
  await db.exec('reset role');await db.exec(migration)
  assert.equal((await db.query('select count(*)::int n from public.voice_requests')).rows[0].n,2)
  assert.equal((await db.query('select monthly_requests n from public.voice_entitlements')).rows[0].n,2)
 }finally{await db.close()}
})
