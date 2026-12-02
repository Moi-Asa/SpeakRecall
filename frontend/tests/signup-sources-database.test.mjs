import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
test('signup sources: only new accounts, once, for the signed-in user only, reported by campaign',async()=>{
 const db=new PGlite(),fresh=randomUUID(),old=randomUUID(),buyer=randomUUID()
 const load=file=>readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8').then(sql=>db.exec(sql.trimStart()))
 try{
  // auth.users carries created_at in Supabase.
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,created_at timestamptz not null default now());create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated")
  for(const file of ['20261103_asa26.sql','20261103_asa14.sql','20261103_asa16.sql','20261105_asa57.sql','20261105_asa60.sql','20261109_asa65.sql','20261109_asa66.sql','20261110_asa71.sql','20261114_asa82.sql','20261114_conversation_capture.sql','20261114_capture_preferences.sql','20261114_mcp_materials.sql','20261124_claude_connector.sql'])await load(file)
  await db.query('insert into auth.users(id) values($1),($2)',[fresh,buyer])
  await db.query("insert into auth.users(id,created_at) values($1,now()-interval '30 days')",[old])
  for(const file of ['20261126_public_limits.sql','20261127_service_usage.sql','20261128_plan_limits.sql','20261201_ai_cost_ledger.sql','20261202_app_store_subscriptions.sql','20261204_signup_sources.sql','20261204_signup_sources.sql'])await load(file)
  const record=async(id,source='x',campaign='launch',seen=new Date().toISOString())=>{
   await db.exec("reset role;set role authenticated;select set_config('request.jwt.claim.sub','"+id+"',false)")
   try{return (await db.query('select public.speakrecall_record_signup_source($1,$2,$3,$4,$5,$6,$7,$8) v',[source,'social',campaign,null,null,null,'/',seen])).rows[0].v}
   finally{await db.exec('reset role')}
  }
  assert.equal(await record(fresh,'x'),'recorded')
  // First touch wins: a second visit does not replace it.
  assert.equal(await record(fresh,'note'),'already_recorded')
  // An account that existed before cannot be attributed to a campaign.
  assert.equal(await record(old),'existing_account')
  assert.equal(await record(buyer,'note','spring'),'recorded')
  // Nothing to record without any value.
  await db.exec("reset role;set role authenticated;select set_config('request.jwt.claim.sub','"+buyer+"',false)")
  assert.equal((await db.query('select public.speakrecall_record_signup_source(null,null,null,null,null,null,$1,null) v',['/'])).rows[0].v,'empty')
  // The table itself stays closed to the app.
  await assert.rejects(db.query('select * from public.signup_sources'),/permission denied/)
  await assert.rejects(db.query('select * from public.speakrecall_signup_source_report()'),/permission denied/)
  await db.exec("reset role;set role anon")
  await assert.rejects(db.query('select public.speakrecall_record_signup_source($1,$2,$3,$4,$5,$6,$7,$8)',['x',null,null,null,null,null,null,null]),/permission denied/)
  await db.exec('reset role')
  // A far-away first visit date is not trusted.
  const seen=(await db.query('select first_seen_at from public.signup_sources where user_id=$1',[fresh])).rows[0].first_seen_at
  assert.ok(seen instanceof Date)
  // Report by campaign, with purchases.
  await db.exec('set role service_role')
  await db.query("select public.speakrecall_apply_app_store($1,'9000','9001','com.moiasa.speakrecall.pro.monthly','Sandbox','active',now()+interval '1 month',true,now())",[buyer])
  const rows=(await db.query('select * from public.speakrecall_signup_source_report()')).rows
  const spring=rows.find(r=>r.campaign==='spring'),launch=rows.find(r=>r.campaign==='launch')
  assert.deepEqual([spring.source,Number(spring.signups),Number(spring.purchased),Number(spring.pro_now)],['note',1,1,1])
  assert.deepEqual([launch.source,Number(launch.signups),Number(launch.purchased)],['x',1,0])
  // Deleting the account deletes its source.
  await db.exec('reset role');await db.query('delete from auth.users where id=$1',[fresh])
  assert.equal((await db.query('select count(*)::int n from public.signup_sources')).rows[0].n,1)
 }finally{await db.close()}
})
