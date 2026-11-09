import {rememberAttempts} from './rememberAttempts.ts'
import {dueCards} from './reviewQueue.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {GenerationQueue} from './generationQueue.ts'
import {cacheLibrary,cachedLibrary,clearLibraryCache} from './libraryCache.ts'
import {bootstrap} from './cloudApi.ts'
import {setTokenProvider} from './session.ts'
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}}
const input={japanese:'行かなかった',context:'',english:'I did not go.',generationId:'job-fixed'}
const materials={english:input.english,explanation:'説明',target_structure:'did not',sentence_practice:{prompt:'言って',reference:input.english},conversation_practice:{context:'友達と',partner:'Did you go?',prompt:'言って',reference:input.english}}
const card={id:'saved',createdAt:new Date().toISOString(),japanese:input.japanese,english:input.english,context:'',explanation:'',materials:null,source:'manual'}
const settle=()=>new Promise(resolve=>setImmediate(resolve))
test('account cache is isolated, validates data, and is removed at logout',()=>{
 const s=storage();cacheLibrary(s,'A',[card],null)
 assert.equal(cachedLibrary(s,'A').phrases[0].id,'saved');assert.equal(cachedLibrary(s,'B'),null)
 s.setItem('speakrecall.library.v1.B',s.getItem('speakrecall.library.v1.A'));assert.equal(cachedLibrary(s,'B'),null)
 clearLibraryCache(s,'A');assert.equal(cachedLibrary(s,'A'),null)
 s.setItem('speakrecall.library.v1.A','{');assert.equal(cachedLibrary(s,'A'),null)
})
test('acceptance is synchronous and durable while AI remains unresolved',async()=>{
 const s=storage();let resolve,finished=false,calls=0
 const q=new GenerationQueue(s,'A',{generate:()=>{calls++;return new Promise(r=>resolve=r)},save:async()=>card})
 q.start(()=>finished=true);q.enqueue(input)
 assert.equal(calls,1);assert.equal(finished,false);assert.ok(s.getItem('speakrecall.pending.v1.A').includes(input.english));assert.equal(q.snapshot()[0].state,'running')
 resolve(materials);await settle();assert.equal(finished,true);assert.equal(q.snapshot().length,0);q.stop()
})
test('save failure survives reload and retry reuses materials and stable ID without AI',async()=>{
 const s=storage();let generated=0,firstId
 const q=new GenerationQueue(s,'A',{generate:async()=>{generated++;return materials},save:async(d,id)=>{firstId=id;throw Error('offline')}})
 q.start(()=>{});q.enqueue(input);await settle();assert.equal(q.snapshot()[0].state,'error');assert.equal(generated,1);q.stop()
 let saved=false
 const resumed=new GenerationQueue(s,'A',{generate:async()=>{throw Error('must not regenerate')},save:async(d,id,scope)=>{assert.equal(id,firstId);assert.equal(scope.owner,'A');return card}})
 resumed.start(()=>saved=true);await settle();assert.equal(saved,false)
 resumed.retry(firstId);await settle();assert.equal(saved,true);assert.equal(resumed.snapshot().length,0);resumed.stop()
})
test('reload resumes queued input with the same generation ID and another owner sees nothing',async()=>{
 const s=storage(),q=new GenerationQueue(s,'A');q.enqueue(input)
 const id=q.snapshot()[0].id;assert.equal(new GenerationQueue(s,'B').snapshot().length,0)
 const resumed=new GenerationQueue(s,'A',{generate:async(j,c,e,signal,job,choice,owner)=>{assert.equal(job,input.generationId);assert.equal(owner,'A');return materials},save:async(d,saveId)=>{assert.equal(saveId,id);return card}})
 resumed.start(()=>{});await settle();assert.equal(resumed.snapshot().length,0);resumed.stop()
})
test('logout aborts generation and prevents late save or completion',async()=>{
 const s=storage();let resolve,saved=0,completed=0,signal
 const q=new GenerationQueue(s,'A',{generate:(j,c,e,sig)=>{signal=sig;return new Promise(r=>resolve=r)},save:async()=>{saved++;return card}})
 q.start(()=>completed++);q.enqueue(input);q.stop();assert.equal(signal.aborted,true);resolve(materials);await settle();assert.equal(saved,0);assert.equal(completed,0);assert.equal(q.snapshot()[0].state,'queued')
})
test('blocked storage does not acknowledge acceptance or call AI',()=>{
 let calls=0;const s={getItem:()=>null,setItem:()=>{throw Error('full')}}
 const q=new GenerationQueue(s,'A',{generate:()=>calls++,save:async()=>card});q.start(()=>{})
 assert.throws(()=>q.enqueue(input),/full/);assert.equal(calls,0);assert.equal(q.snapshot().length,0);q.stop()
})
test('corrupt records are preserved and competing tabs cannot overwrite pending input',()=>{
 const s=storage();s.setItem('speakrecall.pending.v1.A','{')
 assert.throws(()=>new GenerationQueue(s,'A').enqueue(input),/元データ/);assert.equal(s.getItem('speakrecall.pending.v1.A'),'{')
 const clean=storage(),first=new GenerationQueue(clean,'A'),second=new GenerationQueue(clean,'A');first.enqueue(input)
 assert.throws(()=>second.enqueue({...input,english:'Other.'}),/別のタブ/);assert.equal(new GenerationQueue(clean,'A').snapshot()[0].english,input.english)
})
test('bootstrap uses one request and expected account, normalizes cards',async t=>{
 setTokenProvider(async owner=>{assert.equal(owner,'A');return 'A-token'})
 t.after(()=>setTokenProvider(async()=>null))
 let calls=0;t.mock.method(globalThis,'fetch',async(url,init)=>{calls++;assert.ok(url.endsWith('/bootstrap'));assert.equal(init.headers.Authorization,'Bearer A-token');return Response.json({access:{authenticated:true,private_enabled:true,allowed:true},cards:[{id:'one',japanese:'日本語',english:'English',context:'',source:'manual',materials:null,created_at:card.createdAt}],usage:null})})
 assert.equal((await bootstrap('A')).cards[0].id,'one');assert.equal(calls,1)
})
test('account change while obtaining token prevents the bootstrap request',async t=>{
 setTokenProvider(async owner=>{assert.equal(owner,'A');throw Error('changed')});t.after(()=>setTokenProvider(async()=>null))
 t.mock.method(globalThis,'fetch',()=>{throw Error('must not fetch')});await assert.rejects(bootstrap('A'),/changed/)
})

