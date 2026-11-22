import {useUiLanguage} from "./uiLanguage";
import {useId} from 'react'
import GlassSheet from './GlassSheet'
import type {ReactNode} from 'react'

type Props={label:string;open:boolean;onOpenChange:(open:boolean)=>void;contentKey:string;children:ReactNode}
export default function RowActions({label,open,onOpenChange,contentKey,children}:Props){
 useUiLanguage();
 const id=useId()
 return <><button className="phrase-menu-toggle" aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>onOpenChange(!open)} onKeyDown={event=>{if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();onOpenChange(true)}}}>…</button><GlassSheet initialFocus="content" open={open} id={id} title={label} className="phrase-row-menu" contentKey={contentKey} onClose={()=>onOpenChange(false)} onKeyDown={event=>{
 if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return
 const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
 if(!buttons.length)return
 event.preventDefault()
 const index=buttons.indexOf(document.activeElement as HTMLButtonElement)
 const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length
 buttons[next].focus()
 }}>{children}</GlassSheet></>
}
