// ゲームの計算だけ。DOMには触らない。乱数は引数 r（() => 0〜1）で受け取る。
// 本番は Math.random、校正とテストはシード付きの rng()。
import {RAW} from './data/events.js';

export const K=['L','R','W','S'];
export const KN={L:'リスニング',R:'リーディング',W:'ライティング',S:'スピーキング'};
export const COHORT=1000000,MAX=100;
// 1本のリールの出目の重み（添字 = 出目 +0〜+15）
export const BASE=[15,18,18,15,11,8,5,3.5,2.2,1.3,1.2,.8,.4,.3,.2,.1];
export const RUSHW=[10,8,10,12,12,11,9,6,4,2.2,6,4,2,2,1.2,.6];
export const RUSH_IN=.08,RUSH_KEEP=.6,BLOOM=.0015,QUIT_VOL=.03;
export const CAL_SEED=20261204,CAL_N=20000,RAR_SEED=424242;
export const tierOf=v=>v>=13?'rainbow':v>=10?'gold':v>=7?'red':v>=4?'blue':'';
// 素質：[設定, 倍率, 割合%]
export const SETS=[[1,.85,30],[2,.93,25],[3,1,20],[4,1.08,13],[5,1.18,8],[6,1.3,4]];
// 成長タイプ：[[小中, 高校, 19歳以降], 割合%]
export const GROW={'早熟':[[1.25,1,.8],30],'普通':[[1,1,1],45],'晩成':[[.8,1,1.3],25]};
export const TYPEW={in:{L:1.15,R:1.15,W:.9,S:.9},out:{L:.9,R:.9,W:1.15,S:1.15}};
const OLDK={L:'L',V:'R',G:'W',P:'S',D:'S',O:'S'};
export const POOLS=Object.fromEntries(Object.entries(RAW).map(([k,a])=>[k,a.map(([t,fx,w])=>{const o={};for(const x in fx)o[OLDK[x]]=(o[OLDK[x]]||0)+fx[x]*2;return [t,o,w]})]));

