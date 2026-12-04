// 画面の切り替え、リール演出、音、結果カードの描画、シェア。計算は engine.js。
import {K,KN,FLOW,BASE,newLife,doSpin,doBranch,exam,meets,active,total,wpick,tierOf,titlesOf,rarityOf,toeicTop,toeicRank,TOEIC_TAKERS} from './engine.js';
import {APP_URL,APP_PT,GAME_URL} from './config.js';

const $=id=>document.getElementById(id),R=Math.random,sleep=ms=>new Promise(f=>setTimeout(f,reduce()?Math.min(ms,120):ms));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const EXN={eiken:'英検',toeic:'TOEIC L&R',ielts:'IELTS'};
const LVN={A0:'A1未満',A1:'A1',A2:'A2',B1:'B1',B2:'B2',C1:'C1',C2:'C2'};
const LVT={A1:'あいさつと自己紹介ならいける。日本人の多数派。',A2:'単語をつなげば旅行は乗り切れる。聞き返されると固まる。',B1:'言いたいことの7割は言える。英検2級の世界。',B2:'英語で仕事も雑談もこなす。日本人の上位2%。',C1:'字幕なしで映画も議論もいける。同い年の上位0.5%。',C2:'ほぼネイティブ。同い年でもひと握り。'};
// カードの色はレア度で変える：[名前, 枠, 地の上, 地の下, 文字の強調, CEFRの色]。null は虹
const FRAME={N:['灰','#9aa0a6','#3a3e45','#24272c','#e6e8eb','#5f6368'],R:['青','#1f6fff','#123a85','#0a1f4d','#ffd31a','#1f6fff'],SR:['金','#ffd31a','#7a5a00','#3d2c00','#ffd31a','#b08400'],SSR:['虹',null,'#3a1670','#140a30','#ffd31a',null],UR:['黒虹',null,'#16161e','#000000','#ffffff',null]};
const TN={rainbow:'虹',gold:'金',red:'赤',blue:'青','':''};
// 演出の文字は英語（下に小さく日本語）
const TE={rainbow:'RAINBOW',gold:'GOLD',red:'RED',blue:'BLUE','':''};
const TH=78;let OFF=16;
// リールの高さが画面で変わっても、目を真ん中に止める
const setOff=()=>{const r=document.querySelector('.reel');if(r&&r.clientHeight)OFF=Math.round((r.clientHeight-TH)/2)};
// TOEIC受験者の中での位置（推定）
const TK=Math.round(TOEIC_TAKERS.n/10000);
const topTxt=sc=>{const q=toeicTop(sc)*100;return (q<1?q.toFixed(1):Math.round(q))+'%'};
const BENCH=[[889,'国際基督教大学（ICU）','u'],[848,'東京大学','u'],[848,'東京外国語大学','u'],[828,'上智大学','u'],[814,'一橋大学','u'],[799,'慶應義塾大学','u'],[796,'京都大学','u'],[785,'早稲田大学','u'],[781,'関西外国語大学','u'],[773,'大阪大学','u'],[705,'企業が海外部門に期待する平均','o'],[642,'大学院生の平均','o'],[614,'大学4年生の平均','o'],[601,'大学生の平均','o'],[557,'大学1年生の平均','o'],[466,'大学生の平均（学内受験）','o']];
const cmpToeic=s=>{const i=BENCH.findIndex(b=>s>=b[0]),up=i<0?BENCH[BENCH.length-1]:i>0?BENCH[i-1]:null,dn=i>=0?BENCH[i]:null,nm=b=>b[2]==='u'?`${b[1]}の平均`:b[1];
 return {over:dn?`${nm(dn)}（${dn[0]}点）超え`:'',next:up?`${nm(up)}まであと${up[0]-s}点`:'',short:dn?`${nm(dn)}超え`:''}};
