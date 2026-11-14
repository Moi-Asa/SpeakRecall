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
})
beforeEach(async()=>{await db.exec('reset role;truncate public.mcp_authorizations,public.mcp_tokens,public.mcp_receipts,public.cards cascade;set role service_role')})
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
