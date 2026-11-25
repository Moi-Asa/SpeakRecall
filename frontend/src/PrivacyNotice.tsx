import {uiText as t,useUiLanguage} from "./uiLanguage";
import {useState} from 'react'
import {deleteAccount} from './cloudApi'
import {supabase} from './auth'
import {withdrawAiConsent} from './aiConsent'
import {aiConsentText} from '../../shared/aiConsent'
export default function PrivacyNotice({signedIn,onBack}:{signedIn:boolean;onBack:()=>void}){
 useUiLanguage();
 const [confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 async function owner(){const {data,error}=await supabase!.auth.getSession();if(error||!data.session)throw new Error();return data.session.user.id}
 async function remove(){
  if(busy)return
  setBusy(true);setMessage('')
  try{
   const id=await owner();await deleteAccount(id)
   try{await withdrawAiConsent(id)}catch{/* Storage may be disabled. */}
   // Signing out clears this account's cards and answers from the browser.
   setConfirm(false);setMessage('アカウントを削除しました。');await supabase!.auth.signOut({scope:'local'})
  }catch{setMessage('アカウントを削除できませんでした。接続とログイン状態を確認して、もう一度お試しください。')}
  finally{setBusy(false)}
 }
 async function withdraw(){try{await withdrawAiConsent(await owner());setMessage(aiConsentText.withdrawn)}catch{setMessage('操作を完了できませんでした。')}}
 return <section className="privacy-notice"><button className="back-button" onClick={onBack}>← {t("戻る")}</button><h1 className="small-heading">{t("プライバシー")}</h1><div className="phrase-form"><p>{t("ChatGPT連携では、選ばれた英語・日本語・場面・取り込み理由を保存します。会話終了時の自動登録を頼んだ場合は、短い発言の抜粋と学習ポイントも保存します。会話全文や音声はこの連携では受け取りません。新しく保存したフレーズは、英語・日本語・場面をOpenAIへ送り、通常の月間AI枠を使って教材をバックグラウンド生成します。元の英文は再英訳しません。上限や生成失敗でも元フレーズは残ります。")}</p><p>{t("SpeakRecallは招待制のα版です。GoogleまたはAppleでのログインを選ぶと、そのサービスとSupabaseを使って本人認証を行います。学習機能の提供・障害調査のため、メールアドレス、登録フレーズ、場面説明、生成教材、自己評価、練習日時、次回復習日、AI利用量を保存します。")}</p><p>{t("通常の自己評価では録音・音声送信は行いません。音声で答える機能はiPhoneアプリだけにあります。音声は端末内で文字にし、文字にした英文と問題だけをサーバー経由でOpenAIへ送り、Lunaが意味・文法・学習対象表現を評価します。音声は送りません。評価は再送対策でサーバーのメモリに最大15分保持し、永続保存しません。学習履歴には最後に自分で選んだ2値の自己評価を保存します。デモの回数制限には接続元を匿名化した識別子・日時・処理種別・利用量を保存します。同じ接続元で1日6処理までです。AI生成を実行すると、入力した日本語・英文・場面・学び方をOpenAIへ送ります。教材の閲覧や通常の復習では送信しません。機密情報や個人情報の入力は避けてください。")}</p><p>{t("認証・学習データの保存にはSupabase、公開α版のホスティングにはRender、生成にはOpenAIを利用します。生成リクエストはstore=falseで実行しますが、各提供者が自身の運用ポリシーに従って情報を扱う場合があります。管理者は運用・障害調査・削除対応のため保存データを確認できます。")}</p><p>{t("失敗ログには確認ID、日時、処理段階、検証項目、モデル、処理時間を残します。入力文・生成本文・APIキーは失敗ログに含めません。ホスティング事業者は通信の運用ログを記録する場合があります。")}</p><p>{t("アカウントとクラウドのデータは、下からすぐに削除できます。外部サービスの運用ログ・バックアップには各社の保持方針が適用されます。カードの表示を速めるため、アカウント別の前回データをこの端末に保存します。このキャッシュはログアウト時に削除します。準備中・失敗した教材の入力は再開用に端末に残ります。以前のブラウザ保存データもその端末に残るため、必要ならブラウザのサイトデータも削除してください。")}</p>
 {signedIn?<><button className="button button-secondary" disabled={busy} onClick={()=>{void withdraw()}}>{t(aiConsentText.withdraw)}</button><button className="button button-secondary" disabled={busy} onClick={()=>setConfirm(!confirm)}>{t("アカウントを削除")}</button>{confirm&&<div className="phrase-source"><p>{t("アカウント、フレーズ、教材、学習履歴をすべて削除します。元に戻せません。")}</p><p className="form-note">{t("Appleでもログインしたことがある場合は、iPhoneの設定からSpeakRecallとの連携も解除してください。")}</p><button className="button button-danger" disabled={busy} onClick={()=>{void remove()}}>{busy?t("削除中…"):t("すべて削除する")}</button></div>}</>:<p className="form-note">{t("アカウントの削除にはログインしてください。")}</p>}{message&&<p role="status" className="form-note">{t(message)}</p>}</div></section>
}
