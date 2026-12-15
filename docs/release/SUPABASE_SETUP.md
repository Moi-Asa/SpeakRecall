# ASA-26 Supabaseの初期設定

ローカル実装は完了しています。クラウドへの反映には、ご自身のSupabaseプロジェクト作成と以下の設定が必要です。キーやパスワードをチャットに貼る必要はありません。

## 1. プロジェクトを作る

1. https://supabase.com/dashboard でログインし「New project」を選択します。
2. プロジェクト名をSpeakRecallなどにし、データベースのパスワードを設定します。パスワードは手元の安全な場所に保管してください。
3. 利用可能なら東京など近いリージョンを選び、作成完了を待ちます。

## 2. テーブルを作る

1. 左メニューの「SQL Editor」で新しいクエリを開きます。
2. `supabase/migrations/20261103_asa26.sql` の内容をすべて貼り付け、Runを押します。
3. この初期SQLは新しいプロジェクトに一度だけ実行してください。同じSQLを繰り返すと既存テーブルのエラーになります。

カード・履歴・利用枠・プロフィールを作成し、ユーザー別のRLSを有効にします。SQLを途中だけ実行せず、全体を実行してください。

## 3. 環境変数を設定する

プロジェクトのConnectまたはSettings → API KeysからURLとキーを確認します。公開用はPublishable key（旧形式ではanon）、サーバー用はSecret key（旧形式ではservice_role）です。

`backend/.env` に追加します。既存のOPENAI_API_KEYなどは消さないでください。

```dotenv
SUPABASE_URL=https://あなたのプロジェクト.supabase.co
SUPABASE_PUBLISHABLE_KEY=公開用キー
SUPABASE_SERVICE_ROLE_KEY=サーバー専用キー
ALLOW_LOCAL_AI=false
```

`frontend/.env.local` に追加します。

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000
VITE_SUPABASE_URL=https://あなたのプロジェクト.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=公開用キー
```

サーバー専用キーとOpenAIキーはfrontendやVITE_から始まる変数に入れないでください。`.env`類は共有・コミットしないでください。設定例は各フォルダの`.env.example`にもあります。

## 4. メール認証とURLを設定する

Authenticationのメールプロバイダーを有効にし、URL ConfigurationのSite URLを実際に使う画面のURL（例：`http://127.0.0.1:5174`）にします。Redirect URLsにも同じURLを追加します。アプリではメールアドレスとパスワードで登録・ログインします。メール確認が有効な場合は届いたメールで確認してからログインしてください。

## 5. 再起動する

環境変数を変更したら既存サーバーをCtrl+Cで終了し、別々のPowerShellで起動します。

```powershell
cd C:\Users\asahi\speakrecall\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```powershell
cd C:\Users\asahi\speakrecall\frontend
npm.cmd run dev -- --host 127.0.0.1 --port 5174
```

ポートを変更する場合はVITE_API_BASE_URLとバックエンドのCORS_ORIGINSも合わせてください。スマートフォンなど別端末から接続する場合はPCのLANアドレスを使用し、開発サーバーのhost、CORS、認証リダイレクトURLをその接続先に合わせます。

## 6. 動作確認

- 登録・メール確認・ログイン・再読み込み・ログアウトを確認します。
- Manualで日本語と英文を登録し、編集・削除・復習できることを確認します。AI利用枠は消費しません。
- AIのSuggest→英文確認→教材生成は同一カードの枠を1枚分使います。実際のAI生成にはOpenAI利用料金が発生します。
- 既存のブラウザ保存カードは、ログイン後の「確認してクラウドに移行」を押した場合だけ移行します。元のローカルデータは残します。
- 別アカウントでもログインし、他人のカードが表示されないことを確認します。

## 利用枠・復習の仕様

Freeは月30枚、Proは月300枚のAI枠です。月は日本時間で区切ります。課金・プラン変更画面は今回の実装に含みません。手動登録にはアプリ独自の枚数上限を設けていませんが、Supabase等のストレージ容量は適用されます。

AI枠は最初の生成開始時に確保し、キャンセルや失敗でも戻しません。1カードの生成ジョブは合計4リクエスト、候補生成2回・教材生成3回までです。同時生成を制限し、進行中の占有は90秒で解除します。1ユーザーの新規生成リクエストは1分6回までです。同じジョブ・同じ入力の完了済み生成はキャッシュから返します。

（以下は初期の3択の説明。今の間隔は [REVIEW-INTERVALS-20261125.md](../records/REVIEW-INTERVALS-20261125.md)）復習はGoodで次回を1日・3日・7日後へ進め、Againで1日後に戻し、Hardは段階を保ったまま1日後にします。履歴保存の再試行では同じイベントを二重計上しません。手動カードは元の英文だけで練習でき、応用教材は明示的なAI生成操作で追加します。

## 検証範囲

ローカルのPostgreSQL互換エンジンでSQLの実行、2ユーザーのRLS、同時利用枠、再試行、復習日付を自動検証しています。未作成のSupabaseプロジェクトへのSQL適用、実メール配送、実アカウントでの接続は設定後に確認が必要です。

参考： https://supabase.com/docs/guides/api/api-keys ・ https://supabase.com/docs/guides/database/postgres/row-level-security
