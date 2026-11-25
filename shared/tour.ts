import {samplePhrase} from './samplePhrase.ts';
/** The first-run tour: it plays by itself, once per device. Both apps draw the same beats. */
export const TOUR_KEY='speakrecall.tour.v1';
export type TourScene='write'|'recall'|'rate'|'done';
export type TourBeat={scene:TourScene;beat:number;ms:number};
export const tourPhrase={japanese:samplePhrase.japanese,english:samplePhrase.english};
export const tourCaptions:Record<TourScene,string>={write:'言いたいことを書く',recall:'思い出して、声に出す',rate:'ちょうどいい日に、また',done:'言える英語になる'};
export const tourDays=['1日','3日','7日'];
const letters=[...tourPhrase.japanese].length;
const timing:Record<TourScene,number[]>={
 // One beat per letter, then the English arrives.
 write:[500,...Array<number>(letters).fill(130),600,2200],
 // The question, the voice, then the cover comes off.
 recall:[1200,1900,2300],
 // Two answers, the choice, then each next day lights up.
 rate:[1000,900,600,600,1900],
 done:[700,0],
};
export const tourScenes=Object.keys(timing) as TourScene[];
export const tourBeats:TourBeat[]=tourScenes.flatMap(scene=>timing[scene].map((ms,beat)=>({scene,beat,ms})));
export const tourEnd=tourBeats.length-1;
/** The complete picture of a scene: shown at once when nothing may move by itself. */
export const tourRest=(scene:TourScene)=>tourBeats.findLastIndex(item=>item.scene===scene);
export const tourStart=(scene:TourScene)=>tourBeats.findIndex(item=>item.scene===scene);
export function tourNext(position:number,still:boolean):number{
 const scene=tourScenes[tourScenes.indexOf(tourBeats[position].scene)+1];
 return scene?still?tourRest(scene):tourStart(scene):position;
}
/** How full a scene's bar is, by time. */
export function tourProgress(position:number,scene:TourScene):number{
 const now=tourScenes.indexOf(tourBeats[position].scene),index=tourScenes.indexOf(scene);
 if(index!==now)return index<now?1:0;
 const all=timing[scene],total=all.reduce((sum,ms)=>sum+ms,0);
 return total?all.slice(0,tourBeats[position].beat+1).reduce((sum,ms)=>sum+ms,0)/total:1;
}
/** What the write scene shows. */
export const tourTyped=(beat:number)=>[...tourPhrase.japanese].slice(0,beat).join('');
export const tourTranslated=(beat:number)=>beat>letters+1;
