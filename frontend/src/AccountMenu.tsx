import {resetContextHints} from './contextHints';
import LanguagePicker from './LanguagePicker';
import McpConnection from './McpConnection'
import {openTour} from './tourControl'
import {uiText as t,useUiLanguage} from "./uiLanguage";
import {lazy,Suspense,useEffect,useState} from 'react'
import Disclosure from './Disclosure'
import {supabase} from './auth'
import type {Usage} from './cloudApi'
const PrivacyNotice=lazy(()=>import('./PrivacyNotice'))

type Props={owner:string|null;usage:Usage|null;cardCount:number;busy:boolean;onLogout:()=>Promise<boolean>}
const lessons=[
 {title:'フレーズを追加',body:'下の「＋ フレーズ追加」から、覚えたい日本語や英語を入力します。英文と日本語を確認して保存すると、教材を準備します。「手動で登録」ならAIを使わず登録できます。'},
 {title:'声に出して復習',body:'復習の日本語を見て、英語を声に出しましょう。「答えを見る」で英文を確認し、「まだ」か「言えた」を選びます。1フレーズは最大4問です。音声で答えてAIの評価を受ける機能は、iPhoneアプリで使えます。'},
 {title:'一覧で管理',body:'フレーズ一覧には日本語と英語が並びます。右端の「…」から、個別練習・編集・詳細や履歴の確認・削除を選べます。右上のアカウントマークから、この説明をいつでも開けます。'},
]
export default function AccountMenu({owner,usage,cardCount,busy,onLogout}:Props){
 useUiLanguage();
 const [view,setView]=useState<'menu'|'info'|'tutorial'|'privacy'>('menu'),[lesson,setLesson]=useState(0),[error,setError]=useState('')
 const [profile,setProfile]=useState<{owner:string;name:string;email:string}|null>(null)
 const [profileError,setProfileError]=useState(false)
 useEffect(()=>{
  if(!owner||!supabase)return
  let active=true
  void supabase.auth.getSession().then(({data,error})=>{
   if(!active)return
   const user=data.session?.user
   if(error||!user||user.id!==owner){setProfileError(true);return}
   const name=user.user_metadata?.full_name??user.user_metadata?.name
   setProfile({owner,name:typeof name==='string'?name:'',email:user.email??''})
  }).catch(()=>{if(active)setProfileError(true)})
  return()=>{active=false}
 },[owner])
 const identity=profile?.owner===owner?profile:null
 return <Disclosure title={t("アカウント")} triggerClassName="account-toggle" onOpen={()=>{setView('menu');setError('')}} triggerContent={<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="9" r="3"/><path d="M5.5 19c.8-3.1 3-4.5 6.5-4.5s5.7 1.4 6.5 4.5"/></svg>}>{close=><>
 {view!=='menu'&&<button type="button" className="text-button" onClick={()=>{setView('menu');setError('')}}>{t("← メニュー")}</button>}
 {view==='menu'?<section className="account-menu"><LanguagePicker/><button className="text-button" onClick={resetContextHints}>{t("操作ヒントをもう一度表示")}</button>
  <div className="account-identity"><p>{identity?.name||'SpeakRecall'}</p><p className="form-note">{owner?(identity?.email||t("ログイン中")):t("ログインしていません")}</p></div>
  <div className="account-menu-list"><button type="button" onClick={()=>setView('info')}>{t("アカウント情報")}<span aria-hidden="true">›</span></button><button type="button" onClick={()=>{setLesson(0);setView('tutorial')}}>{t("チュートリアル")}<span aria-hidden="true">›</span></button><button type="button" onClick={()=>setView('privacy')}>{t("プライバシー・データ削除")}<span aria-hidden="true">›</span></button>{owner&&<button type="button" disabled={busy} onClick={async()=>{setError('');if(!await onLogout())setError(t("ログアウトできませんでした。接続を確認して、もう一度お試しください。"))}}>{busy?t("ログアウト中…"):t("ログアウト")}</button>}</div>
  {error&&<p className="form-error" role="alert">{t(error)}</p>}
 </section>:view==='info'?<section className="account-info"><h3>{t("アカウント情報")}</h3><dl><dt>{t("名前")}</dt><dd>{identity?.name||t("未設定")}</dd><dt>{t("メールアドレス")}</dt><dd>{identity?.email||(owner?profileError?t("取得できませんでした"):t("確認中…"):t("ログインしていません"))}</dd><dt>{t("保存したフレーズ")}</dt><dd>{cardCount}{t("件")}</dd><dt>{t("今月のAIカード利用枠")}</dt><dd>{usage?t('{used} / {limit}枚',{used:usage.used,limit:usage.limit}):t("未取得")}</dd></dl><p className="form-note">{t("手動登録はAI枠を使いません。教材の再試行でも追加の枚数は消費しません。")}</p>{owner&&<McpConnection owner={owner}/>}</section>:view==='tutorial'?<section className="account-tutorial"><button type="button" className="text-button" onClick={()=>{close();openTour()}}>{t("はじめの案内をもう一度見る")}</button><div className="tutorial-topics" role="group" aria-label={t("チュートリアルの項目")}>{lessons.map((item,index)=><button type="button" key={t(item.title)} aria-pressed={lesson===index} onClick={()=>setLesson(index)}>{t(item.title)}</button>)}</div><h3>{t(lessons[lesson].title)}</h3><p>{t(lessons[lesson].body)}</p></section>:<Suspense fallback={<p role="status" className="form-note">{t("準備中…")}</p>}><PrivacyNotice signedIn={Boolean(owner)} onBack={()=>setView('menu')}/></Suspense>}
 </>}</Disclosure>
}