let S=null,busy=false,snd=true,ac=null,armed=false,lives=1;
// 画面の状態は S にまとめる。S は素のデータだけなので、そのまま保存して描き直せる
const KEY='eslot-state';
const save=()=>{try{sessionStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const load=()=>{try{return JSON.parse(sessionStorage.getItem(KEY)||'null')}catch(e){return null}};
// 計測：はじめる／結果を見る／Xでシェア／SpeakRecallをクリック。送り先は公開時に window.eslotTrack で差し込む
const track=name=>{try{window.eslotTrack?.(name)}catch(e){}};
try{lives=+localStorage.getItem('eslot-lives')||1}catch(e){}
const reduce=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- 音（WebAudio の矩形波など。音声ファイルは使わない） ---------- */
// 最初のタップで AudioContext を作る（それまでは鳴らさない）
addEventListener('pointerdown',()=>{if(armed)return;armed=true;try{ac=new AudioContext()}catch(e){}},{once:true,capture:true});
const tone=(f,d,v=.05,type='square',to=0,at=0)=>{if(!snd||!ac)return;try{if(ac.state==='suspended')ac.resume();const t=ac.currentTime+at,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+d+.02)}catch(e){}};
const beep=(f,d,v=.05,type='square')=>tone(f,d,v,type);
const boom=(v=.25)=>{tone(160,.6,v,'sine',38);tone(90,.4,v*.6,'triangle',30)};
// ファンファーレ：主旋律に5度上を重ねる
const FAN={blue:[523,659],red:[587,740,880],gold:[659,784,988,1319,988,1319],rainbow:[523,659,784,1047,1319,1568,2093,1568,2093],rush:[440,554,659,880,659,880,1109,1319]};
const jingle=c=>{const n=FAN[c]||[262,330],gap=c==='rainbow'?.08:.095;n.forEach((f,i)=>{tone(f,.16,.06,'square',0,i*gap);if(c==='gold'||c==='rainbow'||c==='rush')tone(f*1.5,.16,.025,'triangle',0,i*gap)});if(c==='gold'||c==='rainbow')boom(.18)};
const drumroll=ms=>{for(let t=0;t<ms;t+=45)tone(110+R()*40,.04,.05,'square',0,t/1000);tone(80,.5,.3,'sine',40,ms/1000)};
const buzz=p=>{if(!navigator.userActivation?.hasBeenActive)return;try{navigator.vibrate?.(p)}catch(e){}};

/* ---------- 画面の揺れと紙吹雪 ---------- */
const shake=(big)=>{if(reduce())return;const c=$('cab');c.classList.remove('shake-s','shake-l');c.offsetWidth;c.classList.add(big?'shake-l':'shake-s');setTimeout(()=>c.classList.remove('shake-s','shake-l'),600)};
const PAL={gold:['#ffd31a','#e0a800','#fff3b0','#ffffff'],rainbow:['#ff3b3b','#ffb800','#2fd24a','#1f8bff','#a34bff','#ffffff'],rush:['#ffd31a','#151515','#ffffff']};
let parts=[],raf=0;
const confetti=(n,pal='gold',from)=>{if(reduce())return;const cv=$('fx'),dpr=Math.min(2,devicePixelRatio||1);cv.width=innerWidth*dpr;cv.height=innerHeight*dpr;
 const r=from?.getBoundingClientRect?.(),ox=r?r.left+r.width/2:innerWidth/2,oy=r?r.top+r.height/2:innerHeight*.45,cols=PAL[pal]||PAL.gold;
 for(let i=0;i<n;i++){const a=R()*Math.PI*2,sp=4+R()*9;parts.push({x:ox,y:oy,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-6,w:6+R()*6,h:8+R()*8,rot:R()*6,vr:(R()-.5)*.4,c:cols[i%cols.length],life:90+R()*50})}
 if(!raf)raf=requestAnimationFrame(tick)};
const tick=()=>{const cv=$('fx'),g=cv.getContext('2d'),dpr=cv.width/innerWidth;g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,innerWidth,innerHeight);
 parts=parts.filter(p=>--p.life>0&&p.y<innerHeight+40);for(const p of parts){p.vy+=.35;p.vx*=.99;p.x+=p.vx;p.y+=p.vy;p.rot+=p.vr;g.save();g.translate(p.x,p.y);g.rotate(p.rot);g.globalAlpha=Math.min(1,p.life/30);g.fillStyle=p.c;g.fillRect(-p.w/2,-p.h/2,p.w,p.h*Math.abs(Math.cos(p.rot*2)));g.restore()}
 raf=parts.length?requestAnimationFrame(tick):0;if(!raf)g.clearRect(0,0,innerWidth,innerHeight)};

/* ---------- リール ---------- */
const tile=v=>`<div class="tl ${tierOf(v)||(v?'n':'')}">+${v}</div>`;
const rv=()=>wpick([...BASE.keys()],v=>BASE[v],R);
const reelBox=j=>$('r'+j).parentElement;
const markStop=(j,v)=>{const b=reelBox(j),t=tierOf(v);b.classList.remove('stop','reach');b.offsetWidth;b.classList.add('stop');if(t==='red'||t==='gold'||t==='rainbow')b.classList.add('h-'+t);
 if(t==='rainbow'){tone(1568,.12,.06);tone(2093,.2,.05,'square',0,.06);shake(true);buzz([60,40,90]);confetti(60,'rainbow',b)}
 else if(t==='gold'){tone(1319,.14,.06);shake(false);buzz(50);confetti(24,'gold',b)}
 else tone(v>=7?880:620,.05,.05)};
// reach：手前のリールに金以上が出ていたら、最後のリールを長く回す（リーチ）
const spinReels=(idx,vals,slow,quiet)=>new Promise(done=>{setOff();const rd=reduce();let mx=0;$('cab').classList.add('spinning');
 idx.forEach(j=>reelBox(j).classList.remove('h-red','h-gold','h-rainbow','stop','reach'));
 let n=0;const t=quiet?0:setInterval(()=>tone(260+(n++%4)*50,.03,.022),80);
 const last=idx.length-1,reach=!quiet&&idx.length>1&&vals.slice(0,last).some(v=>v>=10);
 idx.forEach((j,o)=>{const el=$('r'+j),seq=[];for(let i=0;i<(o===last&&reach?28:16);i++)seq.push(rv());seq.push(vals[o],rv());el.style.transition='none';el.style.transform=`translateY(${OFF}px)`;el.innerHTML=seq.map(tile).join('');el.offsetHeight;
  let d=(0.7+0.32*o)*(slow?2.2:1);if(o===last&&reach)d+=1.6;mx=Math.max(mx,d);
  el.style.transition=rd?'none':`transform ${d}s cubic-bezier(.12,.7,.2,1)`;el.style.transform=`translateY(${OFF-(seq.length-2)*TH}px)`;
  setTimeout(()=>{if(!quiet)markStop(j,vals[o])},rd?0:d*1000)});
 if(reach&&!rd){const at=(0.7+0.32*(last-1))*(slow?2.2:1)*1000+60;setTimeout(()=>{reelBox(idx[last]).classList.add('reach');ban('rush','REACH!');for(let i=0;i<14;i++)tone(500+i*60,.05,.04,'square',0,i*.1)},at)}
 setTimeout(()=>{if(t)clearInterval(t);$('cab').classList.remove('spinning');done()},rd?120:mx*1000+120)});
