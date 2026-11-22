import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeletionQueue,horizontalIntent,snapSwipe,swipeOffset,UNDO_WINDOW} from '../../shared/swipeDeletion.ts';

function setup(commit=async()=>{}){
 let time=0,sequence=0;const timers=new Map(),calls=[];
 const queue=createDeletionQueue(async item=>{calls.push(item.id);await commit(item)}, {
  now:()=>time,set:(fn,ms)=>{const id=++sequence;timers.set(id,{fn,at:time+ms});return id},clear:id=>timers.delete(id),
 });
 async function advance(ms){time+=ms;for(const [id,timer] of [...timers])if(timer.at<=time){timers.delete(id);timer.fn()}await new Promise(resolve=>setImmediate(resolve))}
 return {queue,calls,advance,jump:ms=>{time+=ms}};
}
test('vertical and short movement do not claim a swipe; snap uses distance and velocity',()=>{
 assert.equal(horizontalIntent(9,0),false);assert.equal(horizontalIntent(20,30),false);assert.equal(horizontalIntent(-24,8),true);
 assert.equal(swipeOffset(-300),-88);assert.equal(swipeOffset(20),0);
 assert.equal(snapSwipe(-20,0),0);assert.equal(snapSwipe(-50,0),-88);
 assert.equal(snapSwipe(-20,-.8),-88);assert.equal(snapSwipe(-80,.8),0);assert.equal(snapSwipe(-4,-1),0);
});
test('staging hides locally but never calls the API before the undo deadline',async()=>{
 const {queue,calls,advance}=setup();queue.stage({id:'a'});queue.stage({id:'a'});
 assert.equal(queue.getSnapshot().entries.length,1);await advance(UNDO_WINDOW-1);assert.deepEqual(calls,[]);
 queue.undoAll();await advance(UNDO_WINDOW);assert.deepEqual(calls,[]);assert.deepEqual(queue.getSnapshot().entries,[]);
});
test('expiry commits once and removes a completed entry',async()=>{
 const {queue,calls,advance}=setup();queue.stage({id:'a'});await advance(UNDO_WINDOW);
 assert.deepEqual(calls,['a']);assert.deepEqual(queue.getSnapshot().entries,[]);await advance(UNDO_WINDOW);assert.deepEqual(calls,['a']);
});
test('focus arriving after the deadline cannot extend an expired deletion',async()=>{
 const {queue,calls,jump,advance}=setup();queue.stage({id:'a'});jump(UNDO_WINDOW);queue.pause();queue.undoAll();await advance(0);assert.deepEqual(calls,['a']);
});
test('multiple rows can all be undone without deleting their underlying data',async()=>{
 const {queue,calls,advance}=setup();queue.stage({id:'a'});await advance(2000);queue.stage({id:'b'});queue.undoAll();await advance(UNDO_WINDOW);
 assert.deepEqual(calls,[]);assert.equal(queue.getSnapshot().entries.length,0);
});
test('keyboard focus pauses remaining undo time and resumes it',async()=>{
 const {queue,calls,advance}=setup();queue.stage({id:'a'});await advance(3000);queue.pause();queue.pause();await advance(30000);
 assert.deepEqual(calls,[]);queue.resume();await advance(6999);assert.deepEqual(calls,[]);await advance(1);assert.deepEqual(calls,['a']);
});
test('failure reveals the unchanged source item and exposes an error',async()=>{
 const source=[{id:'a'},{id:'b'}],{queue,calls,advance}=setup(async()=>{throw Error('offline')});queue.stage(source[0]);await advance(UNDO_WINDOW);
 assert.deepEqual(calls,['a']);assert.equal(queue.getSnapshot().error,true);assert.equal(queue.getSnapshot().entries.length,0);assert.deepEqual(source.map(x=>x.id),['a','b']);
 queue.stage(source[1]);assert.equal(queue.getSnapshot().error,false);queue.cancelPending();
});
test('leaving a screen or changing account cancels all provisional deletes',async()=>{
 const {queue,calls,advance}=setup();queue.stage({id:'a'});queue.stage({id:'b'});queue.cancelPending();await advance(UNDO_WINDOW);
 assert.deepEqual(calls,[]);assert.equal(queue.getSnapshot().entries.length,0);
});
test('an expired in-flight delete cannot be undone or committed twice',async()=>{
 let finish;const {queue,calls,advance}=setup(()=>new Promise(resolve=>{finish=resolve}));queue.stage({id:'a'});await advance(UNDO_WINDOW);
 assert.equal(queue.getSnapshot().entries[0].undoable,false);queue.undoAll();queue.cancelPending();queue.stage({id:'a'});await advance(UNDO_WINDOW);assert.deepEqual(calls,['a']);
 finish();await advance(0);assert.equal(queue.getSnapshot().entries.length,0);
});
test('subscribers see stage, committing, and completion, and can unsubscribe',async()=>{
 const {queue,advance}=setup();const snapshots=[],unsubscribe=queue.subscribe(()=>snapshots.push(queue.getSnapshot()));
 queue.stage({id:'a'});await advance(UNDO_WINDOW);assert.equal(snapshots.length,3);assert.equal(snapshots[0].entries[0].undoable,true);assert.equal(snapshots[1].entries[0].undoable,false);
 unsubscribe();queue.stage({id:'b'});assert.equal(snapshots.length,3);queue.cancelPending();
});
