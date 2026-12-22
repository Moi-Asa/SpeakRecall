import {useCallback,useEffect,useRef,useState} from 'react'
import {uiText as t,useUiLanguage} from './uiLanguage'
import {TOUR_KEY,guideFirst,guideFollow,guideSteps,guideWaiting} from '../../shared/tour'
import type {GuideId,GuideTab} from '../../shared/tour'
import {tourListeners} from './tourControl'
import {setHintsCovered} from './contextHints'
/** The controls the guide points at. The voice answer is only in the iPhone app. */
const selectors:Partial<Record<GuideId,string>>={
 mode:'[data-guide=mode]',input:'.phrase-form>.field textarea',kind:'.question-choice',submit:'form.phrase-form button:is([type=submit],:not([type]))',chatgpt:'.chatgpt-chip',
 sample:'[data-guide=sample]',question:'.review-question',answer:'.answer-cover',rating:'.review-rating-options',confirm:'.rating-confirm',streak:'.streak-toggle',
 row:'.phrase-table tbody tr:first-child',menu:'.phrase-table tbody tr:first-child .phrase-menu-toggle',tools:'.library-tools',account:'.account-toggle',
}
/** Inside a clipped area the outline goes just within the control's edge. */
const inside=new Set<GuideId>(['input','row','menu'])
/** These have no shape of their own to follow. */
const square=new Set<GuideId>(['question','rating','tools'])
const onScreen=()=>new Set((Object.keys(selectors) as GuideId[]).filter(id=>document.querySelector(selectors[id]!)))
/** Without storage it would return on every visit, so it is left out. */
function unseen(){try{localStorage.setItem(TOUR_KEY+'.probe','1');localStorage.removeItem(TOUR_KEY+'.probe');return localStorage.getItem(TOUR_KEY)!=='seen'}catch{return false}}
type Props={tab:GuideTab|null;usable:boolean;onGo:(tab:GuideTab)=>void}
/** Opens by itself once the learner can use the app.
 * The card takes its own space above the screen, so it never hides the question or a button. */
export default function Guide({tab,usable,onGo}:Props){
 const [open,setOpen]=useState(false),go=useRef(onGo)
 useEffect(()=>{go.current=onGo})
 const start=useCallback(()=>{setHintsCovered(true);setOpen(true);go.current('add')},[])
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
 const [{index,shown},setState]=useState(()=>({index:guideFirst(tab),shown:onScreen()}))
 const step=guideSteps[index],waiting=guideWaiting(index,shown),last=index===guideSteps.length-1
 // Follows the controls as they come and go. A tab the learner opens by hand starts that tab's part.
 useEffect(()=>{
  let frame=0
  const look=()=>{frame=0;const now=onScreen();setState(old=>{
   const next=guideFollow(old.index,now,old.shown)
   return next===old.index&&now.size===old.shown.size&&[...now].every(id=>old.shown.has(id))?old:{index:next,shown:now}
  })}
  const later=()=>{frame||=requestAnimationFrame(look)}
  const watch=new MutationObserver(later);watch.observe(document.body,{childList:true,subtree:true})
  setState(old=>guideSteps[old.index].tab===tab?old:{...old,index:guideFirst(tab)});later()
  return()=>{watch.disconnect();cancelAnimationFrame(frame)}
 },[tab])
 useEffect(()=>{
  if(!waiting)return
  const timer=setTimeout(()=>setState(old=>({...old,index:old.index+1})),700)
  return()=>clearTimeout(timer)
 },[waiting])
 const selector=waiting?undefined:selectors[step.id]
 // On a small screen the control may be below the fold.
 useEffect(()=>{if(selector)document.querySelector(selector)?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})},[selector])
 function next(){
  if(last){onClose();onGo('review');return}
  const to=guideSteps[index+1]
  setState(old=>({...old,index:guideFollow(index+1,old.shown,old.shown)}))
  if(to.tab!==tab)onGo(to.tab)
 }
 return <>
  {/* The outline belongs to the control itself, so it never lags behind it. */}
  {selector&&<style>{`:is(${selector}){outline:3px solid var(--guide-glow);outline-offset:${inside.has(step.id)?-3:4}px;${square.has(step.id)?'border-radius:26px;':''}scroll-margin:12px}`}</style>}
  <aside className="guide-card" aria-label={t('はじめの案内')}>
   <p key={step.id} role="status">{waiting?'':t(step.text)}</p>
   <div><span>{index+1} / {guideSteps.length}</span>
   {!last&&<button type="button" className="text-button" onClick={onClose}>{t('スキップ')}</button>}
   <button type="button" className="guide-next" onClick={next}>{t(last?'はじめる':'次へ')}</button></div>
  </aside>
 </>
}
