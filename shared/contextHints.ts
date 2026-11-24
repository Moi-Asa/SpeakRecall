export const HINTS_KEY='speakrecall.context-hints.v1';
export type HintId='navigation'|'review'|'swipe'|'generation';
const ids:HintId[]=['navigation','review','swipe','generation'];
export const hintText:Record<HintId,string>={navigation:'下のタブから復習・追加・一覧を開けます。',review:'声に出してから「答えを見る」。評価は記録前に選び直せます。',swipe:'左にスワイプで削除。10秒以内なら元に戻せます。',generation:'教材はバックグラウンドで準備します。ほかのフレーズも追加できます。'};
export function createHintStore(raw:string|null=null){
 const seen=new Set<HintId>();let generation=0;const listeners=new Set<()=>void>();
 function hydrate(value:string|null){try{const data=JSON.parse(value??'null');if(data?.version===1&&Array.isArray(data.seen))for(const id of data.seen)if(ids.includes(id))seen.add(id)}catch{/* Corrupt preferences never block learning. */}}
 hydrate(raw);
 return {hydrate,seen:(id:HintId)=>seen.has(id),mark:(id:HintId)=>{seen.add(id)},serialize:()=>JSON.stringify({version:1,seen:[...seen]}),generation:()=>generation,subscribe:(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn)}},reset:()=>{seen.clear();generation++;listeners.forEach(fn=>fn())}};
}
