const KEY='speakrecall-mcp-consent'
const valid=(value:string|null)=>Boolean(value&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))
export function consentRoute(location:Pick<Location,'hash'>,storage?:Pick<Storage,'getItem'|'setItem'>):string|null{
 const value=new URLSearchParams(location.hash.slice(1)).get('mcp-consent')
 if(valid(value)){try{storage?.setItem(KEY,value!)}catch{/* The current URL still works. */}return value}
 try{const saved=storage?.getItem(KEY)??null;return valid(saved)?saved:null}catch{return null}
}
export function clearConsent(storage?:Pick<Storage,'removeItem'>){try{storage?.removeItem(KEY)}catch{/* Optional storage. */}}
export function browserConsentStorage(){try{return window.sessionStorage}catch{return undefined}}
