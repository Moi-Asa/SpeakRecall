import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
const hash='a'.repeat(64)
test('plan limits: 15/200 cards a month and 10/50 voice answers a Japanese day, for every route',async()=>{
 const db=new PGlite(),free=randomUUID(),pro=randomUUID()
 const load=file=>readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8').then(sql=>db.exec(sql.trimStart()))
 const asUser=id=>db.exec("reset role;set role authenticated;select set_config('request.jwt.claim.sub','"+id+"',false)")
 const service=()=>db.exec('reset role;set role service_role')
 try{
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated")
  for(const file of ['20261103_asa26.sql','20261103_asa14.sql','20261103_asa16.sql','20261105_asa57.sql','20261105_asa60.sql','20261109_asa65.sql','20261109_asa66.sql','20261110_asa71.sql','20261114_asa82.sql','20261114_conversation_capture.sql','20261114_capture_preferences.sql','20261114_mcp_materials.sql','20261124_claude_connector.sql'])await load(file)
  for(const id of [free,pro])await db.query('insert into auth.users values($1)',[id])
  await db.query("update public.profiles set plan='pro' where user_id=$1",[pro])
  for(const file of ['20261126_public_limits.sql','20261127_service_usage.sql','20261128_plan_limits.sql','20261128_plan_limits.sql'])await load(file)
  const usage=async id=>(await db.query('select public.speakrecall_usage($1) v',[id])).rows[0].v
  await service();assert.equal((await usage(free)).limit,15);assert.equal((await usage(pro)).limit,200)
  await asUser(free);await assert.rejects(db.query('select * from public.plan_limits'),/permission denied/)
  // Cards saved by the app.
  const save=()=>{const id=randomUUID();return db.query('select public.speakrecall_save_ai($1,$2,$3)',[id,id,JSON.stringify({japanese:'上限',english:'Limit.',context:''})])}
  for(let i=0;i<15;i++)await save()
  await assert.rejects(save(),/monthly_quota/)
  await service();assert.equal((await usage(free)).used,15)
  await assert.rejects(db.query('select public.speakrecall_begin_ai($1,$2,$3,$4,$5)',[free,randomUUID(),randomUUID(),'materials',hash]),/monthly_quota/)
  // Cards saved from ChatGPT keep the phrase but do not queue materials.
  const card=(await db.query("insert into public.cards(user_id,japanese,english,import_source) values($1,'連携','Linked.','chatgpt') returning id",[free])).rows[0].id
  assert.equal((await db.query('select public.speakrecall_mcp_queue_material($1,$2) v',[card,free])).rows[0].v,'monthly_quota')
  // The free pool is full, yet Pro continues.
  await db.exec('reset role;update public.service_limits set monthly_cards=15,monthly_drafts=0')
  await asUser(pro);for(let i=0;i<20;i++)await save()
  await service()
  const draft=id=>db.query('select public.speakrecall_begin_draft($1,$2,$3,$4)',[id,randomUUID(),randomUUID(),hash])
  await assert.rejects(draft(free),/service_quota/);await draft(pro)
  // Voice: a full answer is one evaluation; transcription has room for another try.
  await service()
  const voice=async(id,operation='evaluate')=>{const request=randomUUID(),value=(await db.query('select public.speakrecall_begin_voice($1,$2,$3,$4,$5,$6) v',[id,request,operation,hash,1100,10000000])).rows[0].v;await db.query("update public.voice_requests set status='succeeded',created_at=greatest(created_at-interval '2 minutes',date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo') where id=$1",[request]);return value}
  const access=async id=>(await db.query('select public.speakrecall_voice_access($1) v',[id])).rows[0].v
  assert.deepEqual(await access(free),{enabled:true,daily_limit:10,daily_recordings:5,used_today:0})
  for(let i=0;i<10;i++){assert.equal((await voice(free)).allowed,true,String(i))}
  assert.equal((await access(free)).used_today,10)
  assert.equal((await voice(free)).error,'voice_quota')
  // Recordings sent to the server have their own, smaller limit. On-device recognition does not use it.
  for(let i=0;i<5;i++)assert.equal((await voice(free,'transcribe')).allowed,true)
  assert.equal((await voice(free,'transcribe')).error,'voice_recording_quota')
  // A failed call is returned, and yesterday does not count.
  await db.query("update public.voice_requests set status='failed' where id=(select id from public.voice_requests where user_id=$1 and operation='evaluate' limit 1)",[free])
  assert.equal((await voice(free)).allowed,true);assert.equal((await voice(free)).error,'voice_quota')
  await db.query("update public.voice_requests set created_at=created_at-interval '1 day' where user_id=$1",[free])
  assert.equal((await access(free)).used_today,0);assert.equal((await voice(free)).allowed,true)
  assert.deepEqual([(await access(pro)).daily_limit,(await access(pro)).daily_recordings],[50,20])
  const tight=async id=>(await db.query('select public.speakrecall_begin_voice($1,$2,$3,$4,$5,$6) v',[id,randomUUID(),'evaluate',hash,1100,1100])).rows[0].v
  assert.equal((await tight(free)).error,'voice_budget');assert.equal((await tight(pro)).allowed,true)
  assert.deepEqual(await access(randomUUID()),{enabled:false})
  assert.equal((await voice(randomUUID())).error,'voice_pro_required')
  await asUser(free);await assert.rejects(db.query('select public.speakrecall_voice_access($1)',[free]),/permission denied/)
 }finally{await db.close()}
})