const isAbr=L=>L.path.cr==='abr'||L.path.cr==='fnd',isWork=L=>L.path.cr==='work';
// 人生の流れ。画面はこの配列を1つずつ進めるだけ。
// t: spin=スピン br=分かれ道 ex=受験。when があるステップは条件を満たすときだけ。
// IELTSは4技能のバンドの平均なので、同い年の上位1%でも5.0前後になる。IELTSの条件は実際の基準より下げ、
// 届く人の割合を仕様に合わせた（海外の大学 直接 約1.6%、交換留学 約2.4%、外資系 約2.1%、大学院・MBA 約0.6%）。
export const FLOW=[
{t:'spin',age:'小5',ph:0,pool:'e5'},
{t:'spin',age:'小6',ph:0,pool:'e6'},
{t:'br',age:'中学進学',id:'jh',q:'中学はどうする？',opts:[{k:'pub',n:'地元の公立中',m:1,pop:88,d:'伸び ふつう・部活も遊びも全力'},{k:'pri',n:'英語に強い私立中',m:1.25,pop:12,d:'伸び 大きい・授業のスピードも速い'}]},
{t:'spin',age:'中1',ph:0,pool:'j1'},
{t:'spin',age:'中2',ph:0,pool:'j2'},
{t:'spin',age:'中3',ph:0,pool:'j3'},
{t:'ex',id:'jh',age:'中3',exam:()=>'eiken',tg:[['B1',.0144],['A2',.1479],['A1',.5196]],floor:'A0'},
{t:'br',age:'高校進学',id:'hs',q:'高校はどうする？',min:{req:[{at:'jh',key:'cse',min:1150}],rl:'英検CSE 1150以上'},opts:[{k:'reg',n:'普通科',m:1,pop:95,d:'伸び ふつう'},{k:'eng',n:'英語科・国際科',m:1.3,pop:4,d:'伸び 大きい・周りも英語好き',req:[{at:'jh',key:'cse',min:1728}],rl:'英検準2級（CSE 1728）以上'},{k:'abr',n:'高校留学（1年）',m:1.7,pop:1,risk:.25,d:'伸び 特大・ただし4人に1人はホームシックで失速',req:[{at:'jh',key:'cse',min:1829}],rl:'英検準2級プラス（CSE 1829）以上'}]},
{t:'spin',age:'高1',ph:1,pool:L=>L.path.hs==='abr'?'hsab':'h1'},
{t:'spin',age:'高2',ph:1,pool:'h2'},
{t:'spin',age:'高3',ph:1,pool:'h3'},
{t:'ex',id:'hs',age:'高3',exam:()=>'eiken',tg:[['B2',.015],['B1',.2215],['A2',.5089],['A1',.8375]],floor:'A0'},
{t:'br',age:'進路',id:'cr',q:'高校を卒業したら？',min:{req:[{at:'hs',key:'cse',min:1400}],rl:'CEFR A1（英検CSE 1400）以上'},opts:[{k:'uni',n:'国内の大学（一般選抜）',m:1,pop:47,d:'伸び ふつう・時間はたっぷり'},{k:'uext',n:'国内の大学（英語外部試験利用）',m:1.1,pop:10,d:'伸び ややある・英語が得意な仲間が多い',req:[{at:'hs',key:'cse',min:1980},{at:'hs',key:'ielts',min:4}],rl:'英検CSE 1980 または IELTS 4.0 以上'},{k:'fnd',n:'海外の大学（ファウンデーション経由）',m:1.5,pop:.5,d:'伸び 大きい・まず1年の準備コース',req:[{at:'hs',key:'ielts',min:4.5}],rl:'IELTS 4.5 以上'},{k:'abr',n:'海外の大学（学部に直接入学）',m:1.7,pop:.5,d:'伸び 特大・授業は全部英語',req:[{at:'hs',key:'ielts',min:5}],rl:'IELTS 5.0 以上'},{k:'work',n:'就職する',m:.8,pop:42,d:'伸び 小さめ・英語は自分次第'}]},
{t:'spin',age:'19歳',ph:2,pool:L=>isAbr(L)?'abroad':isWork(L)?'work':'uni'},
{t:'spin',age:'21歳',ph:2,pool:L=>isAbr(L)?'abroad':isWork(L)?'work':'uni'},
{t:'ex',id:'uni',age:'21歳',exam:L=>isAbr(L)?'ielts':'toeic',tg:[['C1',.0015],['B2',.011],['B1',.25],['A2',.56],['A1',.86]],floor:'A0'},
{t:'br',age:'大学3年',id:'xc',when:L=>L.path.cr==='uni'||L.path.cr==='uext',q:'交換留学に応募する？',opts:[{k:'no',n:'応募しない',m:null,pop:90,d:'日本でそのまま就活へ'},{k:'short',n:'1か月の語学留学',m:null,pop:15,bonus:{L:4,R:2,W:2,S:4},d:'夏休みに語学学校へ・聞く話すが少し伸びる',req:[{at:'uni',key:'toeic',min:500},{at:'uni',key:'ielts',min:4}],rl:'TOEIC 500 または IELTS 4.0 以上'},{k:'go',n:'交換留学（1年）',m:null,pop:10,bonus:{L:8,R:4,W:4,S:8},d:'1年間、協定校で授業を受ける・各技能が一気に伸びる',req:[{at:'uni',key:'ielts',min:5},{at:'uni',key:'toeic',min:700}],rl:'IELTS 5.0 または TOEIC 700 以上'}]},
{t:'br',age:'就職',id:'job',q:'どこで働く？',min:{req:[{at:'uni',key:'toeic',min:120},{at:'uni',key:'ielts',min:4}],rl:'CEFR A1（TOEIC 120）以上'},opts:[{k:'jp',n:'日系企業',m:.9,pop:90,d:'伸び 小さめ・英語は昇進のときに必要'},{k:'glo',n:'日系企業の海外部門',m:1.15,pop:12,d:'伸び ややある・海外とのやり取りが日常に',req:[{at:'uni',key:'toeic',min:705},{at:'uni',key:'ielts',min:5.5}],rl:'TOEIC 705 または IELTS 5.5 以上'},{k:'gai',n:'外資系企業',m:1.4,pop:10,d:'伸び 大きい・会議も英語',req:[{at:'uni',key:'toeic',min:785},{at:'uni',key:'ielts',min:5}],rl:'TOEIC 785 または IELTS 5.0 以上'}]},
{t:'spin',age:'23歳',ph:2,pool:L=>L.path.job==='gai'?'gai':'jp'},
{t:'spin',age:'25歳',ph:2,pool:L=>L.path.job==='gai'?'gai':'jp'},
{t:'ex',id:'w25',age:'26歳',exam:L=>L.goal==='ielts'||isAbr(L)?'ielts':'toeic',tg:[['C2',.0006],['C1',.0025],['B2',.012],['B1',.29],['A2',.6]],floor:'A1'},
{t:'br',age:'キャリア',id:'car',q:'26歳、英語を仕事にする？',opts:[{k:'stay',n:'今の仕事を続ける',m:null,pop:85,yrs:0,d:'英語人生はここで一区切り'},{k:'tour',n:'観光・インバウンドの仕事に転職',m:1.15,pop:10,yrs:2,d:'人生延長 +2年・毎日外国人のお客さんと話す',req:[{at:'w25',key:'toeic',min:550},{at:'w25',key:'ielts',min:4}],rl:'TOEIC 550（企業が新入社員に期待する平均）または IELTS 4.0 以上'},{k:'teach',n:'英語の先生になる',m:1.1,pop:5,yrs:3,d:'人生延長 +3年・教える側になって伸びる',req:[{at:'w25',key:'cse',min:2304},{at:'w25',key:'toeic',min:785}],rl:'英検準1級（CSE 2304）または TOEIC 785 以上'},{k:'expat',n:'海外駐在',m:1.4,pop:5,yrs:4,d:'人生延長 +4年・毎日が英語',req:[{at:'w25',key:'toeic',min:705,job:['glo','gai']}],rl:'日系の海外部門か外資系で働いていて、TOEIC 705 以上'},{k:'grad',n:'海外の大学院・MBA',m:1.5,pop:3,yrs:3,d:'人生延長 +3年・授業もレポートも英語',req:[{at:'w25',key:'ielts',min:5.5}],rl:'IELTS 5.5 以上'},{k:'interp',n:'通訳・翻訳者になる',m:1.3,pop:2,yrs:4,d:'人生延長 +4年・英語のプロになる',req:[{at:'w25',key:'cse',min:2600},{at:'w25',key:'ielts',min:7}],rl:'英検1級（CSE 2600）または IELTS 7.0 以上（C1）'}]},
{t:'spin',age:'28歳',ph:2,when:L=>(L.yrs||0)>=1,pool:L=>L.path.car},
{t:'spin',age:'30歳',ph:2,when:L=>(L.yrs||0)>=2,pool:L=>L.path.car},
{t:'spin',age:'32歳',ph:2,when:L=>(L.yrs||0)>=3,pool:L=>L.path.car},
{t:'spin',age:'34歳',ph:2,when:L=>(L.yrs||0)>=4,pool:L=>L.path.car},
{t:'ex',id:'fin',age:'最終',fin:1,exam:L=>L.goal,tg:[['C2',.0008],['C1',.004],['B2',.01],['B1',.3],['A2',.61]],floor:'A1'}];

