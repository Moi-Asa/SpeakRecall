import {useEffect,useLayoutEffect,useMemo,useRef,useSyncExternalStore} from 'react';
import type {RefObject} from 'react';
import {createDeletionQueue} from '../../../shared/swipeDeletion';
import type {StoredPhrase} from '../../../shared/domain/phraseStorage';

type Current={scope:string;remove:(card:StoredPhrase)=>Promise<void>;animate?:()=>void};
function scopedQueue(scope:string,current:RefObject<Current>){
 return createDeletionQueue<StoredPhrase>(card=>{
  if(current.current.scope!==scope)return Promise.reject(Error('Account changed'));
  return current.current.remove(card);
 });
}
export function useDeletionQueue(scope:string,remove:(card:StoredPhrase)=>Promise<void>,animate?:()=>void){
 const current=useRef({scope,remove,animate});
 useLayoutEffect(()=>{current.current={scope,remove,animate}},[scope,remove,animate]);
 // The stored commit callback reads this ref only when its deadline expires.
 // oxlint-disable-next-line react/refs
 const queue=useMemo(()=>scopedQueue(scope,current),[scope]);
 const subscribe=useMemo(()=>(notify:()=>void)=>queue.subscribe(()=>{current.current.animate?.();notify()}),[queue]);
 const state=useSyncExternalStore(subscribe,queue.getSnapshot,queue.getSnapshot);
 useEffect(()=>()=>queue.cancelPending(),[queue]);
 return {queue,state,hidden:new Set(state.entries.map(e=>e.item.id)),undoCount:state.entries.filter(e=>e.undoable).length};
}
