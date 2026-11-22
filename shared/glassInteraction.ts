import {designTokens} from './designTokens.ts';
export function dismissSheet(dx:number,dy:number,velocityY:number){
 return dy>0&&dy>Math.abs(dx)*1.4&&(dy>=designTokens.motion.sheetThreshold||(dy>16&&velocityY>.7));
}
export function dockIndex(index:number,count:number){return count>0?Math.max(0,Math.min(count-1,Number.isFinite(index)?Math.trunc(index):0)):0}
export function allowGlassLayer(available:boolean,ancestor:boolean,enabled=true){return available&&!ancestor&&enabled}
/** Lock once across nested dialogs and restore exactly the pre-dialog overflow. */
export function createScrollLock(style:{overflow:string}){
 let count=0,previous='';
 return ()=>{if(!count)previous=style.overflow;count++;style.overflow='hidden';let released=false;return()=>{if(released)return;released=true;if(--count===0)style.overflow=previous}};
}
