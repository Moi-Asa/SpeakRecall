import {uiText as t,useUiLanguage} from "./uiLanguage";
export default function AccessDenied({onRetry,onLogout,busy}:{onRetry:()=>void;onLogout:()=>void;busy:boolean}){
 useUiLanguage();
 return <section><h1 className="small-heading">{t("まだ利用できません")}</h1><div className="phrase-form"><p>{t("ログインは完了しています。このアカウントでは、まだSpeakRecallを利用できません。")}</p><p className="form-note">{t("別のアカウントでログインするか、時間をおいて再確認してください。お困りのときは speakrecall@gmail.com へご連絡ください。")}</p><button className="button button-secondary" disabled={busy} onClick={onRetry}>{t("利用権限を再確認")}</button><button className="button button-primary" disabled={busy} onClick={onLogout}>{t("ログアウトして別のアカウントでログイン")}</button></div></section>
}