const setReels=vals=>(setOff(),vals).forEach((v,j)=>{const el=$('r'+j);el.style.transition='none';el.innerHTML=tile(v);el.style.transform=`translateY(${OFF}px)`});
// 先生の演出：赤以上が出る回だけ出る。帯の色がその回の最高の色（画面には「確定」と書かない）
const SENSEI={red:{p:.35,t:[['Nice job!','いい感じだね！'],['Keep it up!','その調子！'],['Good going!','いいよ、いいよ']]},gold:{p:.5,t:[['Excellent!','すばらしい！'],['Amazing!','先生、ちょっと感動してる'],["You're on fire!",'絶好調だね！']]},rainbow:{p:.65,t:[['Perfect!!','完璧！'],["You're a genius!",'君は天才か!?'],['Nothing left to teach!','教えることはもうない…']]}};
const sensei=async t=>{const c=$('sensei'),o=SENSEI[t],ms=t==='rainbow'?1800:t==='gold'?1600:1400;c.className='sensei '+t;c.style.setProperty('--d',ms+'ms');const ln=o.t[Math.floor(R()*o.t.length)];$('sline').textContent=ln[0];$('ssub').textContent=ln[1];
 c.offsetWidth;c.classList.add('on');[784,988,1175,1568].slice(0,t==='red'?2:t==='gold'?3:4).forEach((f,i)=>tone(f,.22,.06,'triangle',0,.12+i*.12));if(t!=='red'){boom(.16);buzz(40)}if(t==='rainbow'){confetti(90,'rainbow');shake(true)}else if(t==='gold')confetti(40,'gold');
 await sleep(ms);c.className='sensei'};
// 画面のふちを光らせる。'' で消す
const edge=t=>{const e=$('edge');e.className='edge'+(t?' on '+t:'')};
// 復活：画面がぷちゅんと消えて、白く光って虹で戻る
const blackout=async()=>{const o=$('bo');o.className='bo on';tone(1400,.09,.09,'sine',60);buzz(30);await sleep(1100);
 o.className='bo off';boom(.3);shake(true);buzz([80,40,160]);confetti(140,'rainbow');setTimeout(()=>o.className='bo',400);await cut('COMEBACK!!<small>復活</small>','rainbow',1000)};
const lit=t=>{const c=$('cab');c.classList.remove('lit-red','lit-gold','lit-rainbow');if(t==='red'||t==='gold'||t==='rainbow')c.classList.add('lit-'+t)};
const ban=(cls,html)=>{const b=$('ban');b.className='ban '+cls;b.innerHTML=html};
// 全画面のカットイン
const cut=async(text,cls,ms=900)=>{const c=$('cut');c.className='cut '+(cls||'');c.style.setProperty('--d',ms+'ms');c.innerHTML=`<b>${text}</b>`;c.offsetWidth;c.classList.add('on');await sleep(ms);c.className='cut';c.innerHTML=''};
// 時間に沿って fn(0〜1) を呼ぶ。裏に回って requestAnimationFrame が止まっても、タイマーで必ず最後まで進める
const animate=(ms,fn)=>new Promise(done=>{if(reduce()){fn(1);return done()}const t0=performance.now();let end=false;const fin=()=>{if(end)return;end=true;fn(1);done()};
 const f=now=>{if(end)return;const p=Math.min(1,(now-t0)/ms);fn(p);p<1?requestAnimationFrame(f):fin()};requestAnimationFrame(f);setTimeout(fin,ms+150)});
// 数字を少しずつ増やす
const countUp=(el,from,to,ms=500)=>from===to?(el.textContent=to,Promise.resolve()):animate(ms,p=>{el.textContent=Math.round(from+(to-from)*(1-Math.pow(1-p,3)))});
const pop=(el,text)=>{if(reduce())return;const s=document.createElement('span');s.className='pop';s.textContent=text;el.appendChild(s);setTimeout(()=>s.remove(),1000)};

// リールの下の能力値。上に「+n」を浮かせるので、数字は先頭の文字ノードだけを書き換える
const svT=j=>$('v'+j).firstChild;
const stepsDone=()=>FLOW.slice(0,S.k).filter(s=>s.t==='spin'&&active(s,S.L)).length;
const spinsTotal=()=>FLOW.filter(s=>s.t==='spin'&&(!s.when||active(s,S.L))).length;
const drawSide=()=>{const L=S&&S.L;$('tot').textContent=L?total(L.st):0;$('tot2').textContent=L?total(L.st):0;K.forEach((k,j)=>svT(j).nodeValue=L?L.st[k]:0);
 $('stats').innerHTML=K.map(k=>{const v=L?L.st[k]:0;return `<div class="st"><span>${KN[k]}</span><b><i style="width:${v}%"></i></b><span>${v}<small> /100</small></span></div>`}).join('');
 $('who').textContent=S&&S.scr==='out'?`素質 設定${L.set}・成長タイプ ${L.gr}`:'素質 設定？・成長タイプ？';
 $('lifeh').textContent=S&&S.name?`${S.name}の英語人生`:'あなたの英語人生';
 $('log').innerHTML=(S?S.log:[]).map(l=>`<li><span class="a">${esc(l.age)}</span><p>${l.chip?`<span class="chip ${l.cc}">${esc(l.chip)}</span>`:''}${esc(l.t)}${l.s?`<small>${esc(l.s)}</small>`:''}</p></li>`).join('');
 $('empty').hidden=!!(S&&S.log.length);const ol=$('log');ol.scrollTop=ol.scrollHeight;
 const rush=!!(L&&L.rush>0&&S.scr==='game');$('cab').classList.toggle('rush',rush);document.body.classList.toggle('rushing',rush)};
