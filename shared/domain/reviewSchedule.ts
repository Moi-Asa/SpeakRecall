export function nextReview(step:number,rating:'again'|'hard'|'good',now:Date){
 if(!['again','hard','good'].includes(rating)||!Number.isFinite(now.getTime()))throw new Error('Invalid review')
 const current=Number.isInteger(step)?Math.min(2,Math.max(0,step)):0
 const days=rating==='good'?[1,3,7][current]:1
 return {nextReviewAt:new Date(now.getTime()+days*86400000).toISOString(),reviewStep:rating==='again'?0:rating==='good'?Math.min(current+1,2):current}
}