// CEFRごとの英検CSE（c）・TOEIC（t）・IELTS（i）の範囲
export const CONV={A0:{c:[1100,1399],t:[10,115]},A1:{c:[1400,1699],t:[120,220]},A2:{c:[1700,1949],t:[225,545]},B1:{c:[1950,2299],t:[550,780],i:[4,5]},B2:{c:[2300,2599],t:[785,940],i:[5.5,6.5]},C1:{c:[2600,3299],t:[945,985],i:[7,8]},C2:{c:[3300,3600],t:[990,990],i:[8.5,9]}};
export const GRADES=[[2630,'1級'],[2304,'準1級'],[1980,'2級'],[1829,'準2級プラス'],[1728,'準2級'],[1456,'3級'],[1100,'4級'],[0,'5級']];

export const rng=s=>()=>(s=s*16807%2147483647)/2147483647;
export const wpick=(arr,w,r)=>{let x=r()*arr.reduce((a,v)=>a+w(v),0);for(const a of arr){x-=w(a);if(x<0)return a}return arr[arr.length-1]};
const blank=()=>Object.fromEntries(K.map(k=>[k,0]));
export const total=st=>K.reduce((a,k)=>a+st[k],0);
const below=(arr,x)=>{let lo=0,hi=arr.length;while(lo<hi){const m=(lo+hi)>>1;if(arr[m]<x)lo=m+1;else hi=m}return lo};
export const pctOf=(so,x)=>below(so,x)/so.length;
export const okReq=(L,req)=>!req||req.some(q=>{const x=L.ex[q.at];return !!x&&(x[q.key]??0)>=q.min&&(!q.job||q.job.includes(L.path.job))});
export const meets=(L,o,s)=>okReq(L,o.req)&&(!s||!s.min||okReq(L,s.min.req));
export const active=(s,L)=>!s.when||s.when(L);
// 倍率は出目に掛けず、出目 v の重みに 倍率^(v/4) を掛ける
export const drawV=(w,m,r)=>{const ws=w.map((x,v)=>x*Math.pow(m,v/4));let t=r()*ws.reduce((a,b)=>a+b,0);for(let v=0;v<16;v++){t-=ws[v];if(t<0)return v}return 15};

