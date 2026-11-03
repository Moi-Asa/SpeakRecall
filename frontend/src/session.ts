let tokenProvider:()=>Promise<string|null>=async()=>null
export function setTokenProvider(provider:()=>Promise<string|null>){tokenProvider=provider}
export async function sessionHeaders():Promise<Record<string,string>>{
  const token=await tokenProvider()
  return token?{Authorization:`Bearer ${token}`} : {}
}
