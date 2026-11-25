import {aiConsentKey,createAiConsent} from '../../shared/aiConsent.ts'
type Host={owner:string;ask:()=>Promise<boolean>}
let host:Host|null=null
export function setAiConsentHost(value:Host|null){host=value}
const consent=createAiConsent({
 read:owner=>localStorage.getItem(aiConsentKey(owner)),
 write:(owner,value)=>localStorage.setItem(aiConsentKey(owner),value),
 remove:owner=>localStorage.removeItem(aiConsentKey(owner)),
},async owner=>host?.owner===owner?host.ask():false)
/** The app always mounts a host. Without one (fixtures and tests) there is no account to ask. */
export async function requireAiConsent(){
 const current=host
 if(!current)return
 await consent.require(current.owner)
 if((host as Host|null)?.owner!==current.owner)throw new Error('ログイン状態が変わりました。')
}
export const withdrawAiConsent=(owner:string)=>consent.withdraw(owner)
