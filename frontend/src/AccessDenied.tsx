import {uiText as t,useUiLanguage} from "./uiLanguage";
export default function AccessDenied({onRetry,onLogout,busy}:{onRetry:()=>void;onLogout:()=>void;busy:boolean}){
 useUiLanguage();
 return <section><h1 className="small-heading">Access restricted</h1><div className="phrase-form"><p>{t("SpeakRecallは現在αテスト中です。このアカウントにはまだ利用権限がありません。")}</p><p className="form-note">{t("Googleログインは完了しています。利用には管理者からの許可が必要です。")}</p><button className="button button-secondary" disabled={busy} onClick={onRetry}>{t("利用権限を再確認")}</button><button className="button button-primary" disabled={busy} onClick={onLogout}>{t("ログアウトして別のアカウントでログイン")}</button></div></section>
}
