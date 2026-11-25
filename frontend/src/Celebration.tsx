import type {CSSProperties} from 'react'
import {useLayoutEffect,useRef} from 'react'
import {glints,ring,spectrum,waves} from '../../shared/celebration'
import {designTokens} from '../../shared/designTokens'
const vars=(value:Record<string,string|number>)=>value as CSSProperties
const {bloom,halo,edge}=designTokens.motion,[,,pink,lilac]=designTokens.celebration
const during=(start:number,end:number)=>({animationDelay:`${start*bloom}ms`,animationDuration:`${(end-start)*bloom}ms`})
/** A ring of light that ignites once and comes to rest. `burst` adds waves, sparks and light along the screen edge. */
export default function Celebration({burst}:{burst:boolean}){
 const light=vars({'--spectrum':spectrum().join(),'--flash':`${pink}aa,${lilac}33,${lilac}00`,'--bloom':`${bloom}ms`,'--halo':`${halo}ms`,'--edge':`${edge}ms`})
 // The burst crosses the whole screen, so it is drawn in a clipped layer around the ring's place.
 const ringRef=useRef<HTMLDivElement>(null),origin=useRef<HTMLDivElement>(null)
 useLayoutEffect(()=>{
  if(!burst||!ringRef.current||!origin.current)return
  const {left,top,width}=ringRef.current.getBoundingClientRect()
  Object.assign(origin.current.style,{left:`${left}px`,top:`${top}px`,width:`${width}px`,height:`${width}px`})
 },[burst])
 return <>{burst&&<div className="celebration-edge" aria-hidden="true" style={light}><i/><i/></div>}
  {burst&&<div className="celebration-flight" aria-hidden="true"><div ref={origin}>
   {waves.map((wave,index)=><i key={index} className="celebration-wave" style={vars({inset:`${(1-ring.diameter)*50}%`,borderColor:designTokens.celebration[index+1],'--to':wave.to,...during(wave.start,wave.end)})}/>)}
   {glints.map((glint,index)=><i key={index} className="celebration-glint" style={vars({width:`${glint.size*100}cqw`,height:`${glint.size*glint.length*100}cqw`,background:glint.color,'--angle':`${glint.angle}deg`,'--twist':`${glint.twist}deg`,'--from':`${-glint.from*100}cqw`,'--to':`${-glint.to*100}cqw`,...during(glint.start,glint.end)})}/>)}
  </div></div>}
 <div ref={ringRef} className="celebration" aria-hidden="true" style={light}>
  <i className="celebration-flash"/>
  <div className="celebration-ring"><div>{ring.layers.map(layer=><i key={layer.width} style={vars({inset:`${(1-ring.diameter-layer.width)*50}%`,opacity:layer.opacity,filter:`blur(${layer.blur*100}cqw)`,'--line':`${layer.width*100}cqw`})}/>)}</div></div>
  <svg viewBox="-.5 -.5 1 1"><path className="celebration-check" d="M-.085 .005L-.028 .062L.088 -.057"/></svg>
 </div></>
}
