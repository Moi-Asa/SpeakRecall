export const DELETE_REVEAL = 88;
export const UNDO_WINDOW = 10_000;
export function horizontalIntent(dx:number,dy:number){return Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)*1.4}
export function swipeOffset(x:number){return Math.max(-DELETE_REVEAL,Math.min(0,x))}
export function snapSwipe(x:number,velocity:number){
 if(velocity>0.45)return 0;
 return x < -12 && velocity < -0.45 || x <= -DELETE_REVEAL*0.45 ? -DELETE_REVEAL : 0;
}

type Clock={now:()=>number;set:(fn:()=>void,ms:number)=>unknown;clear:(id:unknown)=>void};
type Entry<T>={item:T;undoable:boolean;remaining:number;deadline:number;timer?:unknown;paused:boolean};
/** Items stay in the source collection until the undo window ends. No restore API is needed. */
export function createDeletionQueue<T extends {id:string}>(commit:(item:T)=>Promise<void>,clock:Clock={now:()=>Date.now(),set:(fn,ms)=>setTimeout(fn,ms),clear:id=>clearTimeout(id as ReturnType<typeof setTimeout>)}){
 const entries=new Map<string,Entry<T>>(),listeners=new Set<()=>void>();
 let error=false,snapshot:{entries:ReadonlyArray<{item:T;undoable:boolean}>;error:boolean}={entries:[],error:false};
 const emit=()=>{snapshot={entries:Array.from(entries.values(),e=>({item:e.item,undoable:e.undoable})),error};listeners.forEach(fn=>fn())};
 const finalize=async(id:string)=>{
  const entry=entries.get(id);if(!entry||!entry.undoable||entry.paused)return;
  entry.undoable=false;emit();
  try{await commit(entry.item)}catch{error=true}
  finally{entries.delete(id);emit()}
 };
 const arm=(id:string,entry:Entry<T>)=>{entry.deadline=clock.now()+entry.remaining;entry.timer=clock.set(()=>{void finalize(id)},entry.remaining)};
 return {
  subscribe:(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn)}},
  getSnapshot:()=>snapshot,
  stage:(item:T)=>{if(entries.has(item.id))return;error=false;const entry:Entry<T>={item,undoable:true,remaining:UNDO_WINDOW,deadline:0,paused:false};entries.set(item.id,entry);arm(item.id,entry);emit()},
  undoAll:()=>{for(const [id,entry] of entries){if(!entry.undoable)continue;if(!entry.paused&&clock.now()>=entry.deadline){void finalize(id);continue}clock.clear(entry.timer);entries.delete(id)}emit()},
  pause:()=>{for(const [id,entry] of entries){if(!entry.undoable||entry.paused)continue;if(clock.now()>=entry.deadline){void finalize(id);continue}entry.remaining=Math.max(0,entry.deadline-clock.now());entry.paused=true;clock.clear(entry.timer)}},
  resume:()=>{for(const [id,entry] of entries){if(!entry.undoable||!entry.paused)continue;entry.paused=false;arm(id,entry)}},
  cancelPending:()=>{for(const [id,entry] of entries){if(!entry.undoable)continue;clock.clear(entry.timer);entries.delete(id)}emit()},
 };
}
