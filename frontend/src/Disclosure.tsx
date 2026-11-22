import {uiText as t,useUiLanguage} from "./uiLanguage";
import ScreenFrame from './ScreenFrame'
import {useState} from 'react'
import GlassSheet from './GlassSheet'
import type {ReactNode} from 'react'

// Keep optional content out of the main screen without discarding field state.
export default function Disclosure({title,children,triggerContent,triggerClassName,onOpen,initialOpen=false}:{title:string;children:ReactNode|((close:()=>void)=>ReactNode);triggerContent?:ReactNode;triggerClassName?:string;onOpen?:()=>void;initialOpen?:boolean}){
 useUiLanguage();
 const [open,setOpen]=useState(initialOpen)
 return <><button type="button" className={triggerClassName??"text-button disclosure-trigger"} aria-label={triggerContent?title:undefined} aria-haspopup="dialog" aria-expanded={open} onClick={()=>{onOpen?.();setOpen(true)}}>{triggerContent??<>{t(title)} <span aria-hidden="true">↗</span></>}</button><GlassSheet open={open} title={t(title)} className="detail-dialog" onClose={()=>setOpen(false)}><div className="dialog-content"><ScreenFrame>{typeof children==='function'?children(()=>setOpen(false)):children}</ScreenFrame></div></GlassSheet></>
}