const head=()=>{const s=FLOW[S.k];$('age').textContent=s.fin?(S.L.yrs?`${25+S.L.yrs*2+1}歳`:'25歳'):s.age;
 $('stg').textContent=s.t==='spin'?`${lives}回目の人生・${stepsDone()+1}/${spinsTotal()}回目`:s.t==='br'?'分かれ道':s.fin?'最終判定':'受験'};
const gainTxt=(g,fx)=>{const a=K.map(k=>`${k}+${g[k]}`).join(' ');const b=K.filter(k=>fx[k]).map(k=>`${KN[k]}${fx[k]>0?'+':''}${fx[k]}`).join(' ');return b?`${a}（うち あるある ${b}）`:a};
const render=()=>{draw();save()};
// スマホではスクロールしないで遊べるように、筐体の上端を画面の上にそろえる
const phone=()=>matchMedia('(max-width:820px)').matches;
const fitPhone=()=>{if(!phone()||!S||S.scr!=='game')return;const t=$('cab').getBoundingClientRect().top+scrollY-8;if(Math.abs(scrollY-t)>2)scrollTo({top:t,behavior:'auto'})};
const draw=()=>{const st=S.scr;$('start').hidden=st!=='start';$('play').hidden=st==='start';$('out').hidden=st!=='out';document.body.classList.toggle('playing',st==='game');document.body.classList.toggle('starting',st==='start');document.body.classList.toggle('panel',st==='game'&&!!S.L&&(!!S.ex||FLOW[S.k]?.t==='br'));drawSide();fitPhone();
 if(st==='start'){$('age').textContent='小5';$('stg').textContent='4本のリール＝4技能。1年ずつ回す';return}
 const s=FLOW[S.k];head();$('br').hidden=true;$('ex').hidden=!S.ex;$('go').hidden=false;$('go').disabled=false;$('go').classList.toggle('rushgo',S.L.rush>0&&st==='game');
 if(S.ex){showEx();return}
 if(st==='out'){$('go').textContent='もう1回';return}
 if(s.t==='br'){$('go').hidden=true;$('br').hidden=false;$('brt').textContent=s.q;
  const any=s.opts.some(o=>meets(S.L,o,s));$('brt').textContent=any?s.q:'どの道の条件も満たしていない…';
  $('bro').innerHTML=s.opts.map(o=>{const ok=meets(S.L,o,s);return `<button class="opt${ok?'':' no'}${o.req?' gate':''}" data-k="${o.k}"${ok?'':' disabled'}><b>${esc(o.n)}</b><span>${esc(o.d)}</span>${o.rl?`<em class="${ok?'ok':'ng'}">${ok?'条件クリア':'条件未達'}<span class="rl">：${esc(o.rl)}</span></em>`:''}</button>`}).join('')+`<button class="opt quit" data-k="__quit"><b>英語をあきらめる</b><span>${any?'ここで英語人生を終える':'英語人生はここで終わり'}</span></button>`+(s.min?`<p class="mine">英語を続ける最低ライン：${esc(s.min.rl)}${any?'':'（未達）'}</p>`:'')+`<p class="mine">${esc(mine())}</p>`;
  ban('','分かれ道');return}
 $('go').textContent=s.t==='ex'?(s.fin?'結果を見る':`${EXN[s.exam(S.L)]}を受ける`):(S.L.rush>0?'RUSH中！ 1年を回す':'タップして1年を回す')};
const mine=()=>{const e=S.L.ex,x=e.w25||e.uni||e.hs||e.jh;if(!x)return '';const w=e.w25?'26歳':e.uni?'21歳':e.hs?'高3':'中3';return `あなたの成績（${w}）：英検CSE ${x.cse}・TOEIC ${x.toeic}・IELTS ${x.ielts?x.ielts.toFixed(1):'4.0未満'}`};
const advance=()=>{S.k++;while(FLOW[S.k]&&!active(FLOW[S.k],S.L))S.k++};
const exTxt=(ex,x)=>ex==='eiken'?`${x.grade}${x.lv==='A0'?'止まり':'合格'}`:ex==='toeic'?`${x.toeic}点`:(x.ielts?`バンド ${x.ielts.toFixed(1)}`:'バンド 4.0未満');
const showEx=()=>{const s=FLOW[S.k],x=S.ex,ex=s.exam(S.L);$('ex').hidden=false;$('exn').textContent=`${s.age} ${EXN[ex]}`;
 $('exr').textContent=exTxt(ex,x)+((ex==='eiken'?x.kE:ex==='toeic'?x.kT:x.kI)?'（自己ベスト）':'');
 const c=cmpToeic(x.toeic);$('exd').innerHTML=esc(`CEFR ${LVN[x.lv]}${ex==='toeic'?`・L${x.tl} R${x.tr}`:ex==='ielts'?`・L${x.iband.L} R${x.iband.R} W${x.iband.W} S${x.iband.S}`:''}・英検CSE ${x.cse}・同い年で上位${x.q<.01?(x.q*100).toFixed(2):(x.q*100).toFixed(0)}%`)+(ex==='toeic'?`<span class="cmp">${esc([`TOEIC受験者の中で上位${topTxt(x.toeic)}（推定）`,c.over,c.next].filter(Boolean).join('／'))}</span>`:'');
 $('go').textContent='次へ'};
const pushLog=o=>{S.log.push(o);drawSide()};

