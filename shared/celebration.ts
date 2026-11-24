import {designTokens} from './designTokens.ts';
const [gold,coral,pink,lilac]=designTokens.celebration,ink=designTokens.colors.text;
const hues=[gold,coral,pink,lilac];
/** One firework, in fractions of its own diameter. `start` and `end` are fractions of the bloom. */
export type Spark={angle:number;from:number;to:number;length:number;width:number;color:string;start:number;end:number};
const ring=(count:number,offset:number,spark:(index:number)=>Omit<Spark,'angle'>):Spark[]=>Array.from({length:count},(_,index)=>({angle:(index+offset)*360/count,...spark(index)}));
export const sparks:Spark[]=[
 ...ring(24,0,()=>({from:.08,to:.215,length:.07,width:.009,color:ink,start:.08,end:.5})),
 ...ring(24,.5,index=>({from:.1,to:index%2?.3:.315,length:index%2?.09:.12,width:.012,color:hues[index%4],start:.16,end:.66})),
 ...ring(24,0,index=>({from:.14,to:index%2?.4:.385,length:.016,width:.016,color:ink,start:.26,end:.78})),
 ...ring(24,.5,index=>({from:.16,to:index%2?.435:.465,length:index%2?.018:.026,width:index%2?.018:.026,color:hues[(index+1)%4],start:.3,end:.88})),
 ...ring(12,.5,index=>({from:.2,to:.49,length:.01,width:.01,color:hues[(index+2)%4],start:.4,end:1})),
];
/** Paper that bursts once from the firework. Positions are pixels from its centre, y down. */
export type Paper={x:number[];y:number[];turn:number;flip:number;width:number;height:number;color:string};
export const paperTimes=[0,.12,.28,.5,.75,1];
/** Fixed pseudo-random spread: every device draws the same burst. */
const spread=(seed:number)=>{const value=Math.sin(seed*127.1)*43758.5453;return value-Math.floor(value)};
export const papers:Paper[]=Array.from({length:40},(_,index)=>{
 const side=index%2?1:-1,speed=.35+spread(index+1)*.65,reach=side*speed*250,lift=150+spread(index+41)*230,fall=760+spread(index+81)*220;
 const out=[0,.42,.7,.86,.95,1];
 return {x:out.map((part,step)=>Math.round(reach*part+Math.sin(step*2+index)*(step>2?12:0))),y:paperTimes.map(time=>Math.round(-lift*Math.sin(Math.min(1,time/.28)*Math.PI/2)*(1-Math.max(0,time-.28))+fall*Math.max(0,time-.28)/.72*Math.max(.35,time))),
  turn:side*(180+spread(index+121)*540),flip:540+spread(index+161)*900,width:6+Math.round(spread(index+201)*5),height:10+Math.round(spread(index+241)*8),color:[...hues,ink][index%5]};
});