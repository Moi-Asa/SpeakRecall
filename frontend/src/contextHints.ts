import {useEffect,useState,useSyncExternalStore} from 'react';
import {createHintStore,HINTS_KEY,type HintId} from '../../shared/contextHints';
function read(){try{return localStorage.getItem(HINTS_KEY)}catch{return null}}
const store=createHintStore(read());
function persist(){try{localStorage.setItem(HINTS_KEY,store.serialize())}catch{/* Optional hint preferences. */}}
export function resetContextHints(){store.reset();persist()}
// Hints wait while the first-run guide is open, instead of being used up beside it. Covered until the guide has decided whether it opens.
let covered=true;const coverListeners=new Set<()=>void>();
export function setHintsCovered(value:boolean){if(covered===value)return;covered=value;coverListeners.forEach(fn=>fn())}
const subscribeCover=(fn:()=>void)=>{coverListeners.add(fn);return()=>{coverListeners.delete(fn)}};
export function useContextHint(id:HintId,enabled=true){
 const generation=useSyncExternalStore(store.subscribe,store.generation,store.generation);
 const [initial]=useState(()=>({generation,seen:store.seen(id)})),[dismissed,setDismissed]=useState<number|null>(null);
 const hidden=useSyncExternalStore(subscribeCover,()=>covered,()=>covered);
 const visible=enabled&&!hidden&&dismissed!==generation&&(!initial.seen||initial.generation!==generation);
 useEffect(()=>{if(visible){store.mark(id);persist()}},[id,visible,generation]);
 return {visible,dismiss:()=>setDismissed(generation)};
}
