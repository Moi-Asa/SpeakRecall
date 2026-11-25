import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {uiText as t,useUiLanguage} from './uiLanguage'
import {TOUR_KEY,tourBeats,tourCaptions,tourDays,tourEnd,tourNext,tourPhrase,tourProgress,tourRest,tourScenes,tourTranslated,tourTyped} from '../../shared/tour'
import type {TourScene} from '../../shared/tour'
import {tourListeners} from './tourControl'
/** Without storage it would return on every visit, so it is left out. */
function unseen(){try{localStorage.setItem(TOUR_KEY+'.probe','1');localStorage.removeItem(TOUR_KEY+'.probe');return localStorage.getItem(TOUR_KEY)!=='seen'}catch{return false}}
export default function TourGate(){
 const [shown,setShown]=useState(unseen)
 useEffect(()=>{const show=()=>setShown(true);tourListeners.add(show);return()=>{tourListeners.delete(show)}},[])
 return shown?<Tour onClose={()=>{setShown(false);try{localStorage.setItem(TOUR_KEY,'seen')}catch{/* Optional. */}}}/>:null
}
function Tour({onClose}:{onClose:()=>void}){
 useUiLanguage()
 const [still]=useState(()=>matchMedia('(prefers-reduced-motion:reduce)').matches)
 const [position,setPosition]=useState(()=>still?tourRest(tourScenes[0]):0),[paused,setPaused]=useState(false)
 const dialog=useRef<HTMLDialogElement>(null),main=useRef<HTMLButtonElement>(null)
 const {scene,beat,ms}=tourBeats[position],last=scene===tourScenes[tourScenes.length-1]
 useLayoutEffect(()=>{const element=dialog.current!;element.showModal();main.current?.focus({preventScroll:true});return()=>element.close()},[])
 useEffect(()=>{
  if(still||paused||position>=tourEnd)return
  const timer=setTimeout(()=>setPosition(value=>value+1),ms)
  return()=>clearTimeout(timer)
 },[still,paused,position,ms])
 return createPortal(<dialog ref={dialog} className="tour" aria-label={t('はじめの案内')} onCancel={event=>{event.preventDefault();onClose()}}>
  <div className="tour-bars" aria-hidden="true">{tourScenes.map(item=><i key={item}><b style={{transform:`scaleX(${tourProgress(position,item)})`,transitionDuration:item===scene&&!still&&!paused?`${ms}ms`:'0ms'}}/></i>)}</div>
  <div className="tour-top">{!still&&!last?<button type="button" className="tool-button" aria-label={t(paused?'再生':'一時停止')} onClick={()=>setPaused(!paused)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={paused?'M8 5.5v13l10-6.5Z':'M9 6v12M15 6v12'}/></svg></button>:<span/>}{!last&&<button type="button" className="text-button" onClick={onClose}>{t('スキップ')}</button>}</div>
  <div key={scene} className="tour-body"><div className="tour-stage" aria-hidden="true"><Scene scene={scene} beat={beat}/></div><h2 aria-live="polite">{t(tourCaptions[scene])}</h2></div>
  <button ref={main} type="button" className={`button ${last?'button-primary':'button-secondary'}`} onClick={()=>{if(last)onClose();else{setPaused(false);setPosition(tourNext(position,still))}}}>{t(last?'はじめる':'次へ')}</button>
 </dialog>,document.body)
}
function Scene({scene,beat}:{scene:TourScene;beat:number}){
 if(scene==='write')return <><p className="tour-paper">{tourTyped(beat)}{!tourTranslated(beat)&&<i/>}</p><p className="tour-english" data-on={tourTranslated(beat)} lang="en">{tourPhrase.english}</p></>
 if(scene==='recall')return <><p className="tour-phrase">{tourPhrase.japanese}</p><div className="tour-voice" data-on={beat===1}>{[.45,.8,1,.8,.45].map((peak,index)=><i key={index} style={{height:`${peak*100}%`,animationDelay:`${index*-130}ms`}}/>)}</div><div className="tour-answer"><p lang="en">{tourPhrase.english}</p><i data-open={beat>=2}/></div></>
 if(scene==='rate')return <><div className="tour-choices"><span data-dim={beat>=1}>{t('まだ')}</span><span data-on={beat>=1}>{beat>=1?'✓ ':''}{t('言えた')}</span></div><div className="tour-days">{tourDays.map((day,index)=><span key={day} data-on={beat>=index+2}><i style={{width:14+index*8,height:14+index*8}}/>{t(day)}</span>)}</div></>
 return <div className="tour-ring" data-on={beat>=1}><svg viewBox="0 0 24 24"><path d="m6.5 12.5 3.7 3.7 7.4-8.4"/></svg></div>
}
