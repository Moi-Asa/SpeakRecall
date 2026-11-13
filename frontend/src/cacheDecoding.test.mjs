import test from 'node:test'
import assert from 'node:assert/strict'
import {decodePhraseStore,readPhrases,PHRASE_STORAGE_KEY} from './phraseStorage.ts'
import {cachedLibrary} from './libraryCache.ts'
import {localLearningStats} from './learningStats.ts'
import {japanDay} from './reviewQueue.ts'
const card={id:'one',createdAt:'2026-11-12T00:00:00Z',japanese:'行かなかった',english:'I did not go.',context:'',materials:null,source:'manual',explanation:''}
test('direct cache decoding is identical to serialized phrase decoding, including history',()=>{
 const value={version:1,phrases:[{...card,attempts:[{event_id:'one',reference:card.english,practiced_at:'2026-11-12T00:00:00Z'}]}]}
 const previous=readPhrases({getItem:()=>JSON.stringify(value),setItem:()=>{}})
 assert.deepEqual(decodePhraseStore(value),previous)
 const data=JSON.stringify({...value,owner:'owner',usage:{used:3,limit:30}})
 assert.deepEqual(cachedLibrary({getItem:()=>data},'owner'),{phrases:previous,usage:{used:3,limit:30}})
})
test('direct cache path still rejects invalid or duplicated cards and wrong owners',()=>{
 for(const phrases of [[{...card,english:''}],[card,card]]){
  assert.throws(()=>decodePhraseStore({version:1,phrases}))
  assert.equal(cachedLibrary({getItem:()=>JSON.stringify({version:1,owner:'owner',phrases})},'owner'),null)
 }
 assert.equal(cachedLibrary({getItem:()=>JSON.stringify({version:1,owner:'other',phrases:[card]})},'owner'),null)
 assert.deepEqual(readPhrases({getItem:k=>k===PHRASE_STORAGE_KEY?null:'unexpected',setItem:()=>{}}),[])
})
test('day-keyed streak calculation preserves statistics at Japan-day boundaries',()=>{
 const cards=[{...card,reviews:[{eventId:'day1',practicedAt:'2026-11-11T15:00:00Z'},{eventId:'day2',practicedAt:'2026-11-12T15:00:00Z'}]}]
 for(const instant of ['2026-11-11T14:59:59Z','2026-11-11T15:00:00Z','2026-11-12T14:59:59Z','2026-11-12T15:00:00Z']){
  const original=new Date(instant),canonical=new Date(japanDay(original)+'T12:00:00+09:00')
  assert.deepEqual(localLearningStats(cards,canonical),localLearningStats(cards,original))
 }
})
