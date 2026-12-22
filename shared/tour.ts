/** The first-run guide. It walks through the real screens one control at a time: a card above the open screen explains it,
 * a white outline marks the control, and every control keeps working. Using a control moves the guide along. */
export const TOUR_KEY='speakrecall.tour.v1';
export type GuideTab='add'|'review'|'phrases';
export type GuideId='mode'|'input'|'kind'|'submit'|'chatgpt'|'sample'|'question'|'voice'|'answer'|'rating'|'confirm'|'later'|'streak'|'row'|'menu'|'tools'|'account';
export type GuideStep={id:GuideId;tab:GuideTab;text:string;/** Said instead where the iPhone app works differently. */ios?:string};
export const guideSteps:GuideStep[]=[
 {id:'mode',tab:'add',text:'「AIで作成」は英語をAIが作ります。「手動で登録」は英語も自分で書きます。'},
 {id:'input',tab:'add',text:'言いたいことを書きます。日本語でも英語でも大丈夫です。'},
 {id:'kind',tab:'add',text:'英語を書いたときは、問題を日本語・英語・言い換えから選べます。'},
 {id:'submit',tab:'add',text:'このボタンで内容を確かめて保存します。AIなら練習問題も付きます。'},
 {id:'chatgpt',tab:'add',text:'ChatGPTと英会話ができます。つなぐと、言えなかった言葉を保存できます。'},
 {id:'sample',tab:'review',text:'「見本で始める」を押すと、1問ためせます。'},
 {id:'question',tab:'review',text:'問題を見て、英語を声に出します。1フレーズは最大4問です。'},
 {id:'voice',tab:'review',text:'マイクで話すと、AIが答えを見てくれます。使わなくても進めます。'},
 {id:'answer',tab:'review',text:'言えても言えなくても、「答えを見る」を押して確かめます。'},
 {id:'rating',tab:'review',text:'答えを見る前に言えたかを選びます。あいまいなら「まだ」にします。'},
 {id:'confirm',tab:'review',text:'選ぶと「→」が出ます。押すと記録して、次の問題へ進みます。'},
 {id:'later',tab:'review',text:'「言えた」が続くと、次の復習は1日後、3日後、7日後と延びていきます。'},
 {id:'streak',tab:'review',text:'炎のマークで、続けた日数と覚え具合を見られます。'},
 {id:'row',tab:'phrases',text:'保存した言葉が並びます。押すと、くわしい内容を見られます。'},
 {id:'menu',tab:'phrases',text:'「…」から、練習・編集・削除ができます。',ios:'右へ払うと練習、左へ払うと編集と削除ができます。'},
 {id:'tools',tab:'phrases',text:'検索と絞り込みで、フレーズを探せます。'},
 {id:'account',tab:'phrases',text:'ここから設定と使い方を開けます。この案内もまた見られます。'},
];
const at=(id:GuideId)=>guideSteps.findIndex(step=>step.id===id);
export const guideFirst=(tab:GuideTab)=>guideSteps.findIndex(step=>step.tab===tab);
/** The review tab opens on either the sample or a question; until one is on screen there is nothing to say. */
export const guideWaiting=(index:number,shown:ReadonlySet<GuideId>)=>guideSteps[index].id==='sample'&&!shown.has('sample')&&!shown.has('question');
/** Follows what the learner has already done, so the text always matches the screen. `before` is what was on screen last time. */
export function guideFollow(index:number,shown:ReadonlySet<GuideId>,before:ReadonlySet<GuideId>):number{
 const {id,tab}=guideSteps[index];
 if(tab!=='review')return index;
 if(id==='sample')return shown.has('question')?guideFollow(at('question'),shown,before):index;
 if(index<at('rating')&&shown.has('rating'))return guideFollow(at('rating'),shown,before);
 if(id==='voice'&&!shown.has('voice'))return at('answer');
 if(id==='rating'&&shown.has('confirm'))return at('confirm');
 // The arrow leaves the screen once the answer is recorded.
 if(id==='confirm'&&before.has('confirm')&&!shown.has('confirm'))return at('later');
 return index;
}