const spin=async()=>{const s=FLOW[S.k],L=S.L,before={...L.st},res=doSpin(L,s,R,S.force),f=S.force;S.force=null;busy=true;$('go').disabled=true;
 const vals=K.map(k=>res.vals[k]),best=Math.max(...vals),bt=tierOf(best),big=best>=10;
 if(res.inR)tone(55,.25,.2,'sine',40);
 ban(res.inR?'rush':'',res.inR?`RUSH ×${res.rushN}`:'…');
 lit('');
 // 先生が出たら、その色以上が確定。出たときは「激アツ！」を出さない
 const teach=!res.bloom&&SENSEI[bt]&&(f==='sensei'||R()<SENSEI[bt].p);
 if(teach){edge(bt);await sensei(bt)}
 else if((big&&R()<.5)||(!big&&R()<.04)||res.bloom){$('ban').classList.add('flash');tone(1200,.08,.05);tone(1600,.08,.05,'square',0,.1);buzz(30);await cut('HOT!!<small>激アツ</small>','gold',800)}
 if(res.bloom){boom(.3);await cut('FULL BLOOM!!<small>全開花</small>','rainbow',1000)}
 if(res.bloom||(best>=13&&(f==='freeze'||(!f&&R()<.35)))){$('cab').classList.add('frz');ban('','……');tone(70,1.2,.08,'sawtooth');await sleep(1400);$('cab').classList.remove('frz');boom(.3);shake(true)}
 // 復活は虹の目だけ：いったん+0で止めて、ぷちゅん → 虹
 const rev=vals.map(v=>v>=13&&!res.bloom&&(f==='revive'||(!f&&R()<.35)));
 if(f==='revive'&&!rev.some(Boolean)){const j=vals.findIndex(v=>v>=13);if(j>=0)rev[j]=true}
 await spinReels([0,1,2,3],vals.map((v,j)=>rev[j]?0:v),res.bloom||best>=13);
 if(rev.some(Boolean)){ban('','+0……？');tone(220,.5,.05,'triangle',110);await sleep(700);await blackout();edge('rainbow');ban('rainbow','COMEBACK! <small>復活</small>');const ix=[0,1,2,3].filter(j=>rev[j]);await spinReels(ix,ix.map(j=>vals[j]),false)}
 if(res.bloom){shake(true);buzz([100,50,100,50,200]);confetti(220,'rainbow')}
 lit(res.bloom?'rainbow':bt);
 if(bt==='rainbow')await cut(`RAINBOW<br>+${best}`,'rainbow',900);else if(bt==='gold')await cut(`GOLD +${best}`,'gold',800);
 // 能力値が増えていく
 K.forEach((k,j)=>{const d=L.st[k]-before[k];if(d)pop($('v'+j),`+${d}`)});
 const cu=Promise.all([...K.map((k,j)=>countUp(svT(j),before[k],L.st[k])),countUp($('tot2'),total(before),total(L.st),600)]);
 const sum=vals.reduce((a,b)=>a+b,0);
 let html=`${bt?TE[bt]+' ':''}+${best}<small>合計 +${sum}</small>`;let bc=res.bloom?'rainbow':bt;
 if(res.rushIn){document.body.classList.add('rushing');jingle('rush');buzz([60,40,60,40,120]);confetti(90,'rush');await cut('ENGLISH BRAIN<br>RUSH!!<small>英語脳RUSH突入・継続率60%</small>','gold',1300);html+=` <span class="rush-tag">RUSH IN・継続率60%</span>`;bc='rush'}
 else if(res.rushKeep){jingle('rush');confetti(30,'rush');await cut(`KEEP RUSHING!<br>×${res.rushN}<small>RUSH継続 ${res.rushN}連</small>`,'gold',900);html+=` <span class="rush-tag">RUSH ×${res.rushN}</span>`}
 else if(res.rushEnd){html+=` <span class="rush-tag">RUSH END ×${res.rushN}</span>`;tone(400,.6,.06,'square',120);jingle(bt)}
 else jingle(bt);
 if(res.bloom)html=`FULL BLOOM! <small>合計 +${sum}</small>`+html.slice(html.indexOf('<small>')+(`<small>合計 +${sum}</small>`).length);
 ban(bc,html);edge('');
 $('ev').innerHTML=`${esc(res.ev)}<small>${esc(gainTxt(res.gain,res.fx))}</small>`;
 await cu;
 const chip=res.bloom?'全開花':bt?`${TN[bt]}+${best}`:`+${sum}`;
 pushLog({age:s.age,chip:res.rushIn?'RUSH突入':chip,cc:res.rushIn?'rush':(res.bloom?'rainbow':bt),t:res.ev,s:gainTxt(res.gain,res.fx)+(res.rushKeep?`・RUSH${res.rushN}連`:res.rushEnd?`・RUSH終了（${res.rushN}連）`:'')});
 S.reels=vals;advance();busy=false;render()};
const go=()=>{if(busy)return;if(S.scr==='out'){again();return}
 const s=FLOW[S.k];
 if(S.ex){const x=S.ex;S.ex=null;if(s.fin){finish(x);return}advance();render();return}
 if(s.t==='spin')spin();
 else if(s.t==='ex'){const x=exam(S.k,S.L,R),ex=s.exam(S.L);S.ex=x;S.L.ex[s.id]=x;
  if(!s.fin)pushLog({age:s.age,chip:EXN[ex],cc:'ex',t:exTxt(ex,x)+(ex==='eiken'?`（CSE ${x.cse}）`:''),s:`CEFR ${LVN[x.lv]}`+(ex==='toeic'&&cmpToeic(x.toeic).over?`・${cmpToeic(x.toeic).over}`:'')});
  render();const r=$('exr');r.classList.remove('slam');r.offsetWidth;r.classList.add('slam');boom(.15);
  const hi=x.lv>='B';jingle(hi?'gold':'blue');if(hi){buzz(40);confetti(40,'gold',r)}}};
