import {isPublicSupabaseKey} from '../../../shared/publicConfig.ts'
export function validatePublicConfig(api:string,url:string,key:string,development=false){
 try{
  const target=new URL(api),auth=new URL(url)
  const local=/^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(target.hostname)
  if(target.username||target.password||target.search||target.hash||(target.protocol!=='https:'&&!(development&&local&&target.protocol==='http:')))return false
  if(auth.protocol!=='https:'||auth.username||auth.password||auth.pathname!=='/'||auth.search||auth.hash)return false
  return isPublicSupabaseKey(key)
 }catch{return false}
}
