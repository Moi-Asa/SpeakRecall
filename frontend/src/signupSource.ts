/** Remembers the first campaign link (UTM) a visitor arrived from, and sends it once after a new account signs in. */
export const SIGNUP_SOURCE_KEY='speakrecall.signup-source.v1'
const KEEP_DAYS=30
const FIELDS={source:'utm_source',medium:'utm_medium',campaign:'utm_campaign',content:'utm_content',term:'utm_term',referrer:'from'} as const
export type SignupSource={source?:string;medium?:string;campaign?:string;content?:string;term?:string;referrer?:string;landing_path:string;first_seen_at:string}
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>

/** Campaign labels only: an address or a long number is never kept. */
function label(value:string|null){
 const text=(value??'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,100)
 return text&&!/@|\d{7,}/.test(text)?text:undefined
}

export function readSignupSource(url:string,now=new Date()):SignupSource|null{
 let parsed:URL;try{parsed=new URL(url)}catch{return null}
 const found:Partial<SignupSource>={}
 for(const [field,param] of Object.entries(FIELDS)){const value=label(parsed.searchParams.get(param));if(value)found[field as keyof typeof FIELDS]=value}
 if(!Object.keys(found).length)return null
 return {...found,landing_path:parsed.pathname.slice(0,200)||'/',first_seen_at:now.toISOString()}
}

/** First touch wins until it is sent or 30 days pass. */
export function rememberSignupSource(storage:Store,url:string,now=new Date()){
 try{
  if(pendingSignupSource(storage,now))return
  const found=readSignupSource(url,now);if(found)storage.setItem(SIGNUP_SOURCE_KEY,JSON.stringify(found))
 }catch{/* Storage may be blocked; the app works without it. */}
}

export function pendingSignupSource(storage:Store,now=new Date()):SignupSource|null{
 try{
  const value=JSON.parse(storage.getItem(SIGNUP_SOURCE_KEY)??'null') as SignupSource|null
  if(!value||typeof value.first_seen_at!=='string')return null
  if(now.getTime()-new Date(value.first_seen_at).getTime()>KEEP_DAYS*86400000){storage.removeItem(SIGNUP_SOURCE_KEY);return null}
  return value
 }catch{return null}
}

export function forgetSignupSource(storage:Store){try{storage.removeItem(SIGNUP_SOURCE_KEY)}catch{/* blocked storage */}}

/** Sends once per signed-in account. The server decides whether the account is new enough. */
export async function sendSignupSource(storage:Store,send:(value:SignupSource)=>Promise<unknown>,now=new Date()){
 const value=pendingSignupSource(storage,now);if(!value)return
 try{await send(value);forgetSignupSource(storage)}
 catch{/* Kept for the next sign-in; dropped after 30 days. */}
}
