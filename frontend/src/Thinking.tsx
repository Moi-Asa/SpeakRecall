import type {CSSProperties} from 'react'
import {useEffect,useRef,useState} from 'react'
import {SHIMMER_MS,THINKING_DELAY_MS,THINKING_GRID,THINKING_LOOP_MS,thinkingCell,thinkingLevels,thinkingPitch,thinkingTimes} from '../../shared/thinking'
const still=()=>window.matchMedia('(prefers-reduced-motion:reduce)').matches
/** True once the wait is long enough to show. */
// eslint-disable-next-line react-refresh/only-export-components
export function useThinking(active:boolean){
 const [shown,setShown]=useState(false)
 useEffect(()=>{
  if(!active)return
  const timer=setTimeout(()=>setShown(true),THINKING_DELAY_MS)
  return()=>{clearTimeout(timer);setShown(false)}
 },[active])
 return active&&shown
}
export function ThinkingDots({size}:{size:number}){
 const lights=useRef<SVGGElement>(null)
 useEffect(()=>{
  if(!lights.current||still())return
  const runs=[...lights.current.children].map((cell,index)=>cell.animate(thinkingLevels[index].map((opacity,step)=>({opacity,offset:thinkingTimes[step]})),{duration:THINKING_LOOP_MS,iterations:Infinity}))
  return()=>runs.forEach(run=>run.cancel())
 },[])
 const cell=(index:number)=>({x:index%THINKING_GRID*thinkingPitch,y:Math.floor(index/THINKING_GRID)*thinkingPitch,width:thinkingCell,height:thinkingCell,rx:thinkingCell*.24})
 return <svg className="thinking-dots" width={size} height={size} viewBox="0 0 1 1" aria-hidden="true">
  {thinkingLevels.map((_,index)=><rect key={index} {...cell(index)}/>)}
  <g ref={lights}>{thinkingLevels.map((levels,index)=><rect key={index} {...cell(index)} opacity={levels[0]}/>)}</g>
 </svg>
}
/** The words stay where they are; only the light passes over them. */
export function ThinkingText({children}:{children:string}){
 return <span className="thinking-text" style={{animationDuration:`${SHIMMER_MS}ms`} as CSSProperties}>{children}</span>
}
