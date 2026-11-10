import AsyncStorage from '@react-native-async-storage/async-storage'
import {saveSession,restoreSession,sessionKey,clearSession} from '../../../shared/domain/practiceSessionStorage'
import type {SessionKind} from '../../../shared/domain/practiceSessionStorage'
import type {StoredPhrase} from '../../../shared/domain/phraseStorage'
import type {PracticeState} from '../../../shared/domain/practiceModel'
const writes=new Map<string,Promise<unknown>>()
function serial<T>(key:string,task:()=>Promise<T>){const result=(writes.get(key)??Promise.resolve()).catch(()=>{}).then(task);writes.set(key,result);return result}
export function getCheckpoint(owner:string,kind:SessionKind){return serial(sessionKey(owner,kind),()=>AsyncStorage.getItem(sessionKey(owner,kind)))}
export function restoreCheckpoint(raw:string|null,owner:string,kind:SessionKind,cards:StoredPhrase[],scheduled:boolean){
 try{const id=JSON.parse(raw??'null')?.phraseId,card=cards.find(c=>c.id===id);if(!card)return null;const restored=restoreSession({getItem:()=>raw,setItem:()=>{}},owner,kind,card,scheduled);return restored?{card,...restored}:null}catch{return null}
}
export function setCheckpoint(owner:string,kind:SessionKind,card:StoredPhrase,scheduled:boolean,sid:string,state:PracticeState){
 let raw='';saveSession({getItem:()=>null,setItem:(_key,value)=>{raw=value}},owner,kind,card,scheduled,sid,state)
 return serial(sessionKey(owner,kind),()=>AsyncStorage.setItem(sessionKey(owner,kind),raw))
}
export function removeCheckpoint(owner:string,kind:SessionKind){let raw='';clearSession({getItem:()=>null,setItem:(_key,value)=>{raw=value}},owner,kind);return serial(sessionKey(owner,kind),()=>AsyncStorage.setItem(sessionKey(owner,kind),raw))}
