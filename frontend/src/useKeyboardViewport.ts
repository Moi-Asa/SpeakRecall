import {useEffect} from 'react'
import {keyboardLift,keyboardVisible} from './keyboardViewport'

export default function useKeyboardViewport(){
 useEffect(()=>{
  const viewport=window.visualViewport,root=document.documentElement
  let layoutHeight=window.innerHeight,width=window.innerWidth,lift=0,frame=0
  const update=()=>{
   const height=viewport?.height??window.innerHeight
   const focused=document.activeElement
   const editing=focused instanceof HTMLTextAreaElement||(focused instanceof HTMLInputElement&&!['checkbox','radio','button','submit'].includes(focused.type))||focused instanceof HTMLElement&&focused.isContentEditable
   if(Math.abs(window.innerWidth-width)>80){width=window.innerWidth;layoutHeight=window.innerHeight;lift=0}
   const open=keyboardVisible(layoutHeight,height,editing)
   if(!open&&!editing){layoutHeight=window.innerHeight;lift=0}
   root.classList.toggle('keyboard-open',open)
   root.style.setProperty('--app-height',`${open?layoutHeight:height}px`)
   root.style.setProperty('--visible-height',`${height}px`)
   // Dialogs already size themselves to the visible viewport.
   if(open&&focused instanceof HTMLElement&&!focused.closest('dialog')){
    lift=keyboardLift(focused.getBoundingClientRect().bottom,(viewport?.offsetTop??0)+height,lift)
   }else lift=0
   root.style.setProperty('--keyboard-shift',`${-lift}px`)
  }
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update)}
  update()
  viewport?.addEventListener('resize',schedule);viewport?.addEventListener('scroll',schedule)
  window.addEventListener('resize',schedule);document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule)
  return()=>{
   cancelAnimationFrame(frame);viewport?.removeEventListener('resize',schedule);viewport?.removeEventListener('scroll',schedule)
   window.removeEventListener('resize',schedule);document.removeEventListener('focusin',schedule);document.removeEventListener('focusout',schedule)
   root.classList.remove('keyboard-open');for(const name of ['--app-height','--visible-height','--keyboard-shift'])root.style.removeProperty(name)
  }
 },[])
}
