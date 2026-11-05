import {useId,useLayoutEffect,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {menuPlacement} from './menuPlacement.ts'

type Props={label:string;open:boolean;onOpenChange:(open:boolean)=>void;contentKey:string;children:ReactNode}
export default function RowActions({label,open,onOpenChange,contentKey,children}:Props){
 const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null),id=useId()
 const close=useRef(onOpenChange)
 useLayoutEffect(()=>{close.current=onOpenChange},[onOpenChange])
 const [position,setPosition]=useState<ReturnType<typeof menuPlacement>|null>(null)
 useLayoutEffect(()=>{
  if(!open)return
  const button=trigger.current,menu=panel.current
  if(!button||!menu)return
  let frame=0
  const update=()=>{
   const viewport=window.visualViewport
   const left=viewport?.offsetLeft??0,top=viewport?.offsetTop??0
   const right=left+(viewport?.width??document.documentElement.clientWidth)
   let bottom=top+(viewport?.height??window.innerHeight)
   const nav=document.querySelector('.bottom-nav')?.getBoundingClientRect()
   if(nav&&nav.top<bottom&&nav.bottom>top)bottom=Math.max(top,nav.top)
   const anchor=button.getBoundingClientRect()
   if(anchor.bottom<=top||anchor.top>=bottom||anchor.right<=left||anchor.left>=right){close.current(false);return}
   // Measure the full content even while its visible height is constrained.
   setPosition(menuPlacement(anchor,{width:180,height:menu.scrollHeight+2},{left,right,top,bottom}))
  }
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update)}
  const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!menu.contains(event.target)&&!button.contains(event.target))close.current(false)}
  const focus=(event:FocusEvent)=>{if(event.target instanceof Node&&!menu.contains(event.target)&&!button.contains(event.target))close.current(false)}
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();close.current(false);button.focus({preventScroll:true})}}
  update()
  const observer=new ResizeObserver(schedule);observer.observe(menu);observer.observe(button)
  const nav=document.querySelector('.bottom-nav');if(nav)observer.observe(nav)
  window.addEventListener('scroll',schedule,true);window.addEventListener('resize',schedule)
  window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule)
  document.addEventListener('pointerdown',outside);document.addEventListener('focusin',focus);document.addEventListener('keydown',escape)
  return()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('scroll',schedule,true);window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',focus);document.removeEventListener('keydown',escape)}
 },[open])
 const ready=position!==null
 useLayoutEffect(()=>{if(open&&ready)panel.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true})},[open,contentKey,ready])
 return <><button ref={trigger} className="phrase-menu-toggle" aria-label={label} aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>{setPosition(null);onOpenChange(!open)}} onKeyDown={event=>{if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();onOpenChange(true)}}}>…</button>{open&&createPortal(<div ref={panel} id={id} className="phrase-row-menu" role="group" aria-label="フレーズの操作" style={position?{left:position.left,top:position.top,width:position.width,maxHeight:position.maxHeight}:{visibility:'hidden',left:0,top:0}} onKeyDown={event=>{
 if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return
 const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
 if(!buttons.length)return
 event.preventDefault()
 const index=buttons.indexOf(document.activeElement as HTMLButtonElement)
 const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length
 buttons[next].focus()
 }}>{children}</div>,document.body)}</>
}
