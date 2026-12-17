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
test('Words and phrases share one list and can be shown or reviewed apart',async()=>{
 const {cardKind,filterKind}=await import('../../shared/phraseLibrary.ts')
 const {dueCards}=await import('../../shared/domain/reviewQueue.ts')
 const base={japanese:'x',context:'',createdAt:'2026-12-01T00:00:00Z',nextReviewAt:'2026-12-01T00:00:00Z',hasReviewed:true}
 const cards=[
  {...base,id:'a',english:'crucial',practiceType:'vocabulary'},
  {...base,id:'b',english:'I ended up staying home.',practiceType:'reaction'},
  {...base,id:'c',english:'mitigate.'},
  {...base,id:'d',english:'a significant proportion of',practiceType:'vocabulary'},
  {...base,id:'e',english:'Could you say that again?'},
 ]
 assert.deepEqual(cards.map(cardKind),['word','phrase','word','word','phrase'])
 assert.deepEqual(filterKind(cards,'word').map(c=>c.id),['a','c','d'])
 assert.equal(filterKind(cards,'all').length,5)
 assert.deepEqual(dueCards(filterKind(cards,'phrase'),new Date('2026-12-17T00:00:00Z')).map(c=>c.id).sort(),['b','e'])
})
test('Paraphrase set cards read "plain → upgrade" in the list and become one card per chosen word',async()=>{
 const {phraseTitle}=await import('../../shared/phraseLibrary.ts')
 const {setCardInput,parseParaphraseSet}=await import('../../shared/domain/paraphraseSet.ts')
 const {wordInput}=await import('../../shared/domain/registrationLanguage.ts')
 assert.equal(phraseTitle({japanese:'Rephrase: "The data show it."',targetExpression:'indicate',materials:{paraphraseBase:'show'}}),'show → indicate')
 assert.equal(phraseTitle({japanese:'結局行かなかった'}),'結局行かなかった')
 const set=parseParaphraseSet({base:'show',options:[{word:'indicate',nuance:'data points to it',example:'The data indicate a rise.',source:'The data show a rise.'},{word:'reveal',nuance:'hidden becomes known',example:'It revealed a gap.',source:'It showed a gap.'},{word:'demonstrate',nuance:'prove clearly',example:'This demonstrates the need.',source:'This shows the need.'}]})
 const card=setCardInput(set,set.options[1])
 assert.equal(card.japanese,'Rephrase: "It showed a gap."');assert.equal(card.english,'It revealed a gap.')
 assert.deepEqual(card.paraphraseSiblings,['indicate','demonstrate']);assert.equal(card.paraphraseBase,'show')
 assert.throws(()=>parseParaphraseSet({base:'show',options:[]}))
 assert.equal(wordInput('show','auto'),true);assert.equal(wordInput('a significant proportion of','auto'),true);assert.equal(wordInput('I ended up staying home.','auto'),false)
})
test('Long review questions shrink to fit instead of scrolling',async()=>{
 const {promptScale,answerScale,textWidth}=await import('../../shared/promptFit.ts')
 assert.equal(textWidth('言えた'),6);assert.equal(textWidth('say'),3)
 assert.equal(promptScale('Tell a friend you stayed home.'),1)
 const long='Rephrase: "The improvements justify the work needed to update the software."'
 assert.ok(promptScale(long)<1&&promptScale(long)>0.56)
 assert.ok(promptScale(long,true)<promptScale(long))
 assert.equal(promptScale('あ'.repeat(100)),0.56)
 assert.equal(answerScale('I stayed home.'),1);assert.ok(answerScale('x'.repeat(200))>=0.7)
})
