/** Days to the next review at each step. The database keeps the same list in speakrecall_attempts_v3. */
export const REVIEW_DAYS=[1,3,7,14,30,60,120] as const
const LAST=REVIEW_DAYS.length-1
/** misses: the longest run of "not yet" in one review. recovered: it ended with two recalled in a row. */
export type ReviewResult={misses:number;recovered:boolean}
export function reviewResult(recalled:boolean[]):ReviewResult{
 if(!recalled.length)throw new Error('Invalid review')
 let misses=0,run=0
 for(const ok of recalled){run=ok?0:run+1;misses=Math.max(misses,run)}
 return {misses,recovered:misses>0&&recalled.length>2&&recalled.slice(-2).every(Boolean)}
}
/** One miss goes back one step, two in a row go back two, three in a row start over. */
export function nextReview(step:number,{misses,recovered}:ReviewResult,now:Date){
 if(!Number.isInteger(misses)||misses<0||!Number.isFinite(now.getTime()))throw new Error('Invalid review')
 const current=Number.isInteger(step)?Math.min(LAST,Math.max(0,step)):0
 const reviewStep=misses===0?Math.min(current+1,LAST):misses>=3?0:Math.max(0,current-misses)
 const days=misses===0?REVIEW_DAYS[current]:recovered?REVIEW_DAYS[reviewStep]:1
 return {nextReviewAt:new Date(now.getTime()+days*86400000).toISOString(),reviewStep}
}