test('immediate effect restart resumes the same job instead of losing it',async()=>{
 const s=storage();let firstResolve,calls=0,finished=false
 const q=new GenerationQueue(s,'A',{generate:async()=>{calls++;if(calls===1)return new Promise(resolve=>firstResolve=resolve);return materials},save:async()=>card})
 q.start(()=>{});q.enqueue(input);const id=q.snapshot()[0].id;q.stop();q.start(()=>finished=true);firstResolve(materials);await settle()
 assert.equal(finished,true);assert.equal(calls,2);assert.equal(q.snapshot().length,0);assert.ok(id);q.stop()
})

test('successful review updates cached due date before navigating home, idempotently',()=>{
 const attempt={event_id:'event',exercise_id:'original',input_mode:'flashcard',answer:null,ai_result:null,self_rating:'good',prompt:'問題',reference:'Answer.',practiced_at:new Date().toISOString()}
 const original={...card,hasReviewed:false,learningHistory:{attemptCount:0,recent:[],fallbackReviews:[]}}
 const updated=rememberAttempts(original,[attempt],true,true)
 assert.equal(dueCards([updated]).length,0);assert.equal(updated.learningHistory.attemptCount,1)
 const retried=rememberAttempts(updated,[attempt],true,true)
 assert.equal(retried.nextReviewAt,updated.nextReviewAt);assert.equal(retried.learningHistory.attemptCount,1)
 const unscheduled=rememberAttempts(original,[attempt],true,false);assert.equal(unscheduled.hasReviewed,false)
})
