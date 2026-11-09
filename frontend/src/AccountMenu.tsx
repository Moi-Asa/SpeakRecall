import {lazy,Suspense,useEffect,useState} from 'react'
import Disclosure from './Disclosure'
import {supabase} from './auth'
import type {Usage} from './cloudApi'
const PrivacyNotice=lazy(()=>import('./PrivacyNotice'))

type Props={owner:string|null;usage:Usage|null;cardCount:number;busy:boolean;onLogout:()=>Promise<boolean>}
const lessons=[
 {title:'フレーズを追加',body:'下の「＋ Add Phrase」から、覚えたい日本語や英語を入力します。英文と日本語を確認して保存すると、教材を準備します。ManualならAIを使わず登録できます。'},
 {title:'声に出して復習',body:'Reviewの日本語を見て、英語を声に出しましょう。「Show answer」で英文を確認し、「まだ」か「言えた」を選びます。1フレーズは最大3問です。録音やAI採点は行いません。'},
 {title:'一覧で管理',body:'Phrasesには日本語と英語が並びます。右端の「…」から、個別練習・編集・詳細や履歴の確認・削除を選べます。右上のアカウントマークから、この説明をいつでも開けます。'},
]
export default function AccountMenu({owner,usage,cardCount,busy,onLogout}:Props){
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
 return <Disclosure title="アカウント" triggerClassName="account-toggle" onOpen={()=>{setView('menu');setError('')}} triggerContent={<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="9" r="3"/><path d="M5.5 19c.8-3.1 3-4.5 6.5-4.5s5.7 1.4 6.5 4.5"/></svg>}>
 {view!=='menu'&&<button type="button" className="text-button" onClick={()=>{setView('menu');setError('')}}>← メニュー</button>}
 {view==='menu'?<section className="account-menu">
  <div className="account-identity"><p>{identity?.name||'SpeakRecall'}</p><p className="form-note">{owner?(identity?.email||'ログイン中'):'ログインしていません'}</p></div>
  <div className="account-menu-list"><button type="button" onClick={()=>setView('info')}>アカウント情報 <span aria-hidden="true">›</span></button><button type="button" onClick={()=>{setLesson(0);setView('tutorial')}}>チュートリアル <span aria-hidden="true">›</span></button><button type="button" onClick={()=>setView('privacy')}>プライバシー・データ削除 <span aria-hidden="true">›</span></button>{owner&&<button type="button" disabled={busy} onClick={async()=>{setError('');if(!await onLogout())setError('ログアウトできませんでした。接続を確認して、もう一度お試しください。')}}>{busy?'ログアウト中…':'ログアウト'}</button>}</div>
  {error&&<p className="form-error" role="alert">{error}</p>}
 </section>:view==='info'?<section className="account-info"><h3>アカウント情報</h3><dl><dt>名前</dt><dd>{identity?.name||'未設定'}</dd><dt>メールアドレス</dt><dd>{identity?.email||(owner?profileError?'取得できませんでした':'確認中…':'ログインしていません')}</dd><dt>保存したフレーズ</dt><dd>{cardCount}件</dd><dt>今月のAIカード利用枠</dt><dd>{usage?`${usage.used} / ${usage.limit}枚`:'未取得'}</dd></dl><p className="form-note">ManualはAI枠を使いません。教材の再試行でも追加の枚数は消費しません。</p></section>:view==='tutorial'?<section className="account-tutorial"><p className="form-note" role="status">使い方 {lesson+1} / {lessons.length}</p><h3>{lessons[lesson].title}</h3><p>{lessons[lesson].body}</p><div className="tutorial-controls"><button type="button" className="button button-secondary" disabled={lesson===0} onClick={()=>setLesson(lesson-1)}>前へ</button><button type="button" className="button button-primary" onClick={()=>{if(lesson===lessons.length-1)setView('menu');else setLesson(lesson+1)}}>{lesson===lessons.length-1?'完了':'次へ'}</button></div></section>:<Suspense fallback={<p role="status" className="form-note">準備中…</p>}><PrivacyNotice signedIn={Boolean(owner)} onBack={()=>setView('menu')}/></Suspense>}
 </Disclosure>
}
