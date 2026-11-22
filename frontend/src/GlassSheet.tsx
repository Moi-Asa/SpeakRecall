import {useId,useLayoutEffect,useRef} from 'react';
import type {ReactNode,KeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import {createScrollLock,dismissSheet} from '../../shared/glassInteraction';
import {uiText as t} from './uiLanguage';

const locks=new WeakMap<Document,ReturnType<typeof createScrollLock>>();
type Props={open:boolean;title:string;onClose:()=>void;children:ReactNode;id?:string;className?:string;contentKey?:string;dismissible?:boolean;reduceMotion?:boolean;initialFocus?:'close'|'content';onKeyDown?:(event:KeyboardEvent<HTMLDialogElement>)=>void};
function focusable(panel:Element){return [...panel.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[tabindex]')].filter(el=>!el.matches(':disabled,[tabindex="-1"]')&&!el.closest('[inert]')&&el.getClientRects().length>0)}
function focusContent(dialog:HTMLDialogElement,content:boolean){if(!content){dialog.querySelector<HTMLButtonElement>('.glass-sheet-title button')?.focus({preventScroll:true});return}(focusable(dialog.querySelector('.glass-sheet-content')??dialog)[0]??focusable(dialog)[0])?.focus({preventScroll:true})}
export default function GlassSheet({open,title,onClose,children,id,className='',contentKey='',dismissible=true,reduceMotion=false,initialFocus='close',onKeyDown}:Props){
 const generated=useId(),panel=useRef<HTMLDialogElement>(null),drag=useRef<{x:number;y:number;last:number;time:number;velocity:number}|null>(null);
 useLayoutEffect(()=>{
  const dialog=panel.current;if(!open||!dialog)return;
  const previous=document.activeElement;
  if(!locks.has(document))locks.set(document,createScrollLock(document.body.style));
  const unlock=locks.get(document)!();dialog.showModal();focusContent(dialog,initialFocus==='content');
  return()=>{dialog.close();unlock();if(previous instanceof HTMLElement&&previous.isConnected&&!previous.closest('[inert]'))previous.focus({preventScroll:true})};
 },[open,initialFocus]);
 useLayoutEffect(()=>{if(open&&panel.current)focusContent(panel.current,initialFocus==='content')},[open,contentKey,initialFocus,title]);
 if(!open)return null;
 return createPortal(<dialog ref={panel} id={id??generated} data-reduce-motion={reduceMotion||undefined} className={`glass-sheet ${className}`} aria-label={title}
  onCancel={event=>{event.preventDefault();event.stopPropagation();if(dismissible)onClose()}}
  onClick={event=>{if(event.target!==event.currentTarget||!dismissible)return;const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)onClose()}}
  onKeyDown={event=>{
   onKeyDown?.(event);if(event.defaultPrevented||event.key!=='Tab')return;
   const items=focusable(event.currentTarget),first=items[0],last=items.at(-1);
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
  }}>
  <div className="glass-sheet-header" onPointerDown={event=>{
   if(!dismissible||!event.isPrimary||event.button!==0||(event.target as HTMLElement).closest('button,input,textarea,a'))return;
   drag.current={x:event.clientX,y:event.clientY,last:event.clientY,time:event.timeStamp,velocity:0};event.currentTarget.setPointerCapture(event.pointerId);
  }} onPointerMove={event=>{
   const start=drag.current;if(!start)return;const dy=Math.max(0,event.clientY-start.y),dt=event.timeStamp-start.time;
   if(dt>0)start.velocity=(event.clientY-start.last)/dt;start.last=event.clientY;start.time=event.timeStamp;
   if(dy>Math.abs(event.clientX-start.x)*1.4)panel.current?.style.setProperty('--sheet-drag',`${dy}px`);
  }} onPointerUp={event=>{
   const start=drag.current;drag.current=null;panel.current?.style.removeProperty('--sheet-drag');
   if(start&&dismissible&&dismissSheet(event.clientX-start.x,event.clientY-start.y,event.timeStamp-start.time>100?0:start.velocity))onClose();
  }} onPointerCancel={()=>{drag.current=null;panel.current?.style.removeProperty('--sheet-drag')}}>
   <div className="sheet-handle" aria-hidden="true"/><div className="glass-sheet-title"><h2>{title}</h2><button type="button" onClick={onClose} disabled={!dismissible}>{t('閉じる')}</button></div>
  </div><div className="glass-sheet-content">{children}</div>
 </dialog>,document.body);
}
