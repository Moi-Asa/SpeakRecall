import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
test('App Store subscriptions: Pro while active, Free after expiry or refund, manual Pro kept, owner kept, stale ignored',async()=>{
 const db=new PGlite(),buyer=randomUUID(),other=randomUUID(),admin=randomUUID()
 const load=file=>readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8').then(sql=>db.exec(sql.trimStart()))
 try{
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated")
  for(const file of ['20261103_asa26.sql','20261103_asa14.sql','20261103_asa16.sql','20261105_asa57.sql','20261105_asa60.sql','20261109_asa65.sql','20261109_asa66.sql','20261110_asa71.sql','20261114_asa82.sql','20261114_conversation_capture.sql','20261114_capture_preferences.sql','20261114_mcp_materials.sql','20261124_claude_connector.sql'])await load(file)
  for(const id of [buyer,other,admin])await db.query('insert into auth.users values($1)',[id])
  await db.query("update public.profiles set plan='pro' where user_id=$1",[admin])
  for(const file of ['20261126_public_limits.sql','20261127_service_usage.sql','20261128_plan_limits.sql','20261201_ai_cost_ledger.sql','20261202_app_store_subscriptions.sql','20261202_app_store_subscriptions.sql'])await load(file)
  await db.exec('reset role;set role service_role')
  const plan=async id=>(await db.query('select plan,manual_pro from public.profiles where user_id=$1',[id])).rows[0]
  const apply=async(user,status,{original='1000',transaction=randomUUID().slice(0,20),expires='+1 month',signed=new Date().toISOString()}={})=>
   (await db.query("select public.speakrecall_apply_app_store($1,$2,$3,'com.moiasa.speakrecall.pro.monthly','Sandbox',$4,now()+$5::interval,true,$6) v",[user,original,transaction,status,expires,signed])).rows[0].v
  const at=minutes=>new Date(Date.now()+minutes*60000).toISOString()

  // Pro made by hand before this migration stays, and is marked so.
  assert.deepEqual(await plan(admin),{plan:'pro',manual_pro:true})
  assert.deepEqual(await plan(buyer),{plan:'free',manual_pro:false})

  // A purchase makes the buyer Pro.
  assert.equal((await apply(buyer,'active',{signed:at(0)})).plan,'pro')
  // The same subscription cannot be taken over by another account.
  assert.equal((await apply(other,'active',{signed:at(1)})).error,'owned_by_other')
  assert.equal((await plan(other)).plan,'free')
  // A notification without an account token still reaches the owner.
  assert.equal((await apply(null,'active',{signed:at(2)})).user,buyer)
  // An older message does not undo a newer one.
  assert.equal((await apply(buyer,'expired',{signed:at(-5)})).plan,'pro')
  // Grace period keeps Pro; billing retry does not.
  assert.equal((await apply(buyer,'grace',{signed:at(3),expires:'+3 days'})).plan,'pro')
  assert.equal((await apply(buyer,'billing_retry',{signed:at(4),expires:'-1 day'})).plan,'free')
  assert.equal((await apply(buyer,'active',{signed:at(5)})).plan,'pro')
  // A refund ends Pro.
  assert.equal((await apply(buyer,'revoked',{signed:at(6)})).plan,'free')
  assert.equal((await apply(buyer,'active',{signed:at(7)})).plan,'pro')

  // A period that ends without any message is closed by the regular sweep; manual Pro is not touched.
  await db.query("update public.app_store_subscriptions set expires_at=now()-interval '1 minute'")
  assert.equal((await db.query('select public.speakrecall_expire_store_plans() n')).rows[0].n,1)
  assert.equal((await plan(buyer)).plan,'free')
  assert.equal((await plan(admin)).plan,'pro')
  // An admin with a store subscription that expires stays Pro.
  await apply(admin,'expired',{original:'2000',signed:at(8),expires:'-1 day'})
  assert.equal((await plan(admin)).plan,'pro')

  // The app sees its own status.
  const status=(await db.query('select public.speakrecall_store_status($1) v',[buyer])).rows[0].v
  assert.equal(status.plan,'free');assert.equal(status.subscription.product_id,'com.moiasa.speakrecall.pro.monthly')
  assert.equal((await apply(buyer,'paused',{signed:at(9)})).error,'invalid_request')
  assert.equal((await apply(randomUUID(),'active',{original:'3000'})).error,'unknown_user')

  // Deleting the account keeps the store record without the person.
  await db.exec('reset role');await db.query('delete from auth.users where id=$1',[buyer]);await db.exec('set role service_role')
  assert.equal((await db.query("select user_id from public.app_store_subscriptions where original_transaction_id='1000'")).rows[0].user_id,null)

  for(const role of ['authenticated','anon']){
   await db.exec('reset role;set role '+role)
   await assert.rejects(db.query('select * from public.app_store_subscriptions'),/permission denied/)
   await assert.rejects(db.query('select public.speakrecall_store_status($1)',[other]),/permission denied/)
  }
 }finally{await db.close()}
})