const choose=k=>{const s=FLOW[S.k],r=doBranch(S.L,s,k,R);const g=K.filter(x=>r.gain[x]).map(x=>`${KN[x]}+${r.gain[x]}`).join(' ');pushLog({age:s.age,chip:r.o.req?'条件クリア':'',cc:'ex',t:r.o.n+(r.o.k==='no'?'':'へ'),s:[r.note||r.o.d,g].filter(Boolean).join('・')});
 tone(660,.1);if(r.o.req){jingle('gold');confetti(40,'gold')}else if(r.o.bonus)jingle('gold');if(r.o.yrs){jingle('rush');confetti(80,'rush');buzz([60,40,120]);cut(`LIFE EXTENDED!<br>+${r.o.yrs} YEARS<small>人生延長 +${r.o.yrs}年</small>`,'gold',1100)}advance();render()};
const QT={'中学進学':['英語は小学校の思い出','英語の歌だけは今でも口ずさめる。'],'高校進学':['日本語ひとすじ','15歳で英語と別れた。ここから先は日本語で全力投球。'],'進路':['受験英語で燃え尽きた人','単語帳はやり切った。もう十分。'],'大学3年':['英語は単位で卒業','単位のために英語をやり切った大学時代。'],'就職':['英語は学生時代の思い出','社会人は翻訳アプリで乗り切る。'],'キャリア':['英語は20代の思い出','社会人5年目、英語から卒業。']};
const quit=()=>{const s=FLOW[S.k];S.L.quit=s.age;S.L.short=s.min&&!s.opts.some(o=>meets(S.L,o,s))?gap(s):'';pushLog({age:s.age,chip:'終了',cc:'',t:'英語をあきらめた',s:'ここから先の人生は日本語で生きていく'});tone(160,.6,.06,'sawtooth');const i=FLOW.length-1;finish(exam(i,S.L,R))};
const gap=s=>{const q=s.min.req[0],x=S.L.ex[q.at];return x?`英語を続けるまで、あと${q.key==='cse'?'CSE ':'TOEIC '}${q.min-x[q.key]}点だった`:''};
const CAREER={tour:'観光・インバウンドの仕事',teach:'英語の先生',expat:'海外駐在',grad:'海外の大学院・MBA',interp:'通訳・翻訳者'};
const ttl=()=>{const L=S.L,F=S.fin;if(L.quit)return {main:(QT[L.quit]||['英語をあきらめた人'])[0],sub:titlesOf(L,F.lv).filter(t=>!/ハロー|カタコト|日常会話/.test(t)).slice(0,3)};const t=titlesOf(L,F.lv);return {main:t[0],sub:t.slice(1).filter(x=>!/ハロー|カタコト|日常会話/.test(x)).slice(0,3)}};
const card=async()=>{try{await document.fonts.ready}catch(e){}
 const F=S.fin,L=S.L,c=document.createElement('canvas');c.width=1200;c.height=675;const g=c.getContext('2d'),fr=FRAME[F.rar];
 const rb=(x0,y0,x1,y1)=>{const gr=g.createLinearGradient(x0,y0,x1,y1);['#ff3b3b','#ffb800','#2fd24a','#1f8bff','#a34bff'].forEach((h,i)=>gr.addColorStop(i/4,h));return gr};
 g.fillStyle=fr[1]||rb(0,0,1200,675);g.fillRect(0,0,1200,675);
 const bg=g.createLinearGradient(0,24,0,651);bg.addColorStop(0,fr[2]);bg.addColorStop(1,fr[3]);g.fillStyle=bg;g.beginPath();g.roundRect(24,24,1152,627,30);g.fill();
 // UR は黒地に虹の斜めの光
 if(F.rar==='UR'){g.save();g.beginPath();g.roundRect(24,24,1152,627,30);g.clip();g.globalAlpha=.18;for(let i=0;i<6;i++){g.fillStyle=rb(0,0,1200,0);g.beginPath();const x=-200+i*260;g.moveTo(x,24);g.lineTo(x+90,24);g.lineTo(x+390,651);g.lineTo(x+300,651);g.fill()}g.restore()}
 g.fillStyle=fr[4];g.font='40px "Dela Gothic One"';g.fillText('英語人生スロット',64,92);g.textAlign='right';g.font='64px "Dela Gothic One"';g.fillStyle=fr[1]?fr[4]:rb(1000,40,1140,100);g.fillText(F.rar,1136,100);g.textAlign='left';
 g.fillStyle='#fff';g.font='bold 28px "Zen Kaku Gothic New"';g.fillText(`${S.name}・${S.type==='in'?'インプット派':'アウトプット派'}${L.quit?`・${L.quit}で英語をあきらめた`:L.yrs?`・${CAREER[L.path.car]}（英語で${L.yrs*2}年）`:''}`,64,140);
 g.fillStyle='#fff';g.beginPath();g.roundRect(64,166,420,300,24);g.fill();
 g.fillStyle='#151515';g.font='bold 26px "Zen Kaku Gothic New"';g.fillText('CEFR',92,212);
 g.fillStyle=fr[5]||rb(84,250,400,370);g.font='140px "Dela Gothic One"';g.fillText(F.lv,84,370);
 g.fillStyle='#151515';g.font='bold 22px "Zen Kaku Gothic New"';g.fillText(`同い年100万人中 ${F.rank.toLocaleString()}位`,92,418);g.fillStyle='#555';g.font='bold 19px "Zen Kaku Gothic New"';g.fillText(`TOEIC受験者${TK}万人中 ${toeicRank(F.toeic).toLocaleString()}位`,92,448);
 K.forEach((k,i)=>{const y=172+i*52,v=L.st[k];g.fillStyle='#fff';g.font='bold 24px "Zen Kaku Gothic New"';g.fillText(KN[k],520,y+22);g.fillStyle='#00000055';g.beginPath();g.roundRect(700,y+4,330,22,11);g.fill();g.fillStyle=fr[4];if(v>0){g.beginPath();g.roundRect(700,y+4,Math.max(22,3.3*v),22,11);g.fill()}g.fillStyle='#fff';g.font='30px "Dela Gothic One"';g.textAlign='right';g.fillText(String(v),1130,y+26);g.textAlign='left'});
 const rows=[['英検',F.grade,'eiken'],['TOEIC',`${F.toeic}`,'toeic'],['IELTS',F.ielts?F.ielts.toFixed(1):'4.0未満','ielts']];
 rows.forEach((r,i)=>{const x=520+i*206;g.fillStyle=r[2]===S.goal?fr[4]:'#ffffff22';g.beginPath();g.roundRect(x,390,194,76,16);g.fill();g.fillStyle=r[2]===S.goal?'#151515':'#fff';g.font='bold 20px "Zen Kaku Gothic New"';g.fillText(r[0],x+16,418);g.font='28px "Dela Gothic One"';g.fillText(r[1],x+16,454)});
 g.fillStyle='#fff';g.font='bold 24px "Zen Kaku Gothic New"';g.fillText(`総合 ${total(L.st)}/400・素質 設定${L.set}・${L.gr}${L.rushBest?`・RUSH最高${L.rushBest}連`:''}・${F.rar}カード`,64,530);
 const T=ttl();g.fillStyle=fr[4];let tf=44;g.font=`${tf}px "Dela Gothic One"`;while(g.measureText(`「${T.main}」`).width>1060&&tf>26){tf-=2;g.font=`${tf}px "Dela Gothic One"`}g.fillText(`「${T.main}」`,56,596);
 g.fillStyle='#fff';g.font='bold 20px "Zen Kaku Gothic New"';g.textAlign='right';g.fillText('#英語人生スロット',1136,630);g.textAlign='left';
 $('card').src=c.toDataURL('image/png');$('card').dataset.rar=F.rar};
