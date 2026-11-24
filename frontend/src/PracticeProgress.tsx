/** Position is shown by shape; the label keeps the exact numbers for assistive technology. */
export default function PracticeProgress({current,total,label}:{current:number;total:number;label:string}){
 return <div className="practice-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={current} aria-valuetext={label}>
  {Array.from({length:total},(_,index)=><i key={index} className={index<current?'is-done':undefined}/>)}
 </div>
}
