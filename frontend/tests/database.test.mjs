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
 await db.exec(await readFile(new URL('../../supabase/migrations/20261109_asa65.sql',import.meta.url),'utf8'))
  await db.exec(await readFile(new URL('../../supabase/migrations/20261109_asa66.sql',import.meta.url),'utf8'))
 await db.exec(await readFile(new URL('../../supabase/migrations/20261125_four_questions.sql',import.meta.url),'utf8'))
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
 await db.exec(await readFile(new URL('../../supabase/migrations/20261109_asa65.sql',import.meta.url),'utf8'))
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
 await db.exec(await readFile(new URL('../../supabase/migrations/20261109_asa65.sql',import.meta.url),'utf8'))
 await asUser(a);assert.equal((await db.query('select recall_context from public.practice_attempts')).rows[0].recall_context,'independent')
})

const binarySid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
function binaryAttempt(ok=true,sid=binarySid,index=0){return {event_id:sid.slice(0,-2)+index.toString(16).padStart(2,'0'),session_id:sid,is_recalled:ok,self_rating:ok?'recalled':'not_yet',exercise_id:card+'-manual',input_mode:'flashcard',answer:null,ai_result:null,prompt:'テスト',reference:'Test.',practiced_at:'2026-11-09T00:00:00Z'}}
async function binarySave(rows,complete=true,schedule=true){return db.query('select public.speakrecall_attempts_v3($1,$2,$3,$4)',[card,JSON.stringify(rows),complete,schedule])}
async function binaryCard(){await asUser(a);await db.query("insert into public.cards(id,japanese,english) values($1,'テスト','Test.')",[card])}
test('ASA65 new boolean/session metadata is persisted, partial saves do not schedule, completion is idempotent',async()=>{
 await binaryCard();const row=binaryAttempt()
 await binarySave([row],false);let c=(await db.query('select * from public.cards')).rows[0];assert.equal(c.mastery_level,'learning');assert.equal(c.review_step,0)
 await binarySave([row]);c=(await db.query('select * from public.cards')).rows[0];assert.equal(c.mastery_level,'practicing');assert.equal(c.review_step,1)
 const attempts=(await db.query('select * from public.practice_attempts')).rows;assert.equal(attempts[0].is_recalled,true);assert.equal(attempts[0].self_rating,'recalled');assert.equal(attempts[0].session_id,binarySid)
 await binarySave([row]);assert.equal((await db.query('select count(*)::int n from public.review_history')).rows[0].n,1)
 assert.deepEqual((await db.query('select * from public.cards')).rows[0].next_review_at,c.next_review_at)
 await assert.rejects(binarySave([{...row,is_recalled:false,self_rating:'not_yet'}]),/event_conflict/)
 await assert.rejects(binarySave([row,binaryAttempt(true,binarySid,1)]),/event_conflict/)
 await asUser(b);assert.equal((await db.query('select * from public.review_sessions')).rows.length,0);await assert.rejects(binarySave([row]),/card_not_found/)
})
test('ASA65 same-day success cannot promote twice, distinct day promotes, two sessions of failures demote',async()=>{
 await binaryCard();await db.exec("update public.cards set mastery_level='practicing'")
 await binarySave([binaryAttempt()]);assert.equal((await db.query('select mastery_success_days n from public.cards')).rows[0].n,1)
 const second='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';await binarySave([binaryAttempt(true,second)])
 assert.equal((await db.query('select mastery_level from public.cards')).rows[0].mastery_level,'practicing')
 await db.exec("update public.cards set mastery_last_success_day=current_date-2")
 const third='cccccccc-cccc-4ccc-8ccc-cccccccccccc';await binarySave([binaryAttempt(true,third)])
 assert.equal((await db.query('select mastery_level from public.cards')).rows[0].mastery_level,'mastering')
 for(const [sid,level] of [['dddddddd-dddd-4ddd-8ddd-dddddddddddd','mastering'],['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','practicing']]){
  await binarySave([binaryAttempt(false,sid)]);assert.equal((await db.query('select mastery_level from public.cards')).rows[0].mastery_level,level)
 }
})
test('ASA65 aggregate includes earlier misses and requires complete session snapshot; individual never schedules',async()=>{
 await binaryCard();const miss=binaryAttempt(false),ok=binaryAttempt(true,binarySid,1)
 await binarySave([miss],false)
 await assert.rejects(binarySave([ok]),/event_conflict/)
 await binarySave([miss,ok]);assert.equal((await db.query('select rating from public.review_history')).rows[0].rating,'not_yet');assert.equal((await db.query('select review_step from public.cards')).rows[0].review_step,0)
 const sid='ffffffff-ffff-4fff-8fff-ffffffffffff';await binarySave([binaryAttempt(true,sid)],true,false)
 assert.equal((await db.query('select count(*)::int n from public.review_history')).rows[0].n,1)
 await assert.rejects(binarySave([binaryAttempt(true,sid)],true,true),/event_conflict/)
})
test('ASA65 malformed flags, duplicate ids, >4 questions and non-owned metadata are rejected',async()=>{
 await binaryCard()
 for(const rows of [[{...binaryAttempt(),is_recalled:false}],[binaryAttempt(),binaryAttempt()],[0,1,2,3,4].map(i=>binaryAttempt(true,binarySid,i)),[{...binaryAttempt(),reference:'Forged'}]])await assert.rejects(binarySave(rows),/invalid_attempts|invalid_question/)
 assert.equal((await db.query('select count(*)::int n from public.practice_attempts')).rows[0].n,0)
 await db.exec('reset role');await db.exec(await readFile(new URL('../../supabase/migrations/20261109_asa65.sql',import.meta.url),'utf8'))
 await asUser(a);assert.equal((await db.query('select mastery_level from public.cards')).rows[0].mastery_level,'learning')
})

