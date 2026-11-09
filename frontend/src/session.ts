let tokenProvider:(owner?:string)=>Promise<string|null>=async()=>null
export function setTokenProvider(provider:(owner?:string)=>Promise<string|null>){tokenProvider=provider}
export async function sessionHeaders(owner?:string):Promise<Record<string,string>>{
  const token=await tokenProvider(owner)
  return token?{Authorization:`Bearer ${token}`} : {}
}
