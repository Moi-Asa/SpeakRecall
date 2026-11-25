import {decodePhraseStore} from './phraseStorage.ts'
import {forgetVoiceAccess,voiceAccessKey} from '../../shared/voiceAccessCache.ts'
import type {StoredPhrase} from './phraseStorage'
import type {Usage} from './cloudApi'
const key=(owner:string)=>`speakrecall.library.v1.${owner}`
export function cachedLibrary(storage:Storage,owner:string):{phrases:StoredPhrase[];usage:Usage|null}|null{
 try{
  const data=JSON.parse(storage.getItem(key(owner))??'null')
  if(data?.owner!==owner||data.version!==1)return null
  const phrases=decodePhraseStore({version:1,phrases:data.phrases})
  return {phrases,usage:data.usage??null}
 }catch{return null}
}
export function cacheLibrary(storage:Storage,owner:string,phrases:StoredPhrase[],usage:Usage|null){
 try{storage.setItem(key(owner),JSON.stringify({version:1,owner,phrases,usage}))}catch{/* Cache failure must not prevent cloud saves. */}
}
export function clearLibraryCache(storage:Storage,owner:string){forgetVoiceAccess(owner);try{storage.removeItem(key(owner));storage.removeItem(voiceAccessKey(owner))}catch{/* Storage may be disabled. */}}
