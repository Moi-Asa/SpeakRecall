# ASA-45 公開前監査（2026-11-03・日本時間）

## 判定

**現時点では、友達5人への非公開α版公開は保留です。** 実プロジェクトでprivate_enabled=false、alpha_access=trueのアカウント0件を確認しました。招待制とα版全体の月150カード制限はまだ有効ではありません。ユーザー別の月30/300カード制限はコード・SQLに存在します。

本番公開先の実URL・本番環境変数、実DBの全ポリシー定義、2つの実アカウントを使った分離試験、GitHub履歴は未確認です。これらが完了するまで公開可とは判断しません。

## 実環境で確認したこと（読み取りのみ）

| 項目 | 観測結果 |
|---|---|
| 対象テーブルの存在 | profiles / cards / review_history / practice_attempts / ai_usage / ai_jobs / ai_requests / alpha_config / deletion_requests はservice側でlimit=0の取得200 |
| 匿名での直接取得 | 公開キーだけの同じ9テーブル取得はすべて401。実データは取得していない |
| Google Provider | 有効 |
| 新規登録 | disable_signup=true |
| 招待モード | private_enabled=false。**公開前の有効化が必要** |
| 許可済み人数 | 0件。**先に管理者・テスターを許可する必要あり** |
| ローカルAPI | 無効Bearerでカード取得401、匿名のAI候補生成401 |
| ローカル設定 | ENVIRONMENT=local、ALLOW_LOCAL_AI=false、CORSにワイルドカードなし |

匿名の401はアクセス拒否の確認であり、RLSフラグや認証済みユーザー用のポリシーが正しいことまで証明しません。サービスキーはRLSをバイパスするため、そのキーで取得できることもRLSの検証にはなりません。

## コード・ローカルDBで確認したこと

| 確認項目 | 結果と制限 |
|---|---|
| RLS | マイグレーションを適用したローカルPostgreSQLエンジンでは対象9テーブルで有効。ホスト済みDBのフラグは未確認 |
| 所有者分離 | cardsはUSINGとWITH CHECKでauth.uid()に一致する所有者だけ。profiles / ai_usage / review_history / practice_attemptsは本人の参照だけ。AIジョブ・リクエストはクライアントに権限なし |
| 応用問題 | 別テーブルではなくcards.materialsのJSONに保存するため、cardsと同じRLSが適用される |
| 作成・編集・削除 | 通常APIのカード操作は利用者のBearerでRESTを実行し、service_roleで代行しない。入力モデルはuser_idを拒否。クエリに他人のIDを加えても所有者を変更しない |
| JWT | FastAPIはSupabaseの/auth/v1/userにBearerを送り検証。クライアント側でデコードしたsubや入力user_idを信用しない。偽造・期限切れ相当の検証失敗は401 |
| 履歴 | RPC内でauth.uid()とcard_idの所有者をチェック。イベントIDで二重保存を防ぎ、未完了・個別練習では復習予定を更新しない |
| 利用量 | 参照は検証済み本人IDをサーバーが指定。クライアントによるプラン・利用枠・API履歴の直接更新は禁止 |
| AI制限 | 新規ジョブの月次カウントを利用量行のFOR UPDATEで直列化。1ジョブ4回、分類/教材段階3回、候補2回、ユーザー別1分6回、90秒lease。SDKの自動リトライなし |
| α版共通制限 | private_enabled=trueの場合に限り、招待チェックと共通150カードをadvisory lock付きで適用。現DBはfalseで未稼働 |
| 未認証AI | 4ルート（generate/suggest/classify/materials）すべて認証前に実AIを呼ばないことをモック確認 |
| 本番設定 | ENVIRONMENT=productionでは認証なしローカルAI不可、明示HTTPS CORS、Supabase必須。招待モード未設定ならreadiness 503。本番Render設定は用意済みだが実デプロイは未確認 |

本人の履歴・利用量は、アプリから必要な範囲を参照またはRPC経由で保存します。任意に自己の利用枠やAIログを改変できる権限を付けてはいません。

## 秘密情報

- 現在のOpenAIキー・サーバー用Supabaseキーが、環境ファイルを除くソース86ファイルへそのまま含まれていないことを検査しました。キー値自体は出力していません。
- 配信ビルドについて既存の秘密キー検出とソースマップ混入チェックを実施します。Publishable/anonキーは公開用で、公開される前提です。
- .gitignoreは.env・.env.*（.env.example除外）・ログ・dist・node_modules・.venvを除外します。Dockerも.envをコピーしません。
- この作業フォルダと上位には.gitがなく、Gitコマンドも見つかりませんでした。**Gitの過去コミットやGitHub上に漏れていないことは未確認です。** 過去に含めたキーは.gitignore追加では消えず、失効・再発行が必要です。
- 実装上の修正：Settingsのhide_input_in_errorsを有効にし、設定エラーの文字列表現に環境変数の秘密値が出ないようにしました。回帰テストを追加しています。
- 生成失敗ログは入力文・生成本文・トークンを含めず、確認IDと安全な分類コード・検証箇所を保存します。

## 公開前に行う手順

1. Supabase SQL Editorで`supabase/audits/ASA45_READ_ONLY.sql`を実行してください。SELECTのみです。テーブルのrls_enabledがすべてtrueであること、匿名の権限がないこと、own_cardsのUSING/WITH CHECK、不要な広いポリシーがないこと、サーバー用・internal関数をanon/authenticatedが実行できないことを確認します。最後の関数定義で実際の本番SQLとマイグレーションを照合できます。
2. `supabase/audits/ASA45_ENABLE_PRIVATE.sql`のOWNER_UUIDを、Authentication → Usersで確認した自分のUUIDに置き換えて実行します。実在する管理者プロフィールを許可した上で招待制を有効にします。0人のまま有効化しません。破壊的な変更はありません。許可した自分でログインできることを確認してください。
3. テスター5人を招待し、各profiles.alpha_access=trueを設定します。管理者＋5人までです。新規登録停止は維持します。
4. RenderでENVIRONMENT=production、ALLOW_LOCAL_AI=false、HTTPSの正確なCORS_ORIGINSを設定します。公開URLでscripts/alpha_smoke.pyを実行します。実URLがない現時点では未実施です。
5. 2つの実アカウントで本人のテスト用カードを用意し、他人のカードIDでGET/PATCH/DELETE/履歴保存できないことを確認します。実ユーザーの既存カードで削除試験をしてはいけません。この監査では実データの書き込み・削除はしていません。
6. GitHubのリポジトリとコミット履歴を秘密検出で検査してから共有します。秘密キーをチャットに貼る必要はありません。

RLSを修正する必要があるかは、実DBのSELECT結果を確認して判断します。現時点ではマイグレーション上のポリシーを無断で入れ替えたり、テーブルを作り直したりしていません。もし不整合が見つかった場合は対象を絞った非破壊の修正SQLを作成します。

## 検証範囲と残るリスク

ローカルSQLエンジンとモックAPIで、RLS・他人のID・無効JWT・匿名AI・月次上限・再送・秘密値のエラー表示をテストしています。本番の実ユーザー間テストや負荷試験ではありません。支出を円単位で保証する仕組みではなく、API枠・出力トークン・リクエスト数の制限です。手動カード保存の総容量や大量の通常リクエストに対するサービス全体のDoS対策は限定的なので、5人の招待α版を超える一般公開前には、リクエストサイズ・保存容量・レート制限も追加検討してください。

実際のSQL適用・ユーザーデータ変更・キーの再発行・Git公開・Render設定変更はこの監査では行っていません。