// 結果発表：ドラムロール → 結果画面 → 順位のカウントダウン → 称号 → カード
const finish=async(F,restored)=>{S.fin=F;if(!F.rar)F.rar=rarityOf(S.L);
 if(!restored){busy=true;$('go').disabled=true;track('結果を見る');document.body.classList.remove('rushing');drumroll(1300);await cut('RESULTS<small>結果発表</small>','dark',1500);busy=false}
 S.scr='out';render();const L=S.L;
 const Q=L.quit,qt=QT[Q]||['英語をあきらめた人',''],T=ttl();
 $('lvname').textContent=`「${T.main}」`;$('lvtxt').textContent=(Q?`${Q}で英語をあきらめた。${qt[1]}${L.short?`（${L.short}）`:''} 英語力はCEFR ${F.lv}のまま。`:`CEFR ${F.lv}。${LVT[F.lv]}`)+(L.yrs?` ${CAREER[L.path.car]}として英語で${L.yrs*2}年働いた。`:'');
 $('badges').innerHTML=T.sub.map(t=>`<span>${esc(t)}</span>`).join('');
 $('exs').innerHTML=[['eiken','英検',F.grade,`CSE ${F.cse}`],['toeic','TOEIC',`${F.toeic}点`,`L${F.tl} R${F.tr}${cmpToeic(F.toeic).short?'・'+cmpToeic(F.toeic).short:''}`],['ielts','IELTS',F.ielts?F.ielts.toFixed(1):'4.0未満',`L${F.iband.L} R${F.iband.R} W${F.iband.W} S${F.iband.S}`]].map(e=>`<div class="${e[0]===S.goal?'me':''}"><small>${e[1]}</small>${esc(e[2])}<small>${e[3]}</small></div>`).join('');
 $('meta').textContent=`総合 ${total(L.st)}/400・素質 設定${L.set}・成長タイプ ${L.gr}${L.rushBest?`・RUSH最高${L.rushBest}連`:''}・${F.rar}（${FRAME[F.rar][0]}）カード`;
 const top=S.log.filter(l=>['gold','rainbow','rush'].includes(l.cc)).slice(0,2).map(l=>`${l.age} ${l.chip}！`).join(' ');
 const txt=`${S.name}の英語人生「${T.main}」${L.quit?`（${L.quit}で英語をあきらめた）`:''}\n【${F.rar}カード】${T.sub.length?' '+T.sub.join('・'):''}\n${L.yrs?`${CAREER[L.path.car]}として英語で${L.yrs*2}年\n`:''}CEFR ${F.lv}（英検${F.grade}／TOEIC ${F.toeic}／IELTS ${F.ielts?F.ielts.toFixed(1):'4.0未満'}）\nL${L.st.L} R${L.st.R} W${L.st.W} S${L.st.S}${cmpToeic(F.toeic).short?`（${cmpToeic(F.toeic).short}）`:''}\n同い年100万人中 ${F.rank.toLocaleString()}位（TOEIC受験者${TK}万人中 ${toeicRank(F.toeic).toLocaleString()}位）${top?'\n'+top:''}\n#英語人生スロット #SpeakRecall${GAME_URL?'\n'+GAME_URL:''}`;
 $('share').href='https://twitter.com/intent/tweet?text='+encodeURIComponent(txt);
 setApp(F.lv);
 const rk=n=>`同い年 約100万人中 <em>${n.toLocaleString()}位</em><small>TOEIC受験者 約${TK}万人中 ${toeicRank(F.toeic).toLocaleString()}位（TOEIC ${F.toeic}点は受験者の上位${topTxt(F.toeic)}・推定）</small>`;
 if(restored){$('rank').innerHTML=rk(F.rank);return void card()}
 $('out').scrollIntoView({behavior:'auto',block:'start'});
 // 順位：100万位から本当の順位まで数え下ろす
 $('rank').innerHTML=rk(1000000);const em=$('rank').querySelector('em');
 let lastT=-1;await animate(1400,p=>{const e=1-Math.pow(1-p,4);em.textContent=Math.round(1000000+(F.rank-1000000)*e).toLocaleString()+'位';const k=(p*20)|0;if(k!==lastT){lastT=k;tone(900+p*900,.02,.02)}});
 $('rank').innerHTML=rk(F.rank);
 const h=$('lvname');h.classList.remove('slam');h.offsetWidth;h.classList.add('slam');boom(.25);shake(F.lv>='B2');
 const hi=F.lv>='B2'||F.rar==='UR'||F.rar==='SSR';jingle(hi?'rainbow':'gold');confetti(F.lv==='C2'?260:hi?160:F.lv>='B1'||F.rar==='SR'?80:30,hi?'rainbow':'gold');buzz(hi?[80,50,80,50,200]:60);
 await card();const im=$('card');im.classList.remove('deal');im.offsetWidth;im.classList.add('deal');
 if(F.lv==='C2')cut('LEGENDARY<br>BILINGUAL<small>伝説のバイリンガル</small>','rainbow',1600);else if(F.rar==='UR')cut('UR','rainbow',1200)};
