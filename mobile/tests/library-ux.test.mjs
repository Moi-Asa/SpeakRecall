import test from 'node:test';
import assert from 'node:assert/strict';
import {filterPhrases} from '../../shared/phraseLibrary.ts';
import {createHintStore} from '../../shared/contextHints.ts';
const card=(id,extra={})=>({id,japanese:'結局行かなかった',english:'I ended up not going.',context:'友達と週末',attempts:[],reviews:[],...extra});
test('search normalizes full width and requires all terms, preserving source order',()=>{
 const cards=[card('a'),card('b',{english:'No way!'}),card('c')],before=structuredClone(cards);
 assert.deepEqual(filterPhrases(cards,'Ｉ　ｕｐ 週末').map(c=>c.id),['a','c']);
 assert.deepEqual(filterPhrases(cards,'going 不在'),[]);assert.deepEqual(cards,before);
});
test('new status respects explicit cloud history and legacy local attempts',()=>{
 const cards=[card('new',{hasReviewed:false}),card('reviewed',{hasReviewed:true}),card('legacy',{attempts:[{id:'attempt'}]}),card('fresh')];
 assert.deepEqual(filterPhrases(cards,'','new').map(c=>c.id),['new','fresh']);
});
test('material status filters include processing and preserve failed originals',()=>{
 const cards=['pending','processing','failed','ready'].map(materialStatus=>card(materialStatus,{materialStatus}));
 assert.deepEqual(filterPhrases(cards,'','pending').map(c=>c.id),['pending','processing']);
 assert.deepEqual(filterPhrases(cards,'','failed').map(c=>c.id),['failed']);
 assert.equal(filterPhrases(cards,'').length,4);
 const mastered=card('mastered',{mastery:{level:'mastering',successDays:2,failureSessions:0,lastSuccessDay:'2026-11-22'}});
 assert.deepEqual(filterPhrases([...cards,mastered],'','mastering'),[mastered]);
});
test('hint history survives reload; replay notifies and unsubscribe stops notifications',()=>{
 const store=createHintStore();assert.equal(store.seen('swipe'),false);store.mark('swipe');
 const restored=createHintStore(store.serialize());assert.equal(restored.seen('swipe'),true);
 let calls=0;const off=restored.subscribe(()=>calls++);restored.reset();
 assert.equal(restored.seen('swipe'),false);assert.equal(restored.generation(),1);assert.equal(calls,1);
 off();restored.reset();assert.equal(calls,1);assert.equal(createHintStore().seen('swipe'),false);
});
test('corrupt, future and unknown hint preferences never suppress known hints',()=>{
 for(const raw of ['{','null','{"version":2,"seen":["swipe"]}','{"version":1,"seen":["unknown"]}'])assert.equal(createHintStore(raw).seen('swipe'),false);
 assert.equal(createHintStore('{"version":1,"seen":["swipe",null,1]}').seen('swipe'),true);
});
test('a dropped connection keeps write access; only 401/403 or another account removes it',async()=>{
 const {accessAfterRefreshFailure}=await import('../src/lib/libraryAccess.ts');
 assert.equal(accessAfterRefreshFailure({owner:'a',allowed:true},'a',false),true);
 assert.equal(accessAfterRefreshFailure({owner:'a',allowed:true},'a',true),false);
 assert.equal(accessAfterRefreshFailure({owner:'b',allowed:true},'a',false),false);
 assert.equal(accessAfterRefreshFailure({owner:'a',allowed:false},'a',false),false);
});
