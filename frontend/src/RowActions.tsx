import {uiText as t,useUiLanguage} from "./uiLanguage";
import {useId,useLayoutEffect,useRef} from 'react'
import type {ReactNode} from 'react'
import {createPortal} from 'react-dom'

type Props={label:string;open:boolean;onOpenChange:(open:boolean)=>void;contentKey:string;children:ReactNode}
export default function RowActions({label,open,onOpenChange,contentKey,children}:Props){
 useUiLanguage();
 const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDialogElement>(null),id=useId()
 useLayoutEffect(()=>{
  if(!open||!panel.current)return
  const menu=panel.current,button=trigger.current
  menu.showModal()
  const previousOverflow=document.body.style.overflow
  document.body.style.overflow='hidden'
  return()=>{menu.close();document.body.style.overflow=previousOverflow;if(button?.isConnected)button.focus({preventScroll:true})}
 },[open])
 useLayoutEffect(()=>{if(open)panel.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true})},[open,contentKey])
 return <><button ref={trigger} className="phrase-menu-toggle" aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>onOpenChange(!open)} onKeyDown={event=>{if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();onOpenChange(true)}}}>…</button>{open&&createPortal(<dialog ref={panel} id={id} className="phrase-row-menu" aria-label={label} onCancel={event=>{event.preventDefault();onOpenChange(false)}} onClick={event=>{if(event.target===event.currentTarget){const bounds=event.currentTarget.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)onOpenChange(false)}}} onKeyDown={event=>{
 if(event.key==='Tab'){
  const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
  const first=buttons[0],last=buttons[buttons.length-1]
  if(first&&event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
  else if(last&&!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
  return
 }
 if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return
 const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
 if(!buttons.length)return
 event.preventDefault()
 const index=buttons.indexOf(document.activeElement as HTMLButtonElement)
 const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length
 buttons[next].focus()
 }}><div className="sheet-handle" aria-hidden="true"/>{children}<button className="sheet-close" onClick={()=>onOpenChange(false)}>{t("閉じる")}</button></dialog>,document.body)}</>
}
