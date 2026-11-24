import type {CSSProperties} from 'react'
import {papers,paperTimes,sparks} from '../../shared/celebration'
import {designTokens} from '../../shared/designTokens'
const vars=(value:Record<string,string|number>)=>value as CSSProperties
/** A firework that opens once, then stays still. `burst` also throws paper. */
export default function Celebration({burst}:{burst:boolean}){
 return <div className="celebration" aria-hidden="true">
  {burst&&<div className="celebration-papers">{papers.map((piece,index)=><i key={index} className="celebration-paper" style={vars({width:piece.width,height:piece.height,background:piece.color,animationDuration:`${designTokens.motion.confetti}ms`,'--turn':`${piece.turn}deg`,'--flip':`${piece.flip}deg`,...Object.fromEntries(paperTimes.flatMap((_,step)=>[[`--x${step}`,`${piece.x[step]}px`],[`--y${step}`,`${piece.y[step]}px`]]))})}/>)}</div>}
  <svg viewBox="-.5 -.5 1 1">
   {sparks.map((spark,index)=><g key={index} transform={`rotate(${spark.angle})`}><rect className="celebration-spark" x={-spark.width/2} y={-spark.to-spark.length/2} width={spark.width} height={spark.length} rx={spark.width/2} fill={spark.color} style={vars({'--from':`${spark.to-spark.from}px`,animationDelay:`${spark.start*designTokens.motion.bloom}ms`,animationDuration:`${(spark.end-spark.start)*designTokens.motion.bloom}ms`})}/></g>)}
   <path className="celebration-check" d="M-.075 .005L-.025 .055L.078 -.05"/>
  </svg>
 </div>
}