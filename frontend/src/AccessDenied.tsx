export default function AccessDenied({onRetry,onLogout,busy}:{onRetry:()=>void;onLogout:()=>void;busy:boolean}){
 return <section><h1 className="small-heading">Access restricted</h1><div className="phrase-form"><p>SpeakRecallは現在αテスト中です。このアカウントにはまだ利用権限がありません。</p><p className="form-note">Googleログインは完了しています。利用には管理者からの許可が必要です。</p><button className="button button-secondary" disabled={busy} onClick={onRetry}>利用権限を再確認</button><button className="button button-primary" disabled={busy} onClick={onLogout}>ログアウトして別のアカウントでログイン</button></div></section>
}
