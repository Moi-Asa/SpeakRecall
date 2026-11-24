import {useEffect,useState,useSyncExternalStore} from 'react';
import {useIsFocused} from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {createHintStore,HINTS_KEY,type HintId} from '../../../shared/contextHints';
const store=createHintStore();let ready:Promise<void>|null=null;
function load(){return ready??=AsyncStorage.getItem(HINTS_KEY).then(value=>{store.hydrate(value)}).catch(()=>{})}
function persist(){void AsyncStorage.setItem(HINTS_KEY,store.serialize()).catch(()=>{})}
export function resetContextHints(){void load().then(()=>{store.reset();persist()})}
export function useContextHint(id:HintId,enabled=true){
 const focused=useIsFocused(),generation=useSyncExternalStore(store.subscribe,store.generation,store.generation),[visible,setVisible]=useState(false);
 useEffect(()=>{let active=true;if(!enabled||!focused){setVisible(false);return}void load().then(()=>{if(!active)return;setVisible(!store.seen(id));store.mark(id);persist()});return()=>{active=false}},[id,enabled,focused,generation]);
 return {visible,dismiss:()=>setVisible(false)};
}
