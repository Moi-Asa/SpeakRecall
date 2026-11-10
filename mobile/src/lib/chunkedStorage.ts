export type EncryptedStore={getItemAsync:(key:string)=>Promise<string|null>;setItemAsync:(key:string,value:string)=>Promise<void>;deleteItemAsync:(key:string)=>Promise<void>}
type Index={version:1;id:string;count:number}
// Chunks remain below the historical iOS Keychain value limit, including Unicode.
export function chunkedStorage(store:EncryptedStore,id:()=>string){
 let chain:Promise<unknown>=Promise.resolve()
 const serial=<T>(operation:()=>Promise<T>)=>{const result=chain.then(operation);chain=result.catch(()=>{});return result}
 const indexKey=(key:string)=>key+'.index'
 async function index(key:string):Promise<Index|null>{
  const value=await store.getItemAsync(indexKey(key));if(value===null)return null
  const data=JSON.parse(value)
  if(data?.version!==1||!/^[-a-zA-Z0-9]+$/.test(data.id)||!Number.isInteger(data.count)||data.count<1||data.count>256)throw new Error('セッション保存情報を読み込めません。')
  return data
 }
 const chunkKey=(key:string,data:Index,i:number)=>`${key}.${data.id}.${i}`
 const cleanup=async(key:string,data:Index)=>{await Promise.all(Array.from({length:data.count},(_,i)=>store.deleteItemAsync(chunkKey(key,data,i)).catch(()=>{})))}
 return {
  getItem:(key:string)=>serial(async()=>{const data=await index(key);if(!data)return null;const chunks=await Promise.all(Array.from({length:data.count},(_,i)=>store.getItemAsync(chunkKey(key,data,i))));if(chunks.some(chunk=>chunk===null))throw new Error('セッションを復元できません。');return chunks.join('')}),
  setItem:(key:string,value:string)=>serial(async()=>{
   const points=Array.from(value),chunks=Array.from({length:Math.max(1,Math.ceil(points.length/400))},(_,i)=>points.slice(i*400,(i+1)*400).join(''))
   if(chunks.length>256)throw new Error('セッションが保存上限を超えています。')
   const old=await index(key),next:Index={version:1,id:id(),count:chunks.length}
   try{for(let i=0;i<chunks.length;i++)await store.setItemAsync(chunkKey(key,next,i),chunks[i]);await store.setItemAsync(indexKey(key),JSON.stringify(next))}
   catch(error){await cleanup(key,next);throw error}
   if(old)await cleanup(key,old)
  }),
  removeItem:(key:string)=>serial(async()=>{const old=await index(key);await store.deleteItemAsync(indexKey(key));if(old)await cleanup(key,old)})
 }
}