export const newLife=(r,type,name,goal)=>({name,type,goal,st:blank(),set:wpick(SETS,s=>s[2],r)[0],gr:wpick(Object.keys(GROW),k=>GROW[k][1],r),m:1,path:{},ex:{},rush:0,rushN:0,rushBest:0,gold:0,rb:0,bloomN:0,bold:0,used:[]});

// force はデモメニュー用（sensei gold rainbow freeze revive bloom rush keep end）
export const doSpin=(L,s,r,force)=>{const inR=L.rush>0,sm=SETS.find(x=>x[0]===L.set)[1],mAll=L.m*sm*GROW[L.gr][0][s.ph];
 const bloom=force==='bloom'||(!force&&r()<BLOOM),vals={};
 K.forEach(k=>{vals[k]=bloom?10+Math.floor(r()*6):drawV(inR?RUSHW:BASE,mAll*TYPEW[L.type][k],r)});
 if(force==='gold'||force==='rainbow'||force==='freeze'||force==='revive'){const k=K[Math.floor(r()*4)];vals[k]=force==='gold'||force==='revive'?10+Math.floor(r()*3):13+Math.floor(r()*3)}
 if(force==='sensei'){const k=K[Math.floor(r()*4)];vals[k]=Math.max(vals[k],7+Math.floor(r()*3))}
 let rushIn=false,rushKeep=false,rushEnd=false;
 if(inR){L.rushN++;L.rushBest=Math.max(L.rushBest,L.rushN);if(force==='keep'||(!force&&r()<RUSH_KEEP)||(force&&force!=='end'&&r()<RUSH_KEEP))rushKeep=true;else{rushEnd=true;L.rush=0}}
 else if(force==='rush'||(!force&&r()<RUSH_IN)){rushIn=true;L.rush=1;L.rushN=0}
 const pk=typeof s.pool==='function'?s.pool(L):s.pool,list=POOLS[pk].filter(e=>!L.used.includes(e[0])),e=wpick(list.length?list:POOLS[pk],e=>e[2]??1,r);L.used.push(e[0]);
 const gain={};K.forEach(k=>{const before=L.st[k];L.st[k]=Math.max(0,Math.min(MAX,before+vals[k]+(e[1][k]||0)));gain[k]=L.st[k]-before});
 K.forEach(k=>{if(vals[k]>=13)L.rb++;else if(vals[k]>=10)L.gold++});if(bloom)L.bloomN++;
 return {vals,bloom,inR,rushIn,rushKeep,rushEnd,rushN:L.rushN,ev:e[0],fx:e[1],gain}};

// 条件を満たさない道を指定されたら、最初の（条件なしの）道にする
export const doBranch=(L,s,key,r)=>{let o=s.opts.find(x=>x.k===key)||s.opts[0],note='';
 if(!meets(L,o))o=s.opts[0];
 L.path[s.id]=o.k;if(o.req)L.bold++;if(o.yrs!=null)L.yrs=o.yrs;if(o.m!=null)L.m=o.m;if(o.risk&&r()<o.risk){L.m=1;note='ホームシックで失速…それでも1年やり切った'}
 const gain={};if(o.bonus)K.forEach(k=>{const b=L.st[k];L.st[k]=Math.min(MAX,b+(o.bonus[k]||0));gain[k]=L.st[k]-b});
 return {o,note,gain}};

