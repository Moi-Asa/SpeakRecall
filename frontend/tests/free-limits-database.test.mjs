import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
const hash='a'.repeat(64)
test('Free is 5 cards a month and 3 voice answers a day, new accounts get more for 7 days, Pro stays 200/50',async()=>{
 const db=new PGlite(),old=randomUUID(),pro=randomUUID(),fresh=randomUUID()
 const load=file=>readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8').then(sql=>db.exec(sql.trimStart()))
 try{
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated")
  for(const file of ['20261103_asa26.sql','20261103_asa14.sql','20261103_asa16.sql','20261105_asa57.sql','20261105_asa60.sql','20261109_asa65.sql','20261109_asa66.sql','20261110_asa71.sql','20261114_asa82.sql','20261114_conversation_capture.sql','20261114_capture_preferences.sql','20261114_mcp_materials.sql','20261124_claude_connector.sql'])await load(file)
  for(const id of [old,pro])await db.query('insert into auth.users values($1)',[id])
  await db.query("update public.profiles set plan='pro' where user_id=$1",[pro])
  for(const file of ['20261126_public_limits.sql','20261127_service_usage.sql','20261128_plan_limits.sql','20261201_ai_cost_ledger.sql','20261202_app_store_subscriptions.sql','20261203_free_limits.sql','20261203_free_limits.sql'])await load(file)
  // Signed up after the change.
  await db.query('insert into auth.users values($1)',[fresh])
  await db.exec('reset role;set role service_role')
  const usage=async id=>(await db.query('select public.speakrecall_usage($1) v',[id])).rows[0].v
  const access=async id=>(await db.query('select public.speakrecall_voice_access($1) v',[id])).rows[0].v

  // Existing accounts get the new Free numbers and no introductory days.
  assert.equal((await usage(old)).limit,5);assert.equal((await usage(old)).intro_until,null)
  assert.equal((await access(old)).daily_limit,3)
  // A new account gets the introductory numbers for 7 days.
  const intro=await usage(fresh)
  assert.equal(intro.limit,15);assert.ok(new Date(intro.intro_until)>new Date(Date.now()+6.9*86400000))
  assert.equal((await access(fresh)).daily_limit,10)
  // Pro is unchanged, and never shows an introductory end.
  assert.equal((await usage(pro)).limit,200);assert.equal((await usage(pro)).plan,'pro');assert.equal((await usage(old)).plan,'free');assert.equal((await access(pro)).daily_limit,50);assert.equal((await usage(pro)).intro_until,null)

  // Cards: the new account can make 15 during the first days; after they end, 5 a month applies.
  const save=async id=>{await db.exec("reset role;set role authenticated;select set_config('request.jwt.claim.sub','"+id+"',false)");const card=randomUUID();try{return await db.query('select public.speakrecall_save_ai($1,$2,$3)',[card,card,JSON.stringify({japanese:'枠',english:'Limit.',context:''})])}finally{await db.exec('reset role;set role service_role')}}
  for(let i=0;i<5;i++)await save(old)
  await assert.rejects(save(old),/monthly_quota/)
  for(let i=0;i<6;i++)await save(fresh)
  await db.exec('reset role');await db.query("update public.profiles set intro_until=now()-interval '1 second' where user_id=$1",[fresh]);await db.exec('set role service_role')
  assert.equal((await usage(fresh)).limit,5)
  await assert.rejects(save(fresh),/monthly_quota/)
  assert.equal((await access(fresh)).daily_limit,3)

  // Voice: 3 answers a day on Free after the introductory days.
  const voice=async id=>(await db.query('select public.speakrecall_begin_voice($1,$2,$3,$4,$5,$6) v',[id,randomUUID(),'evaluate',hash,1100,10000000])).rows[0].v
  for(let i=0;i<3;i++)assert.equal((await voice(old)).allowed,true)
  assert.equal((await voice(old)).error,'voice_quota')
  assert.equal((await db.query('select public.speakrecall_begin_ai($1,$2,$3,$4,$5) v',[pro,randomUUID(),randomUUID(),'materials',hash])).rows[0].v.cached,false)

  // The app's roles cannot read the limits function.
  await db.exec("reset role;set role authenticated")
  await assert.rejects(db.query('select * from public.speakrecall_limits($1)',[old]),/permission denied/)
 }finally{await db.close()}
})
