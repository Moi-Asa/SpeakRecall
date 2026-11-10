import * as ExpoCrypto from 'expo-crypto'
// Supabase PKCE must use native randomness and SHA-256, never its plain fallback.
export function installPkceCrypto(){
 if(typeof globalThis.crypto==='undefined')Object.defineProperty(globalThis,'crypto',{value:{getRandomValues:ExpoCrypto.getRandomValues},configurable:true})
 if(!globalThis.crypto.subtle)Object.defineProperty(globalThis.crypto,'subtle',{value:{digest:async(algorithm:string|{name:string},data:BufferSource)=>{
  if((typeof algorithm==='string'?algorithm:algorithm.name).toUpperCase()!=='SHA-256')throw new Error('Unsupported digest')
  return ExpoCrypto.digest(ExpoCrypto.CryptoDigestAlgorithm.SHA256,data)
 }},configurable:true})
}
