import {test} from 'node:test'
import assert from 'node:assert/strict'
import {japanDay,dueCards} from './reviewQueue.ts'
import {savePhrase,readPhrases,recordLocalReview} from './phraseStorage.ts'
const now=new Date('2026-11-03T03:00:00Z')
const card=(id,due)=>({id,createdAt:'2026-11-01T00:00:00Z',nextReviewAt:due})
test('JST day boundary uses UTC15:00, including later today and excluding tomorrow',()=>{
 assert.equal(japanDay('2026-11-02T14:59:59Z'),'2026-11-02')
 assert.equal(japanDay('2026-11-02T15:00:00Z'),'2026-11-03')
 const cards=[card('overdue','2026-11-01T00:00:00Z'),card('today-late','2026-11-03T14:59:59Z'),card('future','2026-11-03T15:00:00Z'),card('legacy'),card('invalid','invalid')]
 assert.deepEqual(new Set(dueCards(cards,now).map(c=>c.id)),new Set(['overdue','today-late','legacy','invalid']))
})
test('queue is a finite snapshot with unique IDs and no future cards',()=>{
 const cards=[card('a'),card('a'),card('b'),card('future','2099-01-01T00:00:00Z')]
 const queue=dueCards(cards,now)
 cards.push(card('new'))
 assert.deepEqual(queue.map(c=>c.id),['a','b'])
 assert.equal(dueCards([],now).length,0)
})
test('explicitly unpracticed cards stay due even if given a future schedule',()=>{
 assert.deepEqual(dueCards([{...card('new','2099-01-01T00:00:00Z'),hasReviewed:false},{...card('reviewed','2099-01-01T00:00:00Z'),hasReviewed:true}],now).map(c=>c.id),['new'])
})
test('completed card leaves today; interruption leaves unfinished card due',()=>{
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}
 const draft={japanese:'行こう',english:"Let's go!",context:'',explanation:'',materials:null,source:'manual'}
 const a=savePhrase(storage,draft),b=savePhrase(storage,draft)
 const start=new Date()
 assert.equal(dueCards(readPhrases(storage),start).length,2)
 recordLocalReview(storage,a.id,'hard','done-a','original',start)
 assert.deepEqual(dueCards(readPhrases(storage),start).map(c=>c.id),[b.id])
})