test('four questions are saved one by one, scheduled once, and the migration can be applied twice',async()=>{
 // Earlier tests replay the older migration, so start from the current one.
 await db.exec('reset role');await db.exec(await readFile(new URL('../../supabase/migrations/20261125_four_questions.sql',import.meta.url),'utf8'))
 await binaryCard();const rows=[false,false,true,true].map((ok,i)=>binaryAttempt(ok,binarySid,i))
 for(let n=1;n<=4;n++)await binarySave(rows.slice(0,n),n===4)
 await binarySave(rows)
 assert.equal((await db.query('select count(*)::int n from public.practice_attempts')).rows[0].n,4)
 assert.deepEqual((await db.query('select rating from public.review_history')).rows,[{rating:'not_yet'}])
 await db.exec('reset role');await db.exec(await readFile(new URL('../../supabase/migrations/20261125_four_questions.sql',import.meta.url),'utf8'))
 await asUser(a);await binarySave(rows);assert.equal((await db.query('select count(*)::int n from public.review_history')).rows[0].n,1)
})

test('the database and the apps agree on every step, outcome and date, and the migration can be applied twice',async()=>{
 const {nextReview,reviewResult,REVIEW_DAYS}=await import('../../shared/domain/reviewSchedule.ts')
 const sql=await readFile(new URL('../../supabase/migrations/20261129_review_intervals.sql',import.meta.url),'utf8')
 await db.exec('reset role');await db.exec(sql);await db.exec(sql)
 assert.ok(sql.includes('array['+REVIEW_DAYS.join(',')+']'))
 await binaryCard()
 // Every session the app can end with: one to four answers.
 const patterns=['o','x','oo','xo','ox','xx','xoo','oxo','oxx','xox','xxo','xxx','xxoo','xoxo','oxoo','oxox','xxox','oxxo','xoxx','oxxx','xxxo','xxxx']
 let n=0
 for(let step=0;step<REVIEW_DAYS.length;step++)for(const text of patterns){
  const results=[...text].map(c=>c==='o'),sid='aaaaaaaa-aaaa-4aaa-8aaa-'+(++n).toString(16).padStart(12,'0')
  await db.exec('update public.cards set review_step='+step)
  // Event ids share the session prefix, so keep them unique per session here.
  const rows=results.map((ok,i)=>({...binaryAttempt(ok,sid,i),event_id:(0x10000000+n*16+i).toString(16)+'-0000-4000-8000-000000000000'}))
  const now=new Date();await binarySave(rows)
  const saved=(await db.query('select review_step,round(extract(epoch from (next_review_at-now()))/86400)::int as days from public.cards')).rows[0]
  const expected=nextReview(step,reviewResult(results),now)
  assert.deepEqual([saved.review_step,saved.days],[expected.reviewStep,Math.round((Date.parse(expected.nextReviewAt)-now.getTime())/86400000)],step+text)
 }
 await assert.rejects(db.exec('update public.cards set review_step=7'))
})
test('the ready-made sample is stored once, uses no AI card and accepts a real review',async()=>{
 const {samplePhrase,SAMPLE_PHRASE_ID}=await import('../../shared/samplePhrase.ts'),{wireMaterials,normalizeCard}=await import('../../shared/domain/cardWire.ts')
 const {createInitialState,practiceReducer}=await import('../../shared/domain/practiceModel.ts'),{nativeAttemptRecords}=await import('../../shared/domain/nativeHistory.ts')
 await asUser(a)
 const insert=()=>db.query('insert into public.cards(id,japanese,english,context,source,materials,practice_type,target_expression,legacy_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *',[card,samplePhrase.japanese,samplePhrase.english,'','ai',JSON.stringify(wireMaterials(samplePhrase.materials)),'pattern','end up + -ing',SAMPLE_PHRASE_ID])
 const saved=normalizeCard((await insert()).rows[0])
 assert.equal(saved.materialStatus,'ready');await assert.rejects(insert())
 let state=createInitialState('flashcard',saved,true)
 for(const value of ['not_yet','recalled','recalled'])state=practiceReducer(practiceReducer(state,{type:'reveal'}),{type:'rate',value,practicedAt:'2026-11-25T00:00:00.000Z'})
 assert.equal(state.phase,'complete')
 const rows=nativeAttemptRecords(state,binarySid)
 await db.query('select public.speakrecall_attempts_v3($1,$2,$3,$4)',[card,JSON.stringify(rows),true,true])
 assert.equal((await db.query('select count(*)::int as n from public.practice_attempts')).rows[0].n,3)
 await db.exec('reset role');assert.equal((await db.query('select count(*)::int as n from public.ai_usage')).rows[0].n,0)
})
test('service-wide limits stop new AI cards and suggestions without touching personal limits',async()=>{
 await db.exec('reset role')
 for(const file of ['20261126_public_limits.sql','20261127_service_usage.sql']){const migration=await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8');await db.exec(migration);await db.exec(migration)}
 await db.exec('truncate public.service_usage')
 const limits=sql=>db.exec('reset role;update public.service_limits set '+sql)
 const save=async(user,n)=>{await asUser(user);const id=n=>'0000000'+n+'-0000-4000-8000-000000000000';return db.query('select public.speakrecall_save_ai($1,$2,$3)',[id(n),id(n),JSON.stringify({japanese:'上限',english:'Limit.',context:''})])}
 try{
  await limits('monthly_cards=2')
  await save(a,1);await save(a,1);await save(b,2)
  await assert.rejects(save(a,3),/service_quota/)
  await db.exec('reset role')
  assert.equal((await db.query('select sum(cards_used)::int n from public.ai_usage')).rows[0].n,2)
  assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,2)
  await asUser(a);await db.query("insert into public.cards(japanese,english) values('手動','Manual.')")
  const draft=async(user,n)=>{await db.exec('reset role;set role service_role');const id='1000000'+n+'-0000-4000-8000-000000000000';return db.query('select public.speakrecall_begin_draft($1,$2,$3,$4)',[user,id,id,hash])}
  // Deleting an account removes everything that names it, but not the service-wide total.
  await db.exec('reset role');await db.query('insert into public.deletion_requests values($1)',[a]);await db.query('delete from auth.users where id=$1',[a])
  const tables=(await db.query("select table_name from information_schema.columns where table_schema='public' and column_name='user_id'")).rows.map(row=>row.table_name)
  assert.ok(tables.includes('material_jobs')&&tables.includes('ai_requests'))
  for(const table of tables)assert.equal((await db.query('select count(*)::int n from public.'+table+' where user_id=$1',[a])).rows[0].n,0,table)
  assert.equal((await db.query('select count(*)::int n from public.cards where user_id=$1',[b])).rows[0].n,1)
  await db.query('insert into auth.users values($1)',[a]);await assert.rejects(save(a,6),/service_quota/)
  await limits('monthly_cards=3000,daily_drafts_per_user=2')
  await draft(a,1);await draft(a,2);await assert.rejects(draft(a,3),/request_rate_limit/);await draft(b,4)
  await limits('daily_drafts_per_user=60,monthly_drafts=3');await assert.rejects(draft(b,5),/service_quota/)
  await asUser(a);await assert.rejects(db.query('select * from public.service_limits'),/permission denied/)
 }finally{await limits('monthly_cards=3000,monthly_drafts=15000,daily_drafts_per_user=60')}
})

