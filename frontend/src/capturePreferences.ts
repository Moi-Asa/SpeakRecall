import {sessionHeaders} from './session.ts'

export function capturePreference(data:unknown):boolean{
 if(!data||typeof data!=='object')throw new Error('Invalid setting')
 const p=data as Record<string,unknown>
 if(typeof p.enabled!=='boolean'||p.mode!=='conversation_end'||p.max_phrases!==3)throw new Error('Invalid setting')
 return p.enabled
}

export async function readCapturePreference(owner:string,signal?:AbortSignal){
 const base=(import.meta.env?.VITE_API_BASE_URL||'http://127.0.0.1:8000').replace(/\/$/,'')
 const response=await fetch(base+'/api/v1/mcp/capture-preferences',{headers:await sessionHeaders(owner),signal,cache:'no-store'})
 if(!response.ok)throw new Error('Unable to load setting')
 return capturePreference(await response.json())
}

export async function writeCapturePreference(owner:string,enabled:boolean){
 const base=(import.meta.env?.VITE_API_BASE_URL||'http://127.0.0.1:8000').replace(/\/$/,'')
 const response=await fetch(base+'/api/v1/mcp/capture-preferences',{method:'PUT',
  headers:{'Content-Type':'application/json',...await sessionHeaders(owner)},body:JSON.stringify({enabled})})
 if(!response.ok)throw new Error('Unable to save setting')
 return capturePreference(await response.json())
}
