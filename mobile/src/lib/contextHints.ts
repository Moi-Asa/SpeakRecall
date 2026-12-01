import {useEffect,useState,useSyncExternalStore} from 'react';
import {useIsFocused} from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {createHintStore,HINTS_KEY,type HintId} from '../../../shared/contextHints';
const store=createHintStore();let ready:Promise<void>|null=null;
function load(){return ready??=AsyncStorage.getItem(HINTS_KEY).then(value=>{store.hydrate(value)}).catch(()=>{})}
function persist(){void AsyncStorage.setItem(HINTS_KEY,store.serialize()).catch(()=>{})}
// While a full-screen layer such as the first-run tour covers the app, hints wait instead of being used up unseen.
// Starts covered until the tour has decided whether it opens.
let covered=true;const coverListeners=new Set<()=>void>();
export function setHintsCovered(value:boolean){if(covered===value)return;covered=value;coverListeners.forEach(fn=>fn())}
const subscribeCover=(fn:()=>void)=>{coverListeners.add(fn);return()=>{coverListeners.delete(fn)}};
export function resetContextHints(){void load().then(()=>{live.clear();store.reset();persist()})}
export function useContextHint(id:HintId,enabled=true){
 const focused=useIsFocused(),generation=useSyncExternalStore(store.subscribe,store.generation,store.generation),[visible,setVisible]=useState(false),hidden=useSyncExternalStore(subscribeCover,()=>covered,()=>covered);
 // A hint given out stays for the rest of this launch until closed, so a screen that remounts,
 // or a tab that reported focus while hidden, cannot use it up before it is seen.
 useEffect(()=>{let active=true;if(!enabled||!focused||hidden){setVisible(false);return}void load().then(()=>{if(!active)return;if(!store.seen(id)){store.mark(id);persist();live.add(id)}setVisible(live.has(id))});return()=>{active=false}},[id,enabled,focused,generation,hidden]);
 return {visible,dismiss:()=>{live.delete(id);setVisible(false)}};
}
const live=new Set<HintId>();
