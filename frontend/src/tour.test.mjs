import test from 'node:test'
import assert from 'node:assert/strict'
import {tourBeats,tourCaptions,tourDays,tourEnd,tourNext,tourPhrase,tourProgress,tourRest,tourScenes,tourStart,tourTranslated,tourTyped} from '../../shared/tour.ts'
import english from '../../shared/uiEnglish.ts'
test('the tour plays every scene in order and stops on the last one',()=>{
 assert.deepEqual([...new Set(tourBeats.map(item=>item.scene))],tourScenes)
 assert.equal(tourBeats[tourEnd].scene,'done');assert.equal(tourNext(tourEnd,false),tourEnd)
 const seconds=tourBeats.reduce((sum,item)=>sum+item.ms,0)/1000
 assert.ok(seconds>10&&seconds<25,String(seconds))
})
test('Next skips to the following scene, or to its finished picture when nothing may move',()=>{
 for(const [index,scene] of tourScenes.slice(0,-1).entries())for(let p=tourStart(scene);p<=tourRest(scene);p++){
  assert.equal(tourNext(p,false),tourStart(tourScenes[index+1]));assert.equal(tourNext(p,true),tourRest(tourScenes[index+1]))
 }
})
test('bars only move forward and the typed phrase ends complete before its English',()=>{
 for(const scene of tourScenes){let last=0;for(let p=0;p<=tourEnd;p++){const value=tourProgress(p,scene);assert.ok(value>=last&&value<=1);last=value}assert.equal(last,1)}
 const rest=tourBeats[tourRest('write')].beat
 assert.equal(tourTyped(0),'');assert.equal(tourTyped(rest),tourPhrase.japanese);assert.equal(tourTranslated(rest),true);assert.equal(tourTranslated([...tourPhrase.japanese].length),false)
})
test('every word of the tour has English',()=>{for(const text of [...Object.values(tourCaptions),...tourDays,'スキップ','次へ','はじめる','一時停止','再生','はじめの案内','はじめの案内をもう一度見る'])assert.ok(english[text],text)})
