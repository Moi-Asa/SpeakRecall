/** A decoration for waiting on AI: a few lights wander over a fixed grid. It shows neither progress nor reasoning. */
export const THINKING_GRID=7;
export const THINKING_STEP_MS=110;
/** Waits this long first, so an instant answer does not flash. */
export const THINKING_DELAY_MS=200;
const STEPS=24;
/** Cell size and gap, in cells: 2.5 and 1 of a 24-unit grid. */
export const thinkingCell=2.5/(THINKING_GRID*2.5+(THINKING_GRID-1));
export const thinkingPitch=3.5/(THINKING_GRID*2.5+(THINKING_GRID-1));
export const THINKING_LOOP_MS=STEPS*THINKING_STEP_MS;
function random(seed:number){let state=seed;return()=>{state=Math.imul(state^state>>>15,state|1);state^=state+Math.imul(state^state>>>7,state|61);return((state^state>>>14)>>>0)/4294967296}}
type Point=readonly [number,number];
const apart=(a:Point,b:Point)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
/** A closed walk of neighbouring cells that never waits. The same seed always gives the same walk. */
export function thinkingPath(seed:number):Point[]{
 const next=random(seed),start:Point=[Math.floor(next()*THINKING_GRID),Math.floor(next()*THINKING_GRID)],path:Point[]=[start];
 while(path.length<STEPS){
  const here=path[path.length-1],before=path[path.length-2],choices:Point[]=[];
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   const cell:Point=[here[0]+dx,here[1]+dy];
   if(!dx&&!dy||cell.some(value=>value<0||value>=THINKING_GRID)||apart(cell,start)>STEPS-path.length)continue;
   if(path.length===STEPS-1&&!apart(cell,start))continue;
   if(before&&!apart(cell,before))continue;
   choices.push(cell);
  }
  path.push(choices[Math.floor(next()*choices.length)]??before);
 }
 return path;
}
const heads=[{seed:3,level:1},{seed:17,level:.8},{seed:41,level:1},{seed:74,level:.7}];
const glow=[1,.42,.14];
/** Brightness of every cell at each step, in reading order. The last value repeats the first, so the loop has no seam. */
export const thinkingLevels:number[][]=(()=>{
 const cells=Array.from({length:THINKING_GRID**2},()=>Array<number>(STEPS+1).fill(0));
 for(const {seed,level} of heads)thinkingPath(seed).forEach(([x,y],step)=>glow.forEach((part,age)=>{
  const row=cells[y*THINKING_GRID+x],at=(step+age)%STEPS;row[at]=Math.max(row[at],level*part);
 }));
 for(const row of cells)row[STEPS]=row[0];
 return cells;
})();
export const thinkingTimes=Array.from({length:STEPS+1},(_,step)=>step/STEPS);
/** Text lit by a narrow light passing left to right, then resting. */
export const SHIMMER_MS=1700;
export const SHIMMER_REST=.5;
export function shimmerStops(index:number,count:number):{times:number[];levels:number[]}{
 const centre=(index+.5)/count,sweep=.82,at=(position:number)=>(position+.3)/1.6*sweep;
 return {times:[0,at(centre-.3),at(centre),at(centre+.3),1],levels:[SHIMMER_REST,SHIMMER_REST,1,SHIMMER_REST,SHIMMER_REST]};
}
