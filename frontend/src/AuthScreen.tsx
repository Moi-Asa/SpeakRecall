import {uiText as t,useUiLanguage} from "./uiLanguage";
import {useState} from 'react'
import type {FormEvent} from 'react'
import {supabase,oauthReturnMessage} from './auth'
import {appleLogin,googleLogin} from './authSession'
// Opened only by the deployed setting. Passwords stay for local development.
const publicSignup=import.meta.env.VITE_PUBLIC_SIGNUP==='true'
const inviteOnly=!publicSignup&&(import.meta.env.PROD||import.meta.env.VITE_INVITE_ONLY==='true')
const emailLink=inviteOnly||publicSignup
// Sign-in only (never sign-up) with a password, for accounts made in Supabase such as the ChatGPT review account.
const passwordLogin=import.meta.env.VITE_PASSWORD_LOGIN==='true'
// Hidden until the Apple web credentials are set up in Supabase.
const appleReady=import.meta.env.VITE_APPLE_LOGIN==='true'
export default function AuthScreen(){
 useUiLanguage();
 const [signup,setSignup]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(oauthReturnMessage),[byPassword,setByPassword]=useState(false)
 const linkOnly=emailLink&&!byPassword
 async function google(){
  if(!supabase||busy)return
  setBusy(true);setMessage('')
  try{await googleLogin(supabase.auth,window.location.origin)}
  catch(error){setMessage(error instanceof Error?error.message:'Googleログインを開始できませんでした。');setBusy(false)}
 }
 async function apple(){
  if(!supabase||busy)return
  setBusy(true);setMessage('')
  try{await appleLogin(supabase.auth,window.location.origin)}
  catch(error){setMessage(error instanceof Error?error.message:'Appleログインを開始できませんでした。');setBusy(false)}
 }
 async function submit(event:FormEvent){
  event.preventDefault();if(!supabase||busy)return;setBusy(true);setMessage('')
  try{
   const result=linkOnly?await supabase.auth.signInWithOtp({email,options:{shouldCreateUser:publicSignup,emailRedirectTo:window.location.origin}}):signup&&!byPassword?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password})
   if(result.error)throw new Error()
   if(byPassword)return
   if(inviteOnly)setMessage('登録済みのアドレスにログイン用メールを送信します。メールをご確認ください。')
   else if(publicSignup)setMessage('ログイン用メールを送信しました。メールのリンクを開いてください。')
   else if(signup&&!result.data.session)setMessage('確認メールを送信しました。メールのリンクを開いてからログインしてください。')
  }catch{setMessage('登録・ログインできませんでした。入力内容、確認メール、接続をご確認ください。')}
  finally{setBusy(false)}
 }
 return <section className="auth-screen">
  <div className="auth-intro">
   <h1>{t("言えなかった英語を、次は言える英語に。")}</h1>
   <p className="form-note">{t("覚えたいフレーズを登録し、声に出して復習。別の場面でも使える英語を練習します。")}</p>
   <ol className="auth-steps" aria-label={t("学習の流れ")}>
    <li>{t("フレーズを登録")}</li><li>{t("声に出して復習")}</li><li>{t("別の場面で練習")}</li>
   </ol>
  </div>
  {inviteOnly&&<p className="auth-invite form-note" id="auth-invite">{t("今は新しい登録を受け付けていません。どの方法でも、登録済みのメールアドレスでログインしてください。")}</p>}
  <h2 className="auth-login-title">{t(signup?'アカウントを作成':'ログインして始める')}</h2>
  {publicSignup&&<p className="form-note">{t('続けると、')}<a href="/about/terms.html">{t('利用規約')}</a>{t('と')}<a href="/about/privacy.html">{t('プライバシー')}</a>{t('に同意したことになります。')}</p>}
  <div className="actions"><button type="button" className="button button-primary" disabled={busy} aria-describedby={inviteOnly?'auth-invite':undefined} onClick={()=>{void google()}}>{t("Googleでログイン")}</button>{appleReady&&<button type="button" className="button button-primary" disabled={busy} aria-describedby={inviteOnly?'auth-invite':undefined} onClick={()=>{void apple()}}>{t("Appleでサインイン")}</button>}</div>
  <p className="form-note auth-divider">{t("またはメールでログイン")}</p>
  <form className="phrase-form" onSubmit={submit} aria-describedby={inviteOnly?'auth-invite':undefined}>
   <div className="field"><label htmlFor="auth-email">{t("メールアドレス")}</label><input id="auth-email" type="email" autoComplete="email" value={email} required onChange={e=>setEmail(e.target.value)} disabled={busy}/></div>
   {!linkOnly&&<div className="field"><label htmlFor="auth-password">{t("パスワード")}</label><input id="auth-password" type="password" autoComplete={signup?'new-password':'current-password'} minLength={8} value={password} required onChange={e=>setPassword(e.target.value)} disabled={busy}/></div>}
   {message&&<p className="form-note" role="status">{t(message)}</p>}
   <button className="button button-primary" disabled={busy}>{busy?t("処理中…"):linkOnly?t("ログインリンクを送る"):signup&&!byPassword?t("アカウントを作成"):t("ログイン")}</button>
   {emailLink&&passwordLogin&&<button type="button" className="button button-secondary" disabled={busy} onClick={()=>{setByPassword(!byPassword);setPassword('');setMessage('')}}>{byPassword?t("メールのリンクでログイン"):t("パスワードでログイン")}</button>}
   {!emailLink&&<button type="button" className="button button-secondary" disabled={busy} onClick={()=>{setSignup(!signup);setMessage('')}}>{signup?t("ログインへ"):t("アカウントを作成")}</button>}
  </form>
 </section>
}
