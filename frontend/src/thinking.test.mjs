import test from 'node:test'
import assert from 'node:assert/strict'
import {THINKING_GRID,thinkingPath,thinkingLevels,thinkingTimes,shimmerStops,SHIMMER_REST} from '../../shared/thinking.ts'
const apart=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))
test('each light walks to a neighbour every step, stays on the grid, and closes its loop',()=>{
 for(let seed=1;seed<200;seed++){
  const path=thinkingPath(seed);assert.equal(path.length,thinkingTimes.length-1)
  path.forEach((cell,index)=>{
   assert.ok(cell.every(value=>Number.isInteger(value)&&value>=0&&value<THINKING_GRID))
   assert.equal(apart(cell,path[(index+1)%path.length]),1,`seed ${seed} step ${index}`)
  })
  assert.deepEqual(path,thinkingPath(seed))
 }
})
test('only a few cells are lit at a time and the loop has no seam',()=>{
 assert.equal(thinkingLevels.length,THINKING_GRID**2)
 for(const row of thinkingLevels){assert.equal(row.length,thinkingTimes.length);assert.equal(row[0],row.at(-1));assert.ok(row.every(value=>value>=0&&value<=1))}
 thinkingTimes.forEach((_,step)=>{
  const lit=thinkingLevels.filter(row=>row[step]>.5).length,visible=thinkingLevels.filter(row=>row[step]>0).length
  assert.ok(lit>=2&&lit<=4,`step ${step}: ${lit}`);assert.ok(visible<=12)
 })
})
test('the light crosses every character left to right and leaves before the loop restarts',()=>{
 for(const count of [1,4,12,40]){
  let last=0
  for(let index=0;index<count;index++){
   const {times,levels}=shimmerStops(index,count)
   assert.ok(times.every((time,at)=>!at||time>times[at-1]));assert.equal(times[0],0);assert.equal(times.at(-1),1)
   assert.ok(times[2]>last);last=times[2]
   assert.equal(levels[0],SHIMMER_REST);assert.equal(levels.at(-1),SHIMMER_REST)
  }
 }
})