const queuePayload={japanese:'何とか終わった',english:'I managed to finish it.',context:''}
async function saveQueued(id=card,generation=job,payload=queuePayload){return (await db.query('select public.speakrecall_save_ai($1,$2,$3) as card',[id,generation,JSON.stringify(payload)])).rows[0].card}
async function claimMaterial(){await db.exec('reset role;set role service_role');return (await db.query("select public.speakrecall_claim_material('gpt-6.1-terra','exercise_v14_compact') as job")).rows[0].job}
async function finishMaterial(j,result=null,error='generation_timeout',retry=true){return db.query('select public.speakrecall_finish_material($1,$2,$3,$4,$5,$6)',[j.id,j.lease_token,JSON.stringify(result),error,retry,JSON.stringify({calls:1,input:20,output:30,usage_known:true})])}
test('ASA66 Save atomically stores card and job, repeated Save does not double-charge, worker not required for response',async()=>{
 await asUser(a);const c=await saveQueued();assert.equal(c.material_status,'pending');assert.equal(c.materials,null)
 await saveQueued();assert.equal((await db.query('select count(*)::int n from public.material_jobs')).rows[0].n,1)
 await db.exec('reset role');assert.equal((await db.query('select cards_used from public.ai_usage')).rows[0].cards_used,1)
 await asUser(b);assert.equal((await db.query('select * from public.material_jobs')).rows.length,0)
 await assert.rejects(saveQueued(),/card_not_found/)
 await asUser(a);await assert.rejects(db.query("select public.speakrecall_claim_material('x','y')"),/permission denied/)
 await assert.rejects(saveQueued(card,job,{...queuePayload,english:'Edited.'}),/event_conflict/)
})
test('ASA66 draft suggestions record usage without card quota; Save consumes exactly one and limit rolls back card/job',async()=>{
 await db.exec('reset role;set role service_role')
 await db.query('select public.speakrecall_begin_draft($1,$2,$3,$4)',[a,job,req,hash])
 assert.equal((await db.query('select cards_used from public.ai_usage')).rows[0].cards_used,0)
 await asUser(a);await saveQueued();await db.exec('reset role')
 assert.equal((await db.query('select cards_used from public.ai_usage')).rows[0].cards_used,1)
 await db.query('update public.ai_usage set cards_used=30 where user_id=$1',[a]);await asUser(a)
 await assert.rejects(saveQueued('99999999-9999-4999-8999-999999999999','88888888-8888-4888-8888-888888888888'),/monthly_quota/)
 assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,1)
})
test('ASA66 worker lease is exclusive, expired process can recover and stale result cannot overwrite revision',async()=>{
 await asUser(a);await saveQueued();const first=await claimMaterial();assert.equal(first.attempts,1);assert.equal(await claimMaterial(),null)
 await db.exec("update public.material_jobs set lease_until=now()-interval '1 second'")
 const recovered=await claimMaterial();assert.equal(recovered.attempts,2);assert.notEqual(recovered.lease_token,first.lease_token)
 await finishMaterial(first);assert.equal((await db.query('select state from public.material_jobs')).rows[0].state,'processing')
 await asUser(a);await db.query("update public.cards set english='I managed to start it.' where id=$1",[card]);await db.exec('reset role;set role service_role')
 await finishMaterial(recovered);const c=(await db.query('select * from public.cards')).rows[0]
 assert.equal(c.materials,null);assert.equal(c.material_revision,2);assert.equal(c.english,'I managed to start it.')
 assert.equal((await db.query('select error_code from public.material_jobs')).rows[0].error_code,'obsolete_revision')
})
test('ASA66 backoff and bounded retries are persistent, no additional quota charge and no unlimited Retry button',async()=>{
 await asUser(a);await saveQueued()
 for(let i=1;i<=3;i++){
  const j=await claimMaterial();assert.equal(j.attempts,i);await finishMaterial(j)
  if(i<3){assert.equal(await claimMaterial(),null);await db.exec("update public.material_jobs set available_at=now()-interval '1 second'")}
 }
 assert.equal(await claimMaterial(),null)
 assert.equal((await db.query('select material_status from public.cards')).rows[0].material_status,'failed')
 assert.equal((await db.query('select cards_used from public.ai_usage')).rows[0].cards_used,1)
 assert.equal((await db.query('select api_calls from public.ai_usage')).rows[0].api_calls,3)
 await asUser(a);await assert.rejects(db.query('select public.speakrecall_retry_materials($1)',[card]),/regeneration_limit/)
})
test('ASA66 validated successful result saves once; ready card Retry cannot regenerate; deleted card ignores late result',async()=>{
 const fixture=JSON.parse(await readFile(new URL('../../scripts/evals/curated_v2.json',import.meta.url),'utf8'))[0]
 const material={...fixture.materials,practiceType:fixture.materials.practice_type,targetExpression:fixture.materials.target_structure}
 await asUser(a);await saveQueued(card,job,{japanese:fixture.japanese,english:fixture.english,context:''})
 const j=await claimMaterial();await finishMaterial(j,material,null,false);await finishMaterial(j,material,null,false)
 let c=(await db.query('select * from public.cards')).rows[0];assert.equal(c.material_status,'ready');assert.equal(c.materials.variations.length,5)
 assert.equal((await db.query('select api_calls from public.ai_usage')).rows[0].api_calls,1)
 await asUser(a);await db.query('select public.speakrecall_retry_materials($1)',[card]);assert.equal(await claimMaterial(),null)
 await asUser(a);await db.query('delete from public.cards where id=$1',[card]);await db.exec('reset role;set role service_role');await finishMaterial(j,material,null,false)
 assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,0)
})
test('ASA66 final crashed attempt becomes failed and unknown usage remains explicit; migration is repeatable',async()=>{
 await asUser(a);await saveQueued()
 for(let i=0;i<3;i++){
  assert.ok(await claimMaterial());await db.exec("update public.material_jobs set lease_until=now()-interval '1 second'")
 }
 assert.equal(await claimMaterial(),null)
 assert.equal((await db.query('select material_status from public.cards')).rows[0].material_status,'failed')
 const requests=(await db.query("select status,result from public.ai_requests where stage='materials'")).rows
 assert.equal(requests.length,3);assert.ok(requests.every(r=>r.status==='pending'&&r.result.usage_known===false))
 await db.exec('reset role');await db.exec(await readFile(new URL('../../supabase/migrations/20261109_asa66.sql',import.meta.url),'utf8'))
 assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,1)
})

test('ASA66 local DB Save latency sample (30 persisted cards, zero provider calls)',async()=>{
 const {randomUUID}=await import('node:crypto')
 const {mkdir,writeFile}=await import('node:fs/promises')
 await asUser(a);const times=[]
 for(let i=0;i<30;i++){
  const start=performance.now();await saveQueued(randomUUID(),randomUUID(),{...queuePayload,japanese:`計測${i}`});times.push(performance.now()-start)
 }
 const sorted=[...times].sort((a,b)=>a-b)
 const data={scope:'local PGlite SQL transaction only; excludes HTTP/auth/network, provider not called',count:times.length,p50_ms:sorted[Math.ceil(times.length*.5)-1],p95_ms:sorted[Math.ceil(times.length*.95)-1],samples_ms:times}
 console.log('ASA66_SAVE_BENCHMARK '+JSON.stringify({count:data.count,p50_ms:data.p50_ms,p95_ms:data.p95_ms}))
 await mkdir(new URL('../../exports/asa66/',import.meta.url),{recursive:true});await writeFile(new URL('../../exports/asa66/save-benchmark.json',import.meta.url),JSON.stringify(data,null,2))
 assert.equal((await db.query('select count(*)::int n from public.cards')).rows[0].n,30)
})
