import type {MasteryCounts} from '../../../shared/domain/learningStats';
/** `streak` is null until the record arrives. */
export type LearningRingProps={counts:MasteryCounts;streak:number|null;todayDone:boolean};
/** Same marks as the phrase list; the ring fills towards white as phrases are mastered. */
export const ringSegments=[
 {key:'mastered',symbol:'circle.fill',color:'#f4f4f5'},
 {key:'review',symbol:'circle.lefthalf.filled',color:'#b5b5bd'},
 {key:'learning',symbol:'circle',color:'#85858f'},
 {key:'new',symbol:'circle.dashed',color:'#55555c'},
] as const;
