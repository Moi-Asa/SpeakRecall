/** An unexpected answer is an error, never "on". */
export function capturePreference(data:unknown):boolean{
 if(!data||typeof data!=='object')throw new Error('Invalid setting')
 const p=data as Record<string,unknown>
 if(typeof p.enabled!=='boolean'||p.mode!=='conversation_end'||p.max_phrases!==3)throw new Error('Invalid setting')
 return p.enabled
}
