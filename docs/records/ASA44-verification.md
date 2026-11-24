# ASA-44 Googleログイン

既存Supabaseクライアント・セッション保存・認証監視・下部Log outを利用し、Continue with Googleを追加しました。追加のSQLや依存パッケージは不要です。

`signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin}})`を呼び、同じタブで認証先へ移動します。ローカルホストをコードに固定していません。SupabaseのSDKが戻りURLのセッションを検出し、localStorageで維持・自動更新します。

認証監視は同じユーザーのSIGNED_INを重複処理せず、練習途中の画面を初期化しません。初期セッション取得が遅れても、途中で行ったログアウトを取り消しません。別ユーザーへの切り替えではアプリ内のカード・選択・練習キューを初期化します。ログアウト失敗は画面に安全な文言で表示します。

## Windowsでの確認

1. 起動済みでなければ、PowerShellで以下を実行します。

```powershell
cd C:\Users\asahi\speakrecall\frontend
npm.cmd run dev -- --host 127.0.0.1 --port 5174
```

2. 通常のEdge/Chromeで`http://127.0.0.1:5174/`を開き、Continue with Googleを押します。
3. Googleで利用する本人のアカウントを選び、必要な認証操作を行います。
4. 同じ`http://127.0.0.1:5174/`へ戻り、Today's Reviewが表示されることを確認します。
5. ページを再読み込みしてログインが維持されることを確認します。
6. 下部のLog outを押し、ログイン画面へ戻ることを確認します。
7. 再ログインし、同じアカウントのカード・復習履歴が残ることを確認します。

Project URLとPublishable keyは既存の`frontend/.env.local`のVITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEYを利用します。Google Client SecretやSupabase Secret/service_roleキーをフロントに追加しません。開発者ツールやチャットにトークンを貼る必要はありません。

## iPhoneなど別端末

別端末の`127.0.0.1`はその端末自身です。PCのLANアドレスなど実際に端末から到達できるURLで開きます。

- Viteを`npm.cmd run dev -- --host 0.0.0.0 --port 5174`で起動します。
- その実際のフロントURLをSupabase Redirect URLsに登録します。
- バックエンドの到達先、host、CORS_ORIGINSも同じLAN接続に合わせます。
- 公開URLはHTTPSを使い、iPhone Safariで実際にログイン・再読み込みを確認します。

URL ConfigurationとGoogle Provider設定はユーザー側で完了済みとの前提で変更していません。[Supabaseのリダイレクト仕様](https://supabase.com/docs/guides/auth/redirect-urls)・[公式OAuth API](https://supabase.com/docs/reference/javascript/auth-signinwithoauth)

ASA-16の招待制を有効にした環境では、Google認証に成功してもアプリ利用にはalpha_accessが必要です。サインアップを停止している場合は先に対象ユーザーを招待してください。Googleログイン追加によって招待制を解除していません。

自動検証はSDK呼び出し・origin維持・セッション復元・ログアウトとの競合・重複イベント・アカウント切り替え・安全なエラー表示をモックで確認します。本人のGoogleアカウントでの認証完了とiPhone実機確認は、本人の操作で確認が必要です。

ブラウザ検証ではContinue with Googleから実際のGoogleログイン画面まで遷移し、戻り先が127.0.0.1:5174になっていることを確認しました。本人のメール入力・認証完了は代行していません。
