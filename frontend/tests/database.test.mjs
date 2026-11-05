import {test,before,after,beforeEach} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'
let db
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',card='33333333-3333-4333-8333-333333333333',job='44444444-4444-4444-8444-444444444444',req='55555555-5555-4555-8555-555555555555',event='66666666-6666-4666-8666-666666666666',hash='a'.repeat(64)
async function asUser(user){await db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${user}',false)`)}
async function reserve(user=a,j=job,r=req,stage='materials',h=hash){return db.query('select public.speakrecall_begin_ai($1,$2,$3,$4,$5) as value',[user,j,r,stage,h])}
before(async()=>{
 db=new PGlite()
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;insert into auth.users values('${a}'),('${b}');`)
 await db.exec((await readFile(new URL('../../supabase/migrations/20261103_asa26.sql',import.meta.url),'utf8')).trimStart())
 await db.exec((await readFile(new URL('../../supabase/migrations/20261103_asa14.sql',import.meta.url),'utf8')).trimStart())
 await db.exec((await readFile(new URL('../../supabase/migrations/20261103_asa16.sql',import.meta.url),'utf8')).trimStart())
 await db.exec((await readFile(new URL('../../supabase/migrations/20261105_asa57.sql',import.meta.url),'utf8')).trimStart())
 await db.exec((await readFile(new URL('../../supabase/migrations/20261105_asa60.sql',import.meta.url),'utf8')).trimStart())
})
beforeEach(async()=>{await db.exec('reset role;update public.alpha_config set private_enabled=false;update public.profiles set alpha_access=false;truncate public.deletion_requests,public.cards,public.review_history,public.ai_requests,public.ai_jobs,public.ai_usage cascade')})
after(async()=>{await db.close()})

test('ASA45 audit SQL is read-only and private activation keeps existing cards',async()=>{
 await asUser(a);await db.query("insert into public.cards(id,japanese,english) values($1,'監査用','Answer.')",[card]);await db.exec('reset role')
 await db.exec(await readFile(new URL('../../supabase/audits/ASA45_READ_ONLY.sql',import.meta.url),'utf8'))
 assert.equal((await db.query('select private_enabled from public.alpha_config')).rows[0].private_enabled,false)
 const activate=(await readFile(new URL('../../supabase/audits/ASA45_ENABLE_PRIVATE.sql',import.meta.url),'utf8')).replaceAll('OWNER_UUID',a)
 await db.exec(activate)
 assert.equal((await db.query('select private_enabled from public.alpha_config')).rows[0].private_enabled,true)
 assert.equal((await db.query('select count(*)::int as n from public.cards')).rows[0].n,1)
 await asUser(a);assert.equal((await db.query('select * from public.cards')).rows.length,1)
})

test('ASA45 all sensitive tables enable RLS and anon has no direct data privileges',async()=>{
 const tables=['profiles','cards','review_history','practice_attempts','ai_usage','ai_jobs','ai_requests','alpha_config','deletion_requests']
 for(const table of tables){
  assert.equal((await db.query("select relrowsecurity from pg_class where oid=('public.'||$1)::regclass",[table])).rows[0].relrowsecurity,true)
  for(const privilege of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal((await db.query("select has_table_privilege('anon','public.'||$1,$2) as allowed",[table,privilege])).rows[0].allowed,false)
 }
 await asUser(a)
 for(const table of ['profiles','ai_usage','ai_jobs','ai_requests'])await assert.rejects(db.query(`delete from public.${table}`),/permission denied/)
})

test('private alpha blocks nonmembers through RLS and direct RPC, while allowing deletion requests',async()=>{
 await asUser(a);await db.query("insert into public.cards(id,japanese,english) values($1,'問題','Answer.')",[card])
 await db.exec('reset role;update public.alpha_config set private_enabled=true');await db.query('update public.profiles set alpha_access=true where user_id=$1',[a])
 await asUser(b)
 assert.equal((await db.query('select * from public.cards')).rows.length,0)
 await assert.rejects(db.query("insert into public.cards(japanese,english) values('問題','Answer.')"))
 await assert.rejects(db.query("select public.speakrecall_review($1,$2,'good','original')",[card,event]),/alpha_access_denied/)
 await assert.rejects(db.query("select public.speakrecall_review_internal($1,$2,'good','original')",[card,event]),/permission denied/)
 await db.exec('select public.speakrecall_request_deletion();select public.speakrecall_request_deletion()')
 assert.equal((await db.query('select count(*)::int as n from public.deletion_requests')).rows[0].n,1)
 await asUser(a);assert.equal((await db.query('select * from public.cards')).rows.length,1)
 assert.equal((await db.query('select * from public.deletion_requests')).rows.length,0)
 await db.exec('set role service_role');await assert.rejects(reserve(b),/alpha_access_denied/)
})

test('private alpha enforces the shared 150-card monthly ceiling',async()=>{
 await db.exec('update public.alpha_config set private_enabled=true');await db.query('update public.profiles set alpha_access=true where user_id=$1',[a])
 await db.query('insert into public.ai_usage(user_id,month,cards_used) values($1,public.speakrecall_month(),150)',[a])
 await db.exec('set role service_role');await assert.rejects(reserve(),/monthly_quota/)
 assert.equal((await db.query('select count(*)::int as n from public.ai_requests')).rows[0].n,0)
})

test('Hard keeps the 7-day stage but schedules tomorrow; Again resets the following Good to 1 day',async()=>{
 await asUser(a);await db.query("insert into public.cards(id,japanese,english,review_step) values($1,'問題','Answer.',2)",[card])
 async function review(rating,id){await db.query('select public.speakrecall_review($1,$2,$3,$4)',[card,id,rating,'original']);return (await db.query('select review_step,round(extract(epoch from (next_review_at-now()))/86400)::int as days from public.cards where id=$1',[card])).rows[0]}
 assert.deepEqual(await review('hard',event),{review_step:2,days:1})
 assert.deepEqual(await review('again',req),{review_step:0,days:1})
 assert.deepEqual(await review('good',job),{review_step:1,days:1})
 await assert.rejects(review('hard',job),/event_conflict/)
 assert.equal((await db.query('select count(*)::int as n from public.review_history')).rows[0].n,3)
})

test('ASA14 attempts are private, idempotent and only completed scheduled practice changes due date',async()=>{
 await asUser(a);await db.query("insert into public.cards(id,japanese,english) values($1,'問題','Answer.')",[card])
 const attempt={event_id:event,exercise_id:'original',input_mode:'flashcard',answer:null,ai_result:null,self_rating:'good',prompt:'問題',reference:'Answer.',practiced_at:'2026-11-03T00:00:00Z'}
 const save=(items,complete,schedule)=>db.query('select public.speakrecall_attempts($1,$2,$3,$4)',[card,items,complete,schedule])
 const due=(await db.query('select next_review_at from public.cards where id=$1',[card])).rows[0].next_review_at
 await save([attempt],false,true)
 assert.equal((await db.query('select next_review_at from public.cards where id=$1',[card])).rows[0].next_review_at.toISOString(),due.toISOString())
 await save([attempt],true,false)
 assert.equal((await db.query('select count(*)::int as n from public.practice_attempts')).rows[0].n,1)
 assert.equal((await db.query('select count(*)::int as n from public.review_history')).rows[0].n,0)
 await asUser(b)
 assert.equal((await db.query('select * from public.practice_attempts')).rows.length,0)
 await assert.rejects(save([attempt],true,true),/card_not_found/)
 await asUser(a);await save([attempt],true,true);await save([attempt],true,true)
 assert.equal((await db.query('select count(*)::int as n from public.review_history')).rows[0].n,1)
 await assert.rejects(save([{...attempt,self_rating:'hard'}],true,true),/event_conflict/)
 const stored=(await db.query('select * from public.practice_attempts')).rows[0]
 assert.equal(stored.answer,null);assert.equal(stored.ai_result,null);assert.equal(stored.input_mode,'flashcard')
 await db.query('delete from public.cards where id=$1',[card])
 assert.equal((await db.query('select count(*)::int as n from public.practice_attempts')).rows[0].n,0)
})
test('JST month starts at 15:00 UTC on previous day',async()=>{
 const r=await db.query("select public.speakrecall_month('2026-10-31 14:59:59Z')::text as before,public.speakrecall_month('2026-10-31 15:00:00Z')::text as after")
 assert.deepEqual(r.rows[0],{before:'2026-10-01',after:'2026-11-01'})
})
test('RLS isolates cards, ownership, private accounting and server functions',async()=>{
 await asUser(a);await db.query("insert into public.cards(id,japanese,english) values($1,'問題','Answer.')",[card]);await asUser(b)
 assert.equal((await db.query('select * from public.cards')).rows.length,0)
 assert.equal((await db.query("update public.cards set english='Stolen' where id=$1 returning id",[card])).rows.length,0)
 assert.equal((await db.query('delete from public.cards where id=$1 returning id',[card])).rows.length,0)
 await assert.rejects(db.query("insert into public.cards(user_id,japanese,english) values($1,'問題','Answer.')",[a]))
 await assert.rejects(db.query('update public.ai_usage set cards_used=0'));await assert.rejects(reserve())
 await asUser(a);assert.equal((await db.query('select * from public.cards')).rows.length,1)
})
test('competing requests cannot exceed 30, while 250 manual cards remain allowed',async()=>{
 await db.query('insert into public.ai_usage(user_id,month,cards_used) values($1,public.speakrecall_month(),29)',[a]);await db.exec('set role service_role')
 const r=await Promise.allSettled([reserve(),reserve(a,'77777777-7777-4777-8777-777777777777','88888888-8888-4888-8888-888888888888')])
 assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(r.filter(x=>x.status==='rejected').length,1)
 await asUser(a);await db.exec("insert into public.cards(japanese,english,source) select '問題'||n,'Answer '||n,'manual' from generate_series(1,250) n")
 assert.equal((await db.query('select count(*)::int as n from public.cards')).rows[0].n,250)
 assert.equal((await db.query('select cards_used from public.ai_usage')).rows[0].cards_used,30)
})
test('two AI stages use one slot, cached retries and token accounting are idempotent',async()=>{
 await db.exec('set role service_role');await reserve(a,job,req,'suggest')
 await db.query('select public.speakrecall_finish_ai($1,true,$2,1,10,20)',[req,{main:{english:'Hello'},alternatives:[]}])
 assert.equal((await reserve(a,job,'77777777-7777-4777-8777-777777777777','suggest')).rows[0].value.cached,true)
 const r='88888888-8888-4888-8888-888888888888';await reserve(a,job,r,'materials')
 await db.query('select public.speakrecall_finish_ai($1,true,$2,1,30,40)',[r,{english:'Hello'}]);await db.query('select public.speakrecall_finish_ai($1,true,$2,1,30,40)',[r,{english:'Hello'}])
 const u=(await db.query('select public.speakrecall_usage($1) as value',[a])).rows[0].value
 assert.equal(u.used,1);assert.equal(u.api_calls,2);assert.equal(u.input_tokens,40);assert.equal(u.output_tokens,60)
})
test('concurrent generation, stolen job and excess regenerations are rejected',async()=>{
 await db.exec('set role service_role');await reserve()
 await assert.rejects(reserve(a,job,'77777777-7777-4777-8777-777777777777'),/generation_busy/)
 await assert.rejects(reserve(b,job,'88888888-8888-4888-8888-888888888888'),/job_not_owned/)
 for(let i=0;i<3;i++){
  const id=i===0?req:`99999999-9999-4999-8999-99999999999${i}`
  await db.query('select public.speakrecall_finish_ai($1,false,null,1,0,0)',[id])
  if(i<2)await reserve(a,job,`99999999-9999-4999-8999-99999999999${i+1}`,'materials',String(i+1).repeat(64))
 }
 await assert.rejects(reserve(a,job,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','materials','f'.repeat(64)),/regeneration_limit/)
})
test('review is owner-only/idempotent and schedules +1/+3/+7 then resets on Again',async()=>{
 await asUser(a);await db.query("insert into public.cards(id,japanese,english) values($1,'問題','Answer.')",[card])
 await asUser(b);await assert.rejects(db.query("select public.speakrecall_review($1,$2,'good','original')",[card,event]),/card_not_found/);await asUser(a)
 const first=(await db.query("select public.speakrecall_review($1,$2,'good','original') as value",[card,event])).rows[0].value
 const repeat=(await db.query("select public.speakrecall_review($1,$2,'good','original') as value",[card,event])).rows[0].value
 assert.equal(first.id,repeat.id);assert.equal((await db.query('select count(*)::int as n from public.review_history')).rows[0].n,1)
 for(const [i,days] of [[1,3],[2,7]]){
  await db.query("select public.speakrecall_review($1,$2,'good','original')",[card,`77777777-7777-4777-8777-77777777777${i}`])
  assert.equal((await db.query('select round(extract(epoch from (next_review_at-now()))/86400)::int as days from public.cards where id=$1',[card])).rows[0].days,days)
 }
 await db.query("select public.speakrecall_review($1,$2,'again','original')",[card,'88888888-8888-4888-8888-888888888888'])
 assert.equal((await db.query('select review_step from public.cards')).rows[0].review_step,0)
})

const grammar57={tense_time:'past',aspect:'simple',polarity:'negative',sentence_type:'statement',structures:['gerund'],primary_skill:'negative'}
async function taggedCard57(){
 await asUser(a)
 const question={question_id:'q-negative',category:'application',prompt:'結局行かなかった',reference:"I didn't end up going.",grammar:grammar57,structure:'end up + -ing'}
 await db.query("insert into public.cards(id,japanese,english,materials) values($1,'結局行かなかった','I ended up not going.',$2)",[card,{variations:[question],conversations:[]}])
 return {event_id:event,exercise_id:card+'-q-negative',input_mode:'flashcard',answer:null,ai_result:null,self_rating:'hard',prompt:question.prompt,reference:question.reference,practiced_at:'2026-11-05T00:00:00Z',question_id:question.question_id,category:'application',grammar:grammar57}
}
test('ASA57 tagged attempts store canonical question snapshots, remain private and schedule once',async()=>{
 const attempt=await taggedCard57()
 const save=(items,complete=true,schedule=true)=>db.query('select public.speakrecall_attempts_v2($1,$2,$3,$4)',[card,items,complete,schedule])
 await save([attempt],false,true)
 let rows=(await db.query('select question_id,category,grammar,self_rating from public.practice_attempts')).rows
 assert.deepEqual(rows[0],{question_id:'q-negative',category:'application',grammar:grammar57,self_rating:'hard'})
 assert.equal((await db.query('select count(*)::int n from public.review_history')).rows[0].n,0)
 await save([attempt]);await save([attempt])
 assert.equal((await db.query('select count(*)::int n from public.practice_attempts')).rows[0].n,1)
 assert.equal((await db.query('select count(*)::int n from public.review_history')).rows[0].n,1)
 await asUser(b);assert.equal((await db.query('select * from public.practice_attempts')).rows.length,0)
 await assert.rejects(save([attempt]),/card_not_found/)
})
test('ASA57 rejects invented question/category/grammar and rolls back all reviews',async()=>{
 const attempt=await taggedCard57()
 for(const bad of [{...attempt,question_id:'absent'},{...attempt,category:'conversation'},{...attempt,grammar:{...grammar57,tense_time:'future_reference'}},{...attempt,prompt:'別の問題'}]){
  await assert.rejects(db.query('select public.speakrecall_attempts_v2($1,$2,true,true)',[card,[bad]]),/invalid_question|invalid_grammar/)
 }
 assert.equal((await db.query('select count(*)::int n from public.practice_attempts')).rows[0].n,0)
 assert.equal((await db.query('select count(*)::int n from public.review_history')).rows[0].n,0)
})
test('ASA57 manual/legacy metadata remains nullable and repeating migration preserves records',async()=>{
 const attempt=await taggedCard57()
 await db.query('select public.speakrecall_attempts_v2($1,$2,true,false)',[card,[attempt]])
 await db.exec('reset role')
 await db.exec((await readFile(new URL('../../supabase/migrations/20261105_asa57.sql',import.meta.url),'utf8')).trimStart())
 await db.exec((await readFile(new URL('../../supabase/migrations/20261105_asa60.sql',import.meta.url),'utf8')).trimStart())
 await asUser(a)
 assert.equal((await db.query('select grammar from public.practice_attempts')).rows[0].grammar.primary_skill,'negative')
 const legacy={...attempt,event_id:req,exercise_id:'original'};delete legacy.question_id;delete legacy.category;delete legacy.grammar
 await db.query('select public.speakrecall_attempts($1,$2,true,false)',[card,[legacy]])
 assert.equal((await db.query('select question_id from public.practice_attempts where event_id=$1',[req])).rows[0].question_id,null)
 await db.exec('reset role;update public.alpha_config set private_enabled=true')
 await asUser(a);await assert.rejects(db.query('select public.speakrecall_attempts_v2($1,$2,true,false)',[card,[attempt]]),/alpha_access_denied/)
})

test('ASA57 one five-answer session creates five question rows and exactly one scheduled review',async()=>{
 const first=await taggedCard57()
 const questions=Array.from({length:5},(_,index)=>({question_id:`q-${index}`,category:'application',prompt:`問題${index}`,reference:`Answer ${index}.`,grammar:grammar57}))
 await db.query('update public.cards set materials=$1 where id=$2',[{variations:questions,conversations:[]},card])
 const items=questions.map((q,index)=>({...first,event_id:`10000000-0000-4000-8000-00000000000${index}`,exercise_id:card+'-'+q.question_id,question_id:q.question_id,prompt:q.prompt,reference:q.reference}))
 await db.query('select public.speakrecall_attempts_v2($1,$2,true,true)',[card,items])
 await db.query('select public.speakrecall_attempts_v2($1,$2,true,true)',[card,items])
 assert.equal((await db.query('select count(*)::int n from public.practice_attempts')).rows[0].n,5)
 assert.equal((await db.query('select count(*)::int n from public.review_history')).rows[0].n,1)
 await db.query('update public.cards set materials=$1 where id=$2',[{variations:[],conversations:[]},card])
 assert.equal((await db.query('select grammar from public.practice_attempts limit 1')).rows[0].grammar.polarity,'negative')
})

test('ASA59 original and application recall remain separate while completing only one scheduled review',async()=>{
 const application=await taggedCard57()
 const original={event_id:req,exercise_id:card+'-sentence',input_mode:'flashcard',answer:null,ai_result:null,self_rating:'again',prompt:'結局行かなかった',reference:'I ended up not going.',practiced_at:'2026-11-05T00:00:00Z'}
 await db.query('select public.speakrecall_attempts_v2($1,$2,false,true)',[card,[original]])
 const stored=(await db.query('select question_id,category,grammar from public.practice_attempts where event_id=$1',[req])).rows[0]
 assert.deepEqual(stored,{question_id:card+'-sentence',category:'original',grammar:null})
 assert.equal((await db.query('select count(*)::int n from public.review_history')).rows[0].n,0)
 await db.query('select public.speakrecall_attempts_v2($1,$2,true,true)',[card,[original,application]])
 await db.query('select public.speakrecall_attempts_v2($1,$2,true,true)',[card,[original,application]])
 assert.equal((await db.query('select count(*)::int n from public.practice_attempts')).rows[0].n,2)
 assert.equal((await db.query('select count(*)::int n from public.review_history')).rows[0].n,1)
 assert.deepEqual((await db.query('select category from public.practice_attempts order by category')).rows.map(item=>item.category),['application','original'])
})

test('ASA60 flexible methods/null grammar and recall conditions are canonical, private and idempotent',async()=>{
 const first=await taggedCard57()
 const q={question_id:'q-flex',category:'application',prompt:'お願いを取り消して、自分でやると伝える',reference:"Actually, never mind. I'll do it myself.",grammar:null,practiceMethods:['expansion','context']}
 await db.query('update public.cards set materials=$1 where id=$2',[{exerciseVersion:2,variations:[q],conversations:[]},card])
 const item={...first,question_id:q.question_id,exercise_id:card+'-'+q.question_id,prompt:q.prompt,reference:q.reference,grammar:null,practiceMethods:q.practiceMethods,recall_context:'independent'}
 const save=items=>db.query('select public.speakrecall_attempts_v2($1,$2,true,true)',[card,items])
 await save([item]);await save([item])
 assert.deepEqual((await db.query('select practice_methods,grammar,recall_context from public.practice_attempts')).rows[0],{practice_methods:q.practiceMethods,grammar:null,recall_context:'independent'})
 assert.equal((await db.query('select count(*)::int n from public.review_history')).rows[0].n,1)
 await assert.rejects(save([{...item,practiceMethods:['transformation']}]),/invalid_question/)
 await assert.rejects(save([{...item,recall_context:'after_reference'}]),/event_conflict/)
 await assert.rejects(save([{...item,recall_context:'invented'}]),/invalid_question/)
 await asUser(b);assert.equal((await db.query('select * from public.practice_attempts')).rows.length,0)
 await assert.rejects(save([item]),/card_not_found/)
 await db.exec('reset role');await db.exec((await readFile(new URL('../../supabase/migrations/20261105_asa60.sql',import.meta.url),'utf8')).trimStart())
 await asUser(a);assert.equal((await db.query('select recall_context from public.practice_attempts')).rows[0].recall_context,'independent')
})
