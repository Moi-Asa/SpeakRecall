export const MOBILE_AUTH_SCHEME='speakrecall'
export const MOBILE_AUTH_CALLBACK='speakrecall://auth/callback'
export function isPublicSupabaseKey(value:string):boolean{
 if(value.startsWith('sb_publishable_'))return value.length>15
 if(!value.startsWith('eyJ'))return false
 try{const body=value.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(body.padEnd(Math.ceil(body.length/4)*4,'='))).role==='anon'}catch{return false}
}
export function mobileCallbackCode(value:string):string|null{
 try{
  const url=new URL(value),expected=new URL(MOBILE_AUTH_CALLBACK)
  if(url.protocol!==expected.protocol||url.host!==expected.host||url.pathname!==expected.pathname||url.username||url.password||url.hash)return null
  if(url.searchParams.has('error'))throw new Error('認証がキャンセルされたか、許可されませんでした。')
  const codes=url.searchParams.getAll('code');return codes.length===1&&codes[0].length>0&&codes[0].length<=2048?codes[0]:null
 }catch(error){if(error instanceof Error&&error.message.startsWith('認証が'))throw error;return null}
}
