/** The first-run guide. It walks through the real screens: a small card above the open screen explains it,
 * a white outline marks the control to touch next, and every control keeps working underneath. */
export const TOUR_KEY='speakrecall.tour.v1';
export type GuideTab='add'|'review'|'phrases';
export const guideTabs:GuideTab[]=['add','review','phrases'];
/** Controls the guide can point at. The review tab has whichever of its three is on screen now. */
export type GuideTarget='add'|'sample'|'answer'|'rating';
export const guideTargets:Record<GuideTab,GuideTarget[]>={add:['add'],review:['rating','answer','sample'],phrases:[]};
export const guideText:Record<GuideTarget|'rest'|'phrases',string>={
 add:'言いたいことを書いて保存します。',
 sample:'「見本で始める」で、1問ためせます。',
 answer:'声に出して言ってから、「答えを見る」。',
 rating:'言えたかを選んで記録します。',
 rest:'復習の日に、ここへ問題が出ます。',
 phrases:'フレーズを開いて練習できます。',
};
export const guideLine=(tab:GuideTab,target:GuideTarget|null)=>guideText[tab==='phrases'?'phrases':target??(tab==='add'?'add':'rest')];
/** The tab after this one, or null when the guide ends. */
export const guideNext=(tab:GuideTab):GuideTab|null=>guideTabs[guideTabs.indexOf(tab)+1]??null;
export type GuideRect={top:number;left:number;width:number;height:number};
