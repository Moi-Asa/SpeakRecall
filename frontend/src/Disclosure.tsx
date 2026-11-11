import {uiText as t,useUiLanguage} from "./uiLanguage";
import ScreenFrame from './ScreenFrame'
import {useId,useLayoutEffect,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import {createPortal} from 'react-dom'

// Keep optional content out of the main screen without discarding field state.
export default function Disclosure({title,children,triggerContent,triggerClassName,onOpen,initialOpen=false}:{title:string;children:ReactNode|((close:()=>void)=>ReactNode);triggerContent?:ReactNode;triggerClassName?:string;onOpen?:()=>void;initialOpen?:boolean}){
 useUiLanguage();
 const [open,setOpen]=useState(initialOpen),dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),id=useId()
 useLayoutEffect(()=>{
  if(!open||!dialog.current)return
  const element=dialog.current,button=trigger.current
  element.showModal()
  const previous=document.body.style.overflow;document.body.style.overflow='hidden'
  return()=>{element.close();document.body.style.overflow=previous;if(button?.isConnected)button.focus({preventScroll:true})}
 },[open])
 return <><button ref={trigger} type="button" className={triggerClassName??"text-button disclosure-trigger"} aria-label={triggerContent?title:undefined} aria-haspopup="dialog" aria-expanded={open} onClick={()=>{onOpen?.();setOpen(true)}}>{triggerContent??<>{t(title)} <span aria-hidden="true">↗</span></>}</button>{open&&createPortal(<dialog ref={dialog} className="detail-dialog" aria-labelledby={id} onCancel={e=>{e.preventDefault();setOpen(false)}} onKeyDown={e=>{
 if(e.key!=='Tab')return
 const items=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]')).filter(item=>item.getClientRects().length>0)
 const first=items[0],last=items[items.length-1]
 if(first&&e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
 else if(last&&!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 }} onClick={e=>{if(e.target!==e.currentTarget)return;const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)setOpen(false)}}><header><h2 id={id}>{t(title)}</h2><button type="button" className="text-button" onClick={()=>setOpen(false)}>{t("閉じる")}</button></header><div className="dialog-content"><ScreenFrame>{typeof children==='function'?children(()=>setOpen(false)):children}</ScreenFrame></div></dialog>,document.body)}</>
}