const sorted=pop=>pop.map(L=>total(L.st)).sort((a,b)=>a-b);
const snap=pop=>{const o={T:sorted(pop)};K.forEach(k=>o[k]=pop.map(L=>L.st[k]).sort((a,b)=>a-b));return o};
// 母集団を1ステップずつ進める。cal を渡せばそれで受験を判定し、なければその場で並びを取って校正する。
// 最低ラインに届かない人と、各分かれ道（交換留学を除く）で3%の人があきらめる。あきらめた人はスピンしないが受験の換算は続ける。
export const simulate=(N,seed,cal)=>{const r=rng(seed),pop=Array.from({length:N},()=>newLife(r,r()<.5?'in':'out','','eiken')),out=[];
 FLOW.forEach((s,i)=>{const c=cal?cal[i]:s.t==='ex'?snap(pop):{T:sorted(pop)};out.push(c);
  if(s.t==='spin')pop.forEach(L=>{if(!L.quit&&active(s,L))doSpin(L,s,r)});
  else if(s.t==='br')pop.forEach(L=>{if(L.quit||!active(s,L))return;const el=s.opts.filter(o=>meets(L,o,s));if(!el.length||(s.id!=='xc'&&r()<QUIT_VOL)){L.quit=s.age;return}doBranch(L,s,wpick(el,o=>o.pop,r).k,r)});
  else pop.forEach(L=>{L.ex[s.id]=examWith(c,s,L,r)})});
 return {cal:out,pop}};
export const calibrate=(N,seed)=>simulate(N,seed).cal;

const r5=x=>Math.round(x/5)*5;
// TOEICの技能別CEFR目安（IIBC）。L・Rそれぞれの範囲
const TL={A0:[5,55],A1:[60,105],A2:[110,270],B1:[275,395],B2:[400,485],C1:[490,495],C2:[495,495]};
const TR={A0:[5,55],A1:[60,110],A2:[115,270],B1:[275,380],B2:[385,450],C1:[455,495],C2:[495,495]};
const IB={A0:[1,2],A1:[2,3],A2:[3,3.5],B1:[4,5],B2:[5.5,6.5],C1:[7,8],C2:[8.5,9]};
const lerp=(a,f)=>a[0]+f*(a[1]-a[0]);
const pctTop=(so,x,r)=>{const lo=below(so,x),hi=below(so,x+.5);return (so.length-hi+r()*(hi-lo))/so.length};
const band=(s,q)=>{let lv=s.floor,qa=s.tg[s.tg.length-1][1],qb=1;for(let j=0;j<s.tg.length;j++)if(q<s.tg[j][1]){lv=s.tg[j][0];qa=j?s.tg[j-1][1]:0;qb=s.tg[j][1];break}return {lv,f:Math.max(0,Math.min(.999,1-(q-qa)/(qb-qa)))}};
export const ieltsRound=x=>{const w=Math.floor(x),d=x-w;return d<.25?w:d<.75?w+.5:w+1};
export function examWith(c,s,L,r){const q=pctTop(c.T,total(L.st),r),{lv,f}=band(s,q),cc=CONV[lv],cse=Math.round(lerp(cc.c,f));
 const sk={};K.forEach(k=>{sk[k]=band(s,pctTop(c[k],L.st[k],r))});
 const tl=Math.min(495,Math.max(5,r5(lerp(TL[sk.L.lv],sk.L.f)))),tr=Math.min(495,Math.max(5,r5(lerp(TR[sk.R.lv],sk.R.f))));
 const iband={};K.forEach(k=>iband[k]=Math.round(lerp(IB[sk[k].lv],sk[k].f)*2)/2);const io=ieltsRound((iband.L+iband.R+iband.W+iband.S)/4);
 return keepBest(L,{lv,q,rank:Math.floor(q*COHORT)+1,cse,grade:GRADES.find(g=>cse>=g[0])[1],toeic:tl+tr,tl,tr,ielts:io>=4?io:null,iraw:io,iband})}
// 点数は下がらない（試験ごとの自己ベスト）
function keepBest(L,x){const b=L.best,o={...x};if(b){if(b.cse>x.cse){o.cse=b.cse;o.grade=b.grade;o.lv=b.lv;o.q=b.q;o.rank=b.rank;o.kE=1}if(b.toeic>x.toeic){o.toeic=b.toeic;o.tl=b.tl;o.tr=b.tr;o.kT=1}if(b.iraw>x.iraw){o.ielts=b.ielts;o.iraw=b.iraw;o.iband=b.iband;o.kI=1}}L.best={...o};return o}

