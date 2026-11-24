import {useEffect,useState,useSyncExternalStore} from 'react';
import {createHintStore,HINTS_KEY,type HintId} from '../../shared/contextHints';
function read(){try{return localStorage.getItem(HINTS_KEY)}catch{return null}}
const store=createHintStore(read());
function persist(){try{localStorage.setItem(HINTS_KEY,store.serialize())}catch{/* Optional hint preferences. */}}
export function resetContextHints(){store.reset();persist()}
export function useContextHint(id:HintId,enabled=true){
 const generation=useSyncExternalStore(store.subscribe,store.generation,store.generation);
 const [initial]=useState(()=>({generation,seen:store.seen(id)})),[dismissed,setDismissed]=useState<number|null>(null);
 const visible=enabled&&dismissed!==generation&&(!initial.seen||initial.generation!==generation);
 useEffect(()=>{if(visible){store.mark(id);persist()}},[id,visible,generation]);
 return {visible,dismiss:()=>setDismissed(generation)};
}
