import {test,before,after,beforeEach} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
let db
const a=randomUUID(),b=randomUUID(),resource='https://speakrecall-api.onrender.com/mcp',challenge='v'.repeat(43)
const sql=()=>readFile(new URL('../../supabase/migrations/20261114_asa82.sql',import.meta.url),'utf8')
const rpc=async(name,args,marks)=>(await db.query(`select public.speakrecall_mcp_${name}(${marks??args.map((_,i)=>'$'+(i+1)).join(',')}) v`,args)).rows[0].v
async function grant(user=a,code='a'.repeat(64),token='b'.repeat(64)){
 const id=randomUUID()
 assert.equal((await rpc('begin',[id,challenge,'state',resource])).status,'pending')
 assert.equal((await rpc('decide',[id,user,true,code])).status,'approved')
 assert.equal((await rpc('exchange',[code,challenge,resource,token])).status,'issued')
 return token
}
const save=(token,payload={english:'I ended up not going.',japanese:'結局行かなかった。'})=>rpc('save',[token,resource,JSON.stringify(payload)],'$1,$2,$3::jsonb')
before(async()=>{
 db=new PGlite()
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;insert into auth.users values('${a}'),('${b}');`)
 for(const file of ['20261103_asa26.sql','20261103_asa14.sql','20261103_asa16.sql','20261105_asa57.sql','20261105_asa60.sql','20261109_asa65.sql','20261109_asa66.sql'])await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'))
 await db.exec(await sql());await db.exec(await sql())
 await db.exec(await readFile(new URL('../../supabase/migrations/20261114_conversation_capture.sql',import.meta.url),'utf8'))
 await db.exec(await readFile(new URL('../../supabase/migrations/20261114_capture_preferences.sql',import.meta.url),'utf8'))
})
beforeEach(async()=>{await db.exec('reset role;truncate public.mcp_authorizations,public.mcp_tokens,public.mcp_receipts,public.cards cascade;update public.profiles set conversation_capture_enabled=false,conversation_capture_changed_at=null;set role service_role')})
after(async()=>{await db.close()})
test('OAuth codes require PKCE and resource, expire, and can only be exchanged once',async()=>{
 const id=randomUUID(),code='a'.repeat(64),token='b'.repeat(64)
 await rpc('begin',[id,challenge,'state',resource]);await rpc('decide',[id,a,true,code])
 assert.equal((await rpc('exchange',[code,'wrong',resource,token])).status,'invalid_grant')
 assert.equal((await rpc('exchange',[code,challenge,'https://other.example/mcp',token])).status,'invalid_grant')
 assert.equal((await rpc('exchange',[code,challenge,resource,token])).status,'issued')
 assert.equal((await rpc('exchange',[code,challenge,resource,'c'.repeat(64)])).status,'invalid_grant')
 assert.equal((await rpc('owner',[token,resource])).user_id,a)
 assert.deepEqual(await rpc('owner',[token,'https://other.example/mcp']),{})
 await db.query("update public.mcp_tokens set expires_at=now()-interval '1 second'")
 assert.equal((await save(token)).status,'unauthorized')
 assert.deepEqual(await rpc('owner',[token,resource]),{})
})
test('pending consent cannot mint tokens, deny is final and repeated consent is rejected',async()=>{
 const id=randomUUID();await rpc('begin',[id,challenge,'state',resource])
 assert.equal((await rpc('exchange',['a'.repeat(64),challenge,resource,'b'.repeat(64)])).status,'invalid_grant')
 assert.equal((await rpc('decide',[id,a,false,'a'.repeat(64)])).status,'denied')
 assert.equal((await rpc('decide',[id,b,true,'a'.repeat(64)])).status,'expired')
 assert.equal((await rpc('details',[id])).status,'expired')
})
test('save commits one owned manual card with server attribution and deduplicates resend',async()=>{
 const token=await grant(),result=await save(token)
 assert.equal(result.status,'saved')
 assert.deepEqual(await save(token),{status:'duplicate',card_id:result.card_id})
 assert.equal((await save(token,{english:' I  ended up not going. ',japanese:'結局行かなかった。',context:'different context'})).status,'duplicate')
 const cards=(await db.query('select * from public.cards')).rows
 assert.equal(cards.length,1);assert.equal(cards[0].user_id,a)
 assert.equal(cards[0].source,'manual');assert.equal(cards[0].import_source,'chatgpt');assert.equal(cards[0].materials,null)
 assert.equal((await db.query('select count(*)::int n from public.ai_jobs')).rows[0].n,0)
 const other=await grant(b,'c'.repeat(64),'d'.repeat(64))
 assert.equal((await save(other)).status,'saved')
 assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,2)
 await db.query('delete from public.cards where id=$1',[result.card_id])
 assert.equal((await save(token)).status,'previously_deleted')
})
test('token revocation takes effect and invalid owner/payload does not save',async()=>{
 const token=await grant()
 for(const payload of [{english:'x',japanese:'y',user_id:b},{english:'',japanese:'y'},{english:'x',japanese:3},[],null,{english:'x',japanese:'y',reason:'z'.repeat(201)}])assert.equal((await save(token,payload)).status,'invalid_input')
 await rpc('revoke',[a])
 assert.deepEqual(await rpc('owner',[token,resource]),{})
 assert.equal((await save(token)).status,'unauthorized')
 assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,0)
})
test('anonymous/browser users cannot read or execute OAuth storage/RPCs',async()=>{
 for(const role of ['anon','authenticated']){
  await db.exec('reset role;set role '+role)
  for(const table of ['mcp_authorizations','mcp_tokens','mcp_receipts'])await assert.rejects(db.query('select * from public.'+table),/permission denied/)
  await assert.rejects(rpc('owner',['a'.repeat(64),resource]),/permission denied/)
  await assert.rejects(save('a'.repeat(64)),/permission denied/)
 }
})
test('migration is repeatable and retains saved cards/tokens',async()=>{
 const token=await grant(),result=await save(token)
 await db.exec('reset role');await db.exec(await sql());await db.exec('set role service_role')
 assert.equal((await save(token)).card_id,result.card_id)
})
test('expired consent cannot be approved or exchanged and begin has a durable shared cap',async()=>{
 const id=randomUUID();await rpc('begin',[id,challenge,'state',resource])
 await db.exec("update public.mcp_authorizations set expires_at=now()-interval '1 second'")
 assert.equal((await rpc('decide',[id,a,true,'a'.repeat(64)])).status,'expired')
 for(let i=0;i<30;i++)assert.equal((await rpc('begin',[randomUUID(),challenge,'state',resource])).status,'pending')
 assert.equal((await rpc('begin',[randomUUID(),challenge,'state',resource])).status,'rate_limited')
})
test('daily cap counts committed cards, allows safe duplicates, and isolates other users',async()=>{
 const token=await grant()
 for(let i=0;i<100;i++)assert.equal((await save(token,{english:'Phrase '+i,japanese:'表現'+i})).status,'saved')
 assert.equal((await save(token,{english:'Phrase 0',japanese:'表現0'})).status,'duplicate')
 assert.equal((await save(token)).status,'daily_limit')
 const other=await grant(b,'c'.repeat(64),'d'.repeat(64))
 assert.equal((await save(other)).status,'saved')
})

const captured=(n=0)=>({english:'I went there yesterday '+n+'.',japanese:'昨日そこへ行った'+n+'。',reason:'actual_correction',user_expression:'I go there yesterday.',learning_point:'過去形wentを使う。'})
const capture=(token,items)=>rpc('save_conversation',[token,resource,JSON.stringify(items)],'$1,$2,$3::jsonb')
test('conversation capture commits up to three, records bounded evidence, and retries without new cards',async()=>{
 const token=await grant(),items=[captured(0),captured(1),captured(2)]
 const result=await capture(token,items)
 assert.equal(result.status,'completed');assert.equal(result.saved,3);assert.equal(result.duplicates,0)
 const retry=await capture(token,items)
 assert.equal(retry.saved,0);assert.equal(retry.duplicates,3)
 assert.deepEqual(result.items.map(x=>x.card_id),retry.items.map(x=>x.card_id))
 const cards=(await db.query('select * from public.cards')).rows
 assert.equal(cards.length,3);assert.ok(cards.every(c=>c.user_id===a&&c.import_source==='chatgpt'&&c.import_metadata.capture_mode==='conversation_end'))
 assert.equal(cards[0].import_metadata.user_expression,'I go there yesterday.')
 assert.deepEqual(await capture(token,[]),{status:'completed',saved:0,duplicates:0,items:[]})
})
test('conversation capture validates every candidate before saving and does not mislabel unchanged English',async()=>{
 const token=await grant()
 for(const items of [[captured(),{...captured(1),user_id:b}],[captured(),{...captured(1),reason:'unknown'}],
 [captured(),{...captured(1),user_expression:'x'.repeat(301)}],[captured(),{...captured(1),user_expression:captured(1).english}],
 [captured(),captured()],[0],null,[captured(0),captured(1),captured(2),captured(3)]]){
  assert.equal((await capture(token,items)).status,'invalid_input')
  assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,0)
 }
})
test('a later quota failure rolls the entire new capture back; prior saved cards are preserved',async()=>{
 const token=await grant()
 for(let i=0;i<99;i++)await save(token,{english:'Existing '+i,japanese:'既存'+i})
 const result=await capture(token,[captured(0),captured(1)])
 assert.equal(result.status,'daily_limit');assert.equal(result.saved,0)
 assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,99)
 assert.equal((await db.query('select count(*)::int n from public.mcp_receipts')).rows[0].n,99)
 assert.equal((await capture(token,[captured(0)])).saved,1)
})
test('capture respects token owner, revocation, public-role ACL and repeatable migration',async()=>{
 const token=await grant(),other=await grant(b,'c'.repeat(64),'d'.repeat(64))
 await capture(token,[captured()]);await capture(other,[captured()])
 assert.equal((await db.query('select count(distinct user_id)::int n from public.cards')).rows[0].n,2)
 await rpc('revoke',[a]);assert.equal((await capture(token,[captured(1)])).status,'unauthorized')
 for(const role of ['anon','authenticated']){
  await db.exec('reset role;set role '+role)
  await assert.rejects(capture(other,[captured(1)]),/permission denied/)
 }
 await db.exec('reset role')
 await db.exec(await readFile(new URL('../../supabase/migrations/20261114_conversation_capture.sql',import.meta.url),'utf8'))
 await db.exec(await readFile(new URL('../../supabase/migrations/20261114_capture_preferences.sql',import.meta.url),'utf8'))
 await db.exec('set role service_role')
 assert.equal((await capture(other,[captured()])).duplicates,1)
})

const authorizedCapture=(token,items,authorization='saved_preference')=>rpc('save_conversation_authorized',[token,resource,JSON.stringify(items),authorization],'$1,$2,$3::jsonb,$4')
test('saved preference defaults OFF, is isolated, persists, and is rechecked on every automatic save',async()=>{
 const token=await grant(),other=await grant(b,'c'.repeat(64),'d'.repeat(64))
 assert.equal((await rpc('capture_preferences',[a])).enabled,false)
 assert.equal((await authorizedCapture(token,[captured()])).status,'capture_disabled')
 assert.equal((await rpc('set_capture_preferences',[a,true])).enabled,true)
 assert.equal((await rpc('capture_preferences',[b])).enabled,false)
 assert.equal((await authorizedCapture(token,[captured()])).saved,1)
 assert.equal((await authorizedCapture(other,[captured()])).status,'capture_disabled')
 await rpc('set_capture_preferences',[a,false])
 assert.equal((await authorizedCapture(token,[captured(1)])).status,'capture_disabled')
 assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,1)
 // OFF controls automation; an explicit user request is still supported.
 assert.equal((await authorizedCapture(token,[captured(1)],'explicit_request')).saved,1)
 assert.equal((await authorizedCapture(token,[captured(2)],'unknown')).status,'invalid_input')
})
test('preference migrations retain ON and browser/MCP credentials cannot change DB settings directly',async()=>{
 await rpc('set_capture_preferences',[a,true])
 await db.exec('reset role')
 await db.exec(await readFile(new URL('../../supabase/migrations/20261114_capture_preferences.sql',import.meta.url),'utf8'))
 await db.exec('set role service_role')
 assert.equal((await rpc('capture_preferences',[a])).enabled,true)
 for(const role of ['anon','authenticated']){
  await db.exec('reset role;set role '+role)
  await assert.rejects(rpc('set_capture_preferences',[b,true]),/permission denied/)
  await assert.rejects(db.query('update public.profiles set conversation_capture_enabled=true'),/permission denied/)
 }
})

async function activateMaterials(){
 await db.exec('reset role')
 const migration=await readFile(new URL('../../supabase/migrations/20261114_mcp_materials.sql',import.meta.url),'utf8')
 await db.exec(migration);await db.exec(migration)
 await db.exec('update public.ai_usage set cards_used=0;set role service_role')
}
test('new ChatGPT saves queue the existing worker exactly once and preserve confirmed English',async()=>{
 await activateMaterials()
 const token=await grant(),saved=await save(token)
 assert.equal(saved.generation_status,'pending')
 const card=(await db.query('select * from public.cards where id=$1',[saved.card_id])).rows[0]
 assert.equal(card.source,'ai');assert.equal(card.material_status,'pending');assert.equal(card.english,'I ended up not going.')
 const job=(await db.query('select * from public.material_jobs where card_id=$1',[card.id])).rows[0]
 assert.deepEqual(job.payload,{english:card.english,japanese:card.japanese,context:''})
 assert.equal(job.user_id,a)
 assert.equal((await save(token)).status,'duplicate')
 assert.equal((await db.query('select count(*)::int n from public.material_jobs where card_id=$1',[card.id])).rows[0].n,1)
 assert.equal((await db.query('select cards_used from public.ai_usage where user_id=$1',[a])).rows[0].cards_used,1)
 const claimed=(await db.query("select public.speakrecall_claim_material('model','prompt') v")).rows[0].v
 assert.equal(claimed.card_id,card.id)
 await db.query("select public.speakrecall_finish_material($1,$2,null,'generation_failed',false,'{}'::jsonb)",[claimed.id,claimed.lease_token])
 const failed=(await db.query('select * from public.cards where id=$1',[card.id])).rows[0]
 assert.equal(failed.material_status,'failed');assert.equal(failed.english,card.english);assert.equal(failed.japanese,card.japanese)
})
test('conversation capture creates three owned jobs and repeated capture does not consume quota again',async()=>{
 await activateMaterials()
 const token=await grant();await rpc('set_capture_preferences',[a,true])
 const result=await authorizedCapture(token,[captured(20),captured(21),captured(22)])
 assert.equal(result.saved,3);assert.ok(result.items.every(i=>i.generation_status==='pending'))
 assert.equal((await authorizedCapture(token,[captured(20),captured(21),captured(22)])).duplicates,3)
 assert.equal((await db.query('select count(*)::int n from public.material_jobs where user_id=$1',[a])).rows[0].n,3)
 assert.equal((await db.query('select cards_used from public.ai_usage where user_id=$1',[a])).rows[0].cards_used,3)
 assert.equal((await db.query('select count(*)::int n from public.material_jobs where user_id=$1',[b])).rows[0].n,0)
})
test('monthly quota retains original cards without charging or queueing and does not block other users',async()=>{
 await activateMaterials()
 const token=await grant()
 await db.exec('reset role')
 await db.query('insert into public.ai_usage(user_id,month,cards_used) values($1,public.speakrecall_month(),30) on conflict(user_id,month) do update set cards_used=30',[a])
 await db.exec('set role service_role')
 const result=await save(token)
 assert.equal(result.status,'saved');assert.equal(result.generation_status,'monthly_quota')
 const card=(await db.query('select * from public.cards where id=$1',[result.card_id])).rows[0]
 assert.equal(card.source,'manual');assert.equal(card.materials,null)
 assert.equal((await db.query('select count(*)::int n from public.material_jobs')).rows[0].n,0)
 const other=await grant(b,'c'.repeat(64),'d'.repeat(64))
 assert.equal((await save(other)).generation_status,'pending')
 for(const role of ['anon','authenticated']){
  await db.exec('reset role;set role '+role)
  await assert.rejects(db.query('select public.speakrecall_mcp_queue_material($1,$2)',[card.id,a]),/permission denied/)
 }
})
test('a queue failure rolls back its quota/job changes but preserves the imported phrase',async()=>{
 await activateMaterials();const token=await grant()
 await db.exec(`reset role;create function public.fixture_queue_failure() returns trigger language plpgsql as $$begin raise exception 'fixture';end $$;create trigger fixture_queue_failure before insert on public.material_jobs for each row execute function public.fixture_queue_failure();set role service_role`)
 try{
  const result=await save(token)
  assert.equal(result.status,'saved');assert.equal(result.generation_status,'unavailable')
  assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,1)
  assert.equal((await db.query('select count(*)::int n from public.material_jobs')).rows[0].n,0)
  assert.equal((await db.query('select cards_used from public.ai_usage where user_id=$1',[a])).rows[0]?.cards_used??0,0)
 }finally{await db.exec('reset role;drop trigger fixture_queue_failure on public.material_jobs;drop function public.fixture_queue_failure();set role service_role')}
})

test('worker completion attaches applications/conversations without changing the imported phrase',async()=>{
 await activateMaterials();const token=await grant(),saved=await save(token)
 const job=(await db.query("select public.speakrecall_claim_material('model','prompt') v")).rows[0].v
 const materials={english:'I ended up not going.',practiceType:'pattern',targetExpression:'end up + -ing',variations:Array.from({length:5},(_,i)=>({prompt:'応用'+i,reference:'Example '+i})),conversations:[{prompt:'会話1'},{prompt:'会話2'}]}
 await db.query('select public.speakrecall_finish_material($1,$2,$3::jsonb,null,false,$4::jsonb)',[job.id,job.lease_token,JSON.stringify(materials),'{}'])
 const card=(await db.query('select * from public.cards where id=$1',[saved.card_id])).rows[0]
 assert.equal(card.material_status,'ready');assert.equal(card.english,materials.english)
 assert.equal(card.materials.variations.length,5);assert.equal(card.materials.conversations.length,2)
})
// Keep last: it applies the Claude migration to the shared database.
test('Claude grants stay separate from ChatGPT, keep old grants and mark the import source',async()=>{
 await db.exec('reset role')
 await db.exec(await readFile(new URL('../../supabase/migrations/20261114_mcp_materials.sql',import.meta.url),'utf8'))
 await db.exec('set role service_role')
 const old=await grant(a,'1'.repeat(64),'2'.repeat(64))
 await db.exec('reset role')
 const migration=await readFile(new URL('../../supabase/migrations/20261124_claude_connector.sql',import.meta.url),'utf8')
 await db.exec(migration);await db.exec(migration)
 await db.exec('set role service_role')
 assert.equal((await save(old,{english:'Old grant still saves.',japanese:'既存の接続で保存できる。'})).status,'saved')
 const begin=async client=>{const id=randomUUID();assert.equal((await rpc('begin_client',[id,challenge,'state',resource,client])).status,'pending');return id}
 const id=await begin('claude')
 assert.deepEqual(await rpc('details',[id]),{status:'pending',client:'claude'})
 assert.deepEqual(await rpc('decide',[id,a,true,'3'.repeat(64)]),{status:'approved',state:'state',client:'claude'})
 assert.deepEqual(await rpc('details',[id]),{status:'expired'})
 // ChatGPT cannot redeem Claude's code, and the failed attempt does not consume it.
 assert.equal((await rpc('exchange',['3'.repeat(64),challenge,resource,'4'.repeat(64)])).status,'invalid_grant')
 assert.equal((await rpc('exchange_client',['3'.repeat(64),challenge,resource,'4'.repeat(64),null])).status,'invalid_grant')
 assert.equal((await rpc('exchange_client',['3'.repeat(64),challenge,resource,'4'.repeat(64),'claude'])).status,'issued')
 assert.equal((await rpc('exchange_client',['3'.repeat(64),challenge,resource,'5'.repeat(64),'claude'])).status,'invalid_grant')
 const chat=randomUUID();await rpc('begin',[chat,challenge,'state',resource])
 assert.equal((await rpc('decide',[chat,a,true,'6'.repeat(64)])).client,'chatgpt')
 assert.equal((await rpc('exchange_client',['6'.repeat(64),challenge,resource,'7'.repeat(64),'claude'])).status,'invalid_grant')
 assert.equal((await rpc('exchange',['6'.repeat(64),challenge,resource,'7'.repeat(64)])).status,'issued')
 await assert.rejects(rpc('begin_client',[randomUUID(),challenge,'state',resource,'other']))
 const result=await save('4'.repeat(64),{english:'Saved from Claude.',japanese:'Claudeから保存した。'})
 assert.equal(result.status,'saved');assert.equal(result.generation_status,'pending')
 const sources=(await db.query('select english,import_source,source from public.cards order by english')).rows
 assert.deepEqual(sources,[{english:'Old grant still saves.',import_source:'chatgpt',source:'ai'},{english:'Saved from Claude.',import_source:'claude',source:'ai'}])
 // The same phrase from another client is still a duplicate, so it is charged once.
 assert.equal((await save('7'.repeat(64),{english:'Saved from Claude.',japanese:'Claudeから保存した。'})).status,'duplicate')
 await rpc('revoke',[a])
 for(const token of ['2','4','7'])assert.equal((await save(token.repeat(64),{english:'After revoke.',japanese:'解除後。'})).status,'unauthorized')
 for(const role of ['anon','authenticated']){
  await db.exec('reset role;set role '+role)
  await assert.rejects(rpc('begin_client',[randomUUID(),challenge,'state',resource,'claude']),/permission denied/)
  await assert.rejects(rpc('exchange_client',['8'.repeat(64),challenge,resource,'9'.repeat(64),'claude']),/permission denied/)
 }
 await db.exec('reset role;set role service_role')
})
