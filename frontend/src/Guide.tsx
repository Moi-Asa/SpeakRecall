import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {uiText as t,useUiLanguage} from './uiLanguage'
import {TOUR_KEY,guideLine,guideNext,guideTabs,guideTargets} from '../../shared/tour'
import type {GuideRect,GuideTab,GuideTarget} from '../../shared/tour'
import {tourListeners} from './tourControl'
import {setHintsCovered} from './contextHints'
const selectors:Record<GuideTarget,string>={add:'#phrase-input',sample:'[data-guide=sample]',answer:'.answer-cover',rating:'.review-rating'}
/** Without storage it would return on every visit, so it is left out. */
function unseen(){try{localStorage.setItem(TOUR_KEY+'.probe','1');localStorage.removeItem(TOUR_KEY+'.probe');return localStorage.getItem(TOUR_KEY)!=='seen'}catch{return false}}
type Props={tab:GuideTab|null;usable:boolean;onGo:(tab:GuideTab)=>void}
/** Opens by itself once the learner can use the app; the screen that is open decides what it says.
 * The card takes its own space above the screen, so it never hides the question or a button. */
export default function Guide({tab,usable,onGo}:Props){
 const [open,setOpen]=useState(false),go=useRef(onGo)
 useEffect(()=>{go.current=onGo})
 const start=useCallback(()=>{setHintsCovered(true);setOpen(true);go.current(guideTabs[0])},[])
 useEffect(()=>{
  if(!usable)return
  const first=setTimeout(()=>{if(unseen())start();else setHintsCovered(false)})
  tourListeners.add(start)
  return()=>{clearTimeout(first);tourListeners.delete(start)}
 },[usable,start])
 return usable&&open&&tab?<GuideCard tab={tab} onGo={onGo} onClose={()=>{setOpen(false);setHintsCovered(false);try{localStorage.setItem(TOUR_KEY,'seen')}catch{/* Optional. */}}}/>:null
}
function GuideCard({tab,onGo,onClose}:{tab:GuideTab;onGo:(tab:GuideTab)=>void;onClose:()=>void}){
 useUiLanguage()
 const [found,setFound]=useState<{id:GuideTarget|null;rect:GuideRect|null}|null>(null)
 // Controls appear, move and leave while the learner uses the screen, so their place is read again while the guide is open.
 useLayoutEffect(()=>{
  let last=''
  const look=()=>{
   const id=guideTargets[tab].find(item=>document.querySelector(selectors[item]))??null,box=id&&document.querySelector(selectors[id])!.getBoundingClientRect()
   const rect=box&&box.width?{top:box.top,left:box.left,width:box.width,height:box.height}:null
   const next={id,rect},text=JSON.stringify(next)
   if(text!==last){last=text;setFound(next)}
  }
  look()
  const timer=setInterval(look,200)
  addEventListener('resize',look);addEventListener('scroll',look,true)
  return()=>{clearInterval(timer);removeEventListener('resize',look);removeEventListener('scroll',look,true)}
 },[tab])
 const next=guideNext(tab),rect=found?.rect
 return <>
  {rect&&<div className="guide-ring" aria-hidden="true" style={{top:rect.top-6,left:rect.left-6,width:rect.width+12,height:rect.height+12}}/>}
  <aside className="guide-card" aria-label={t('はじめの案内')}>
   <p role="status">{t(guideLine(tab,found?.id??null))}<span className="sr-only"> {guideTabs.indexOf(tab)+1} / {guideTabs.length}</span></p>
   {next&&<button type="button" className="text-button" onClick={onClose}>{t('スキップ')}</button>}
   <button type="button" className="guide-next" onClick={()=>{if(next)onGo(next);else{onClose();onGo('review')}}}>{t(next?'次へ':'はじめる')}</button>
  </aside>
 </>
}
