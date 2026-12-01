import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
const FREE_BUDGET=30_000_000,FREE_ALERT=20_000_000
test('AI cost ledger: plan from the server, free budget stops only Free, reservations settle once and alert once',async()=>{
 const db=new PGlite(),free=randomUUID(),pro=randomUUID(),other=randomUUID()
 const load=file=>readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8').then(sql=>db.exec(sql.trimStart()))
 try{
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated")
  for(const file of ['20261103_asa26.sql','20261103_asa14.sql','20261103_asa16.sql','20261105_asa57.sql','20261105_asa60.sql','20261109_asa65.sql','20261109_asa66.sql','20261110_asa71.sql','20261114_asa82.sql','20261114_conversation_capture.sql','20261114_capture_preferences.sql','20261114_mcp_materials.sql','20261124_claude_connector.sql'])await load(file)
  for(const id of [free,pro,other])await db.query('insert into auth.users values($1)',[id])
  await db.query("update public.profiles set plan='pro' where user_id=$1",[pro])
  for(const file of ['20261126_public_limits.sql','20261127_service_usage.sql','20261128_plan_limits.sql','20261201_ai_cost_ledger.sql','20261201_ai_cost_ledger.sql'])await load(file)
  await db.exec('reset role;set role service_role')
  const reserve=async(user,amount,request=randomUUID(),pro_budget=0)=>({request,...(await db.query('select public.speakrecall_reserve_ai_cost($1,$2,$3,$4,$5,$6,$7) v',[request,user,'materials','gpt-6.1-terra',amount,FREE_BUDGET,pro_budget])).rows[0].v})
  const settle=async(request,cost,success=true)=>(await db.query('select public.speakrecall_settle_ai_cost($1,$2,$3,$4,$5,$6,$7) v',[request,success,cost,JSON.stringify({usage_known:cost!==null,input_tokens:10,cached_tokens:2,output_tokens:5}),success?null:'provider_busy',FREE_ALERT,0])).rows[0].v
  const usage=async plan=>(await db.query('select reserved_microusd r,spent_microusd s from public.ai_cost_usage where plan=$1',[plan])).rows[0]

  // The plan comes from profiles, never from the caller.
  const a=await reserve(free,1000);assert.equal(a.plan,'free');assert.equal(a.allowed,true)
  const b=await reserve(pro,1000);assert.equal(b.plan,'pro')
  const demo=await reserve(null,1000);assert.equal(demo.plan,'free')
  assert.equal((await reserve(randomUUID(),1000)).error,'unknown_user')
  assert.equal((await reserve(free,1000,a.request)).error,'ai_request_used')
  assert.equal((await reserve(free,0)).error,'invalid_request')

  // Settling moves the reservation to spent; unknown usage counts the whole reservation; a second settle does nothing.
  assert.equal((await settle(a.request,400)).settled,true)
  assert.equal((await settle(a.request,400)).settled,false)
  await settle(demo.request,null,false)
  assert.deepEqual({...await usage('free')},{r:0,s:1400})
  const row=(await db.query('select status,estimated_microusd,cached_tokens,user_id from public.ai_cost_ledger where request_id=$1',[a.request])).rows[0]
  assert.deepEqual([row.status,row.estimated_microusd,row.cached_tokens,row.user_id],['succeeded',400,2,free])

  // Free stops at the budget while Pro continues.
  // One request may reserve at most 5 USD.
  assert.equal((await reserve(free,5_000_001)).error,'invalid_request')
  const big=await reserve(free,4_000_000);assert.equal(big.allowed,true)
  await settle(big.request,null)
  await db.query("update public.ai_cost_usage set spent_microusd=$1 where plan='free'",[FREE_BUDGET-2000])
  assert.equal((await reserve(other,2001)).error,'free_ai_budget')
  assert.equal((await reserve(pro,5_000_000)).allowed,true)
  // A Pro budget can be set later.
  assert.equal((await reserve(pro,1000,randomUUID(),1000)).error,'pro_ai_budget')

  // Concurrent reservations never overspend: only one of two fits.
  const both=await Promise.all([reserve(other,1500),reserve(other,1500)])
  assert.equal(both.filter(x=>x.allowed).length,1)

  // The alert is recorded once a month.
  const alerts=async()=>(await db.query("select count(*)::int n from public.ai_budget_alerts where plan='free'")).rows[0].n
  assert.equal(await alerts(),0)
  const ok=both.find(x=>x.allowed);assert.equal((await settle(ok.request,10)).alert,true);assert.equal(await alerts(),1)
  const again=await reserve(pro,10);await db.query("update public.ai_cost_ledger set plan='free' where request_id=$1",[again.request])
  assert.equal((await settle(again.request,0)).alert,false);assert.equal(await alerts(),1)

  // A reservation left open by a crash expires as spent and frees the reservation.
  const open=await reserve(pro,700)
  await db.query("update public.ai_cost_ledger set created_at=now()-interval '11 minutes' where request_id=$1",[open.request])
  await reserve(pro,1)
  assert.equal((await db.query('select status from public.ai_cost_ledger where request_id=$1',[open.request])).rows[0].status,'expired')

  // Deleting a user keeps the anonymous cost record.
  await db.exec('reset role');await db.query('delete from auth.users where id=$1',[free]);await db.exec('set role service_role')
  assert.equal((await db.query('select user_id from public.ai_cost_ledger where request_id=$1',[a.request])).rows[0].user_id,null)

  // The report sums by plan, feature and model.
  const report=(await db.query('select public.speakrecall_ai_cost_report() v')).rows[0].v
  assert.ok(report.plans.free.spent_usd>29);assert.ok(report.by_feature.materials>0);assert.ok(report.by_model['gpt-6.1-terra']>0)
  assert.equal(report.alerts.length,1)

  // The app's own roles cannot read or call any of it.
  for(const role of ['authenticated','anon']){
   await db.exec('reset role;set role '+role)
   await assert.rejects(db.query('select * from public.ai_cost_ledger'),/permission denied/)
   await assert.rejects(db.query('select public.speakrecall_ai_cost_report()'),/permission denied/)
   await assert.rejects(db.query('select public.speakrecall_reserve_ai_cost($1,$2,$3,$4,$5,$6,$7)',[randomUUID(),free,'x','y',1,FREE_BUDGET,0]),/permission denied/)
  }
 }finally{await db.close()}
})
