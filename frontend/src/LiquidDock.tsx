import {type ReactNode,useRef} from 'react';
import {dockIndex} from '../../shared/glassInteraction';
type Item={id:string;label:string;icon?:ReactNode;onSelect:()=>void};
export default function LiquidDock({items,selected,label,embedded=false}:{items:Item[];selected:number;label:string;embedded?:boolean}){
 const buttons=useRef<Array<HTMLButtonElement|null>>([]),index=dockIndex(selected,items.length);
 return <nav className={`bottom-nav liquid-dock ${embedded?'dock-embedded':''}`} aria-label={label}><div className="bottom-nav-inner" style={{'--dock-index':index,'--dock-count':items.length} as React.CSSProperties}>
  <span className="liquid-dock-highlight" aria-hidden="true"><span key={index} className="liquid-dock-stretch"/></span>
  {items.map((item,i)=><button key={item.id} ref={el=>{buttons.current[i]=el}} aria-current={i===index?'page':undefined} onClick={item.onSelect} onKeyDown={event=>{
   const target=event.key==='ArrowRight'?(i+1)%items.length:event.key==='ArrowLeft'?(i-1+items.length)%items.length:event.key==='Home'?0:event.key==='End'?items.length-1:null;
   if(target===null)return;event.preventDefault();buttons.current[target]?.focus();items[target].onSelect();
  }}>{item.icon}{item.label}</button>)}
 </div></nav>;
}
