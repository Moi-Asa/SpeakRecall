// Snapshots contain the entire session, with stable event IDs. Coalesce unsent
// snapshots and serialize requests so an older response cannot overwrite a newer one.
export type SaveStatus = 'saving' | 'saved' | 'error'
export function historySaveQueue<T>(save: (snapshot:T)=>Promise<void>, notify:(status:SaveStatus,snapshot:T,error?:unknown)=>void) {
  let latest:{key:string;value:T}|undefined, savedKey:string|undefined
  let running=false, failed=false, disposed=false
  async function drain() {
    if(running||failed||disposed||!latest||latest.key===savedKey)return
    running=true
    notify('saving',latest.value)
    try {
      while(!disposed&&latest&&latest.key!==savedKey) {
        const current=latest
        await save(current.value)
        savedKey=current.key
      }
      if(!disposed&&latest)notify('saved',latest.value)
    } catch(error) {
      failed=true
      if(!disposed&&latest)notify('error',latest.value,error)
    } finally {running=false}
  }
  return {
    enqueue(key:string,value:T) {
      if(disposed||key===latest?.key)return
      latest={key,value};void drain()
    },
    retry() {if(disposed||running)return;failed=false;void drain()},
    dispose() {disposed=true},
  }
}