const begin=e=>{e.preventDefault();track('はじめる');const f=new FormData($('start'));const name=($('nm').value.trim()||'あなた').slice(0,10);
 S={scr:'game',name,type:f.get('tp'),goal:f.get('gl'),L:null,k:0,log:[],ex:null,force:null};S.L=newLife(R,S.type,name,S.goal);
 jingle('blue');setReels([7,10,13,4]);ban('','タップして1年を回す');$('ev').textContent=`${name}、小学5年生。英語の授業がはじまる。`;render();
 fitPhone()};
const again=()=>{lives++;try{localStorage.setItem('eslot-lives',lives)}catch(e){}S={scr:'start',log:[]};render();scrollTo({top:0,behavior:'auto'})};
$('start').addEventListener('submit',begin);$('go').onclick=go;$('again').onclick=again;
$('bro').addEventListener('click',e=>{const b=e.target.closest('.opt');if(!b||b.disabled)return;b.dataset.k==='__quit'?quit():choose(b.dataset.k)});
$('snd').onclick=()=>{snd=!snd;$('snd').textContent=snd?'音あり':'音なし';$('snd').setAttribute('aria-pressed',snd)};
// SpeakRecall への誘導。結果が出たら utm_content にCEFRを入れる
const setApp=lv=>{const a=$('app');if(APP_URL){const q=new URLSearchParams();if(APP_PT)q.set('pt',APP_PT);q.set('ct','eigo-slot'+(lv?'-'+lv:''));q.set('mt','8');a.href=APP_URL+(APP_URL.includes('?')?'&':'?')+q;a.target='_blank';a.rel='noopener'}else{a.querySelector('span').textContent='SpeakRecall 近日公開';a.removeAttribute('href')}};
setApp('');
$('app').addEventListener('click',()=>{if(APP_URL)track('SpeakRecallをクリック')});
$('share').addEventListener('click',()=>track('Xでシェア'));
const DEMO=[['sensei','先生（赤以上の回）'],['gold','金'],['rainbow','虹'],['freeze','フリーズ'],['revive','ぷちゅん復活'],['bloom','全開花'],['rush','RUSH突入'],['keep','RUSH継続'],['end','RUSH終了']];
const demo=()=>{const d=$('demo');d.hidden=location.hash!=='#demo';if(d.hidden)return;d.innerHTML='次の1回：'+DEMO.map(x=>`<button data-k="${x[0]}">${x[1]}</button>`).join('');
 d.onclick=e=>{const b=e.target.closest('button');if(!b||!S||!S.L)return;S.force=b.dataset.k;[...d.querySelectorAll('button')].forEach(x=>x.classList.toggle('on',x===b))}};
addEventListener('hashchange',demo);demo();
// 途中で再読み込みしても、最後に描いた状態から続ける
const start=d=>{S=d&&d.scr?d:{scr:'start',log:[]};S.force=null;setReels(S.reels||[7,10,13,4]);
 if(S.scr==='game'){const l=S.log[S.log.length-1];if(l)$('ev').innerHTML=`${esc(l.t)}${l.s?`<small>${esc(l.s)}</small>`:''}`;else $('ev').textContent=`${S.name}、小学5年生。英語の授業がはじまる。`}
 render();if(S.scr==='out'&&S.fin)finish(S.fin,true);
 // スタート画面では、読み込み時に1度だけリールを回して見せる（音なし）
 if(S.scr==='start')spinReels([0,1,2,3],[7,10,13,4],false,true)};
start(load());
