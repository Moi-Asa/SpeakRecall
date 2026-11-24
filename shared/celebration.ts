import {designTokens} from './designTokens.ts';
const hues=designTokens.celebration,ink=designTokens.colors.text;
/** A closed loop of the celebration colours, starting at any of them. */
export const spectrum=(start:number=0):string[]=>Array.from({length:hues.length+1},(_,index)=>hues[(index+start)%hues.length]);
/** The ring of light, in fractions of the celebration's size. Widest and softest first. */
export const ring={diameter:.56,layers:[{width:.12,blur:.09,opacity:.55},{width:.05,blur:.026,opacity:.95},{width:.014,blur:0,opacity:1}]} as const;
/** Light around the screen edge: three phases of the same loop, so fading between them reads as flow. */
export const edgePhases=[0,2,4].map(spectrum);
/** Shock waves: they leave the ring and thin out as they grow. */
export const waves=[{start:.1,end:.5,to:2.5},{start:.17,end:.68,to:3.2},{start:.26,end:.86,to:3.9}] as const;
/** Sparks carried outwards by the wave. Distances are fractions of the size; `twist` is degrees of drift. */
export type Glint={angle:number;from:number;to:number;twist:number;size:number;length:number;color:string;start:number;end:number};
/** Fixed pseudo-random spread: every device draws the same burst. */
const spread=(seed:number)=>{const value=Math.sin(seed*127.1)*43758.5453;return value-Math.floor(value)};
export const glints:Glint[]=Array.from({length:56},(_,index)=>{
 const far=spread(index+1),start=.1+spread(index+61)*.1;
 return {angle:index*360/56+spread(index+121)*6,from:ring.diameter*.5,to:.42+far*.62,twist:(index%2?1:-1)*(4+spread(index+181)*18),size:.005+spread(index+241)*.007,length:index%3?1:4+far*5,color:index%4===0?ink:hues[index%hues.length],start,end:start+.4+far*.4};
});