export const rarityScore=L=>Math.round(total(L.st)/8+L.gold*3+L.rb*7+L.rushBest*4+L.bloomN*25+L.bold*6+(L.yrs||0)*3);
const RAR=[['UR',.004],['SSR',.035],['SR',.25],['R',.93]];

export const TITLES=[
[L=>L.lv==='C2','伝説のバイリンガル'],[L=>L.path.car==='interp','同時通訳者'],[L=>L.bloomN>0,'全開花の奇跡'],[L=>L.lv==='C1','字幕いらずの人'],
[L=>L.path.car==='grad','海外MBAホルダー'],[L=>L.path.car==='expat','海外駐在員'],[L=>L.rushBest>=6,'英語脳RUSHの申し子'],[L=>K.every(k=>L.st[k]>=80),'4技能マスター'],
[L=>L.path.cr==='abr'||L.path.cr==='fnd','海を渡った人'],[L=>L.path.car==='teach','英語の先生'],[L=>L.path.car==='tour','おもてなし英語の達人'],[L=>L.lv==='B2','ペラペラ側の人'],[L=>L.path.job==='gai','外資の人'],
[L=>L.rb>=3,'虹を呼ぶ人'],[L=>L.set===6,'天才肌（設定6）'],[L=>L.set===1&&L.lv>='B1','努力の人（設定1）'],[L=>L.gr==='晩成'&&L.lv>='B1','大器晩成'],
[L=>L.path.xc==='go','交換留学帰り'],[L=>L.st.S>=L.st.R+20,'話せる派（読むのは苦手）'],[L=>L.st.R>=L.st.S+20,'読める派（話すのは苦手）'],
[L=>L.lv==='B1','日常会話なんとかなる人'],[L=>L.lv==='A2','カタコト旅行英語の人'],[L=>true,'ハローとサンキューで生きる人']];
export const titlesOf=(L,lv)=>{L.lv=lv;const t=TITLES.filter(([f])=>f(L)).map(x=>x[1]);delete L.lv;return t};

// ページ読み込み時の校正（固定シードなので毎回同じ結果）
export const CAL=calibrate(CAL_N,CAL_SEED);
export const exam=(i,L,r)=>examWith(CAL[i],FLOW[i],L,r);

// レア度の区切り：校正とは別の固定シードで2万人を走らせ、上位の割合から決める
export const RSC=(()=>{const r=rng(RAR_SEED),N=20000,sc=[];for(let n=0;n<N;n++){const L=newLife(r,r()<.5?'in':'out','','eiken');for(let i=0;i<FLOW.length;i++){const s=FLOW[i];if(s.t==='spin'){if(active(s,L))doSpin(L,s,r)}else if(s.t==='br'){if(!active(s,L))continue;const el=s.opts.filter(o=>meets(L,o,s));if(!el.length||(s.id!=='xc'&&r()<QUIT_VOL))break;doBranch(L,s,wpick(el,o=>o.pop,r).k,r)}else L.ex[s.id]=examWith(CAL[i],s,L,r)}sc.push(rarityScore(L))}sc.sort((a,b)=>b-a);return RAR.map(([t,q])=>[t,sc[Math.floor(N*q)]])})();
export const rarityOf=L=>{const s=rarityScore(L);const t=RSC.find(([,th])=>s>th);return t?t[0]:'N'};

// TOEIC受験者の中での順位（推定）。IIBC「2025 Report on Test Takers Worldwide」の日本の受験者
// （公開テストとIPテスト）平均564点・標準偏差181点の正規分布で近似する。人数は2025年度の受験者196.4万人（DATA & ANALYSIS 2026）。
export const TOEIC_TAKERS={mean:564,sd:181,n:1964000};
const erf=x=>{const s=Math.sign(x),a=Math.abs(x),t=1/(1+.3275911*a);return s*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-a*a))};
// 上位の割合（0〜1）。同点の人は自分より上に数えない
export const toeicTop=score=>{const {mean,sd}=TOEIC_TAKERS,z=(score+2.5-mean)/sd;return Math.min(1,Math.max(0,.5*(1-erf(z/Math.SQRT2))))};
export const toeicRank=score=>Math.max(1,Math.ceil(toeicTop(score)*TOEIC_TAKERS.n));
