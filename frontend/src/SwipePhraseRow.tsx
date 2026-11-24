import {phraseTransitionName} from './phraseTransition';
import {useEffect,useRef} from 'react';
import type {ReactNode} from 'react';
import {DELETE_REVEAL,horizontalIntent,snapSwipe,swipeOffset} from '../../shared/swipeDeletion';
import {uiText as t} from './uiLanguage';
import type {Mastery} from './mastery';

export default function SwipePhraseRow({level,levelLabel,japanese,english,children,open,pending,onOpen,onDelete,onDeleteKey,onDetail,phraseId}:{level?:Mastery;levelLabel?:string;japanese:string;english:string;children:ReactNode;open:boolean;pending:boolean;onOpen:(open:boolean)=>void;onDelete:()=>void;onDeleteKey:()=>void;onDetail?:()=>void;phraseId?:string}){
 const row=useRef<HTMLTableRowElement>(null),offset=useRef(0),suppressClick=useRef(false);
 const gesture=useRef<{id:number;x:number;y:number;lastX:number;time:number;velocity:number;start:number;locked:boolean}|null>(null);
 function move(x:number){offset.current=x;row.current?.style.setProperty('--swipe-x',`${x}px`)}
 function settle(target:number){row.current?.classList.remove('dragging');move(target)}
 useEffect(()=>{settle(open&&!pending?-DELETE_REVEAL:0)},[open,pending]);
 return <tr data-phrase-id={phraseId} ref={row} className={`swipe-phrase${pending?' pending-delete':''}`} tabIndex={pending?-1:0} inert={pending}
  aria-label={[japanese,english,levelLabel].filter(Boolean).join(' · ')} onKeyDown={event=>{
   if(event.target!==event.currentTarget)return;
   if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();onDeleteKey()}
   if((event.key==='Enter'||event.key===' ')&&onDetail){event.preventDefault();onDetail()}
   if(event.key==='Escape')onOpen(false);
  }} onClick={event=>{if(onDetail&&!(event.target as HTMLElement).closest('button,a,input,textarea'))onDetail()}} onClickCapture={event=>{if(suppressClick.current){event.preventDefault();event.stopPropagation();suppressClick.current=false}}}
  onPointerDown={event=>{
   suppressClick.current=false;
   if(pending||!event.isPrimary||event.button!==0||(event.target as HTMLElement).closest('button,a,input,textarea'))return;
   gesture.current={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,time:event.timeStamp,velocity:0,start:offset.current,locked:false};
  }} onPointerMove={event=>{
   const g=gesture.current;if(!g||g.id!==event.pointerId)return;
   const dx=event.clientX-g.x,dy=event.clientY-g.y;
   if(!g.locked){
    if(Math.abs(dy)>10&&!horizontalIntent(dx,dy)){gesture.current=null;return}
    if(!horizontalIntent(dx,dy))return;
    g.locked=true;event.currentTarget.setPointerCapture(event.pointerId);row.current?.classList.add('dragging');
   }
   const elapsed=event.timeStamp-g.time;
   if(elapsed>0)g.velocity=(event.clientX-g.lastX)/elapsed;
   g.time=event.timeStamp;g.lastX=event.clientX;
   move(swipeOffset(g.start+dx));
  }} onPointerUp={event=>{
   const g=gesture.current;gesture.current=null;if(!g?.locked)return;
   const velocity=event.timeStamp-g.time>100?0:g.velocity,target=snapSwipe(offset.current,velocity);
   suppressClick.current=true;settle(target);onOpen(target!==0);
  }} onPointerCancel={()=>{gesture.current=null;settle(0);onOpen(false)}}>
  <td><div className="row-collapse"><div className="row-clip"><div className="phrase-cell-front" title={japanese} style={phraseId?{viewTransitionName:phraseTransitionName(phraseId)}:undefined}>{level&&<i className={`mastery-mark mastery-${level}-mark`} title={levelLabel} aria-hidden="true"/>}<span>{japanese}</span></div></div></div></td>
  <td lang="en"><div className="row-collapse"><div className="row-clip"><div className="phrase-cell-front" title={english}>{english}</div></div></div></td>
  <td className="phrase-menu-cell"><div className="row-collapse"><button className="swipe-delete" tabIndex={open?0:-1} aria-hidden={!open} disabled={!open||pending} aria-label={t('{phrase}を削除',{phrase:japanese})} onClick={onDelete}>{t('削除する')}</button><div className="row-clip"><div className="phrase-cell-front">{children}</div></div></div></td>
 </tr>;
}
