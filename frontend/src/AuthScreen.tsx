import {uiText as t,useUiLanguage} from "./uiLanguage";
import {useState} from 'react'
import type {FormEvent} from 'react'
import {supabase,oauthReturnMessage} from './auth'
import {googleLogin} from './authSession'
const inviteOnly=import.meta.env.PROD||import.meta.env.VITE_INVITE_ONLY==='true'
export default function AuthScreen(){
 useUiLanguage();
 const [signup,setSignup]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(oauthReturnMessage)
 async function google(){
  if(!supabase||busy)return
  setBusy(true);setMessage('')
  try{await googleLogin(supabase.auth,window.location.origin)}
  catch(error){setMessage(error instanceof Error?error.message:'Googleログインを開始できませんでした。');setBusy(false)}
 }
 async function submit(event:FormEvent){
  event.preventDefault();if(!supabase||busy)return;setBusy(true);setMessage('')
  try{
   const result=inviteOnly?await supabase.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:window.location.origin}}):signup?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password})
   if(result.error)throw new Error()
   if(inviteOnly)setMessage('招待済みのアドレスにログイン用メールを送信します。メールをご確認ください。')
   else if(signup&&!result.data.session)setMessage('確認メールを送信しました。メールのリンクを開いてからログインしてください。')
  }catch{setMessage('登録・ログインできませんでした。入力内容、確認メール、接続をご確認ください。')}
  finally{setBusy(false)}
 }
 return <section><h1 className="small-heading">{signup?'Create account':'Welcome back.'}</h1><div className="actions"><button type="button" className="button button-primary" disabled={busy} onClick={()=>{void google()}}>Continue with Google</button></div><p className="form-note auth-divider">{t("またはメールでログイン")}</p><form className="phrase-form" onSubmit={submit}><div className="field"><label htmlFor="auth-email">Email</label><input id="auth-email" type="email" autoComplete="email" value={email} required onChange={e=>setEmail(e.target.value)} disabled={busy}/></div>{!inviteOnly&&<div className="field"><label htmlFor="auth-password">Password</label><input id="auth-password" type="password" autoComplete={signup?'new-password':'current-password'} minLength={8} value={password} required onChange={e=>setPassword(e.target.value)} disabled={busy}/></div>}{message&&<p className="form-note" role="status">{t(message)}</p>}<button className="button button-primary" disabled={busy}>{busy?t("処理中…"):inviteOnly?t("ログインリンクを送る"):signup?'Sign up':'Log in'}</button>{!inviteOnly&&<button type="button" className="button button-secondary" disabled={busy} onClick={()=>{setSignup(!signup);setMessage('')}}>{signup?t("ログインへ"):t("アカウントを作成")}</button>}{inviteOnly&&<p className="form-note">{t("招待されたメールアドレスでログインしてください。")}</p>}</form></section>
}
