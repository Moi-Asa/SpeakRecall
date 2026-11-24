# ASA-16 非公開α版の公開手順

公開用コードと設定を準備済みです。Render/GitHubのアカウント接続・公開URL・招待先が未設定のため、実際のデプロイと5人の実機確認はまだ行っていません。DockerもこのPCにはないため、コンテナのビルドは未確認です。

## 1. Supabaseを準備する

ASA-26、ASA-14適用済みのプロジェクトで、`supabase/migrations/20261103_asa16.sql`をSQL Editorから1回実行します。この時点ではprivate_enabled=falseなので既存のローカル利用は継続できます。

Authentication → Usersからテスター5人を招待します。管理者と合わせて最大6アカウントまで許可できます。招待メールやログインリンクを一般のテスターへ送るにはCustom SMTPの設定が必要です。Supabase標準のメール送信は組織メンバー以外への送信に制限があり、一般公開テスト向けではありません。[公式SMTP手順](https://supabase.com/docs/guides/auth/auth-smtp)

招待ができたらUsersで各アカウントのUUIDを確認し、管理者を含めて許可するUUIDを設定します。以下の値を実際のUUIDに置き換えます。

```sql
update public.profiles set alpha_access=true
where user_id in ('管理者のUUID', 'テスター1のUUID');
-- 残り4人も同様に追加する。合計6アカウントまで。
update public.alpha_config set private_enabled=true where id=true;
```

AuthenticationのGeneral Configuration / Sign Inの設定で「Allow new users to sign up」をOFFにします。公開版の画面も新規登録を表示せず、既存アカウントへのメールリンクログインだけを使います。UIだけでなくSupabase側でも登録停止が必要です。[公式の認証設定](https://supabase.com/docs/guides/auth/general-configuration)

許可の解除は該当profiles行のalpha_access=falseにします。API、通常テーブルのRLS、直接呼び出せる復習・履歴RPCでも未許可ユーザーを拒否します。ブラウザから公開キーを使って直接アクセスしても制限されます。

## 2. GitHubへコードを保存する

プライベートリポジトリを作り、作業フォルダをアップロードします。`.env`、`.env.local`、`.venv`、node_modules、dist、ログはアップロードしません。`.gitignore`を追加済みです。Git管理が未設定の場合はGitHub Desktopなどでこのフォルダをリポジトリにし、Publish repositoryでPrivateを選びます。

## 3. Renderへ接続する

Renderにログインし、New → Blueprintからリポジトリを接続します。ルートの`render.yaml`がAPI（Docker）とフロント（Static Site）を定義しています。キーの入力はRenderのEnvironmentで行い、コードに書きません。

| サービス | 変数 | 値 |
|---|---|---|
| API | ENVIRONMENT | production（設定済み） |
| API | ALLOW_LOCAL_AI | false（設定済み） |
| API | CORS_ORIGINS | `["https://フロントの実URL"]` |
| API | SUPABASE_URL | Supabase Project URL |
| API | SUPABASE_PUBLISHABLE_KEY | 公開キー |
| API | SUPABASE_SERVICE_ROLE_KEY | サーバー専用キー |
| API | OPENAI_API_KEY | サーバー専用OpenAIキー |
| フロント | VITE_API_BASE_URL | `https://APIの実URL`（末尾/api/v1は不要） |
| フロント | VITE_SUPABASE_URL | Supabase Project URL |
| フロント | VITE_SUPABASE_PUBLISHABLE_KEY | 公開キー |
| フロント | VITE_INVITE_ONLY | true（設定済み） |

URL確定後に相互の値を更新し、両方を再デプロイします。VITE変数はビルド時に読み込むため、変更後は必ずフロントを再ビルドします。SUPABASE_SERVICE_ROLE_KEYとOPENAI_API_KEYをフロントに設定してはいけません。

SupabaseのAuthentication → URL ConfigurationでSite URLとRedirect URLsにフロントのHTTPS URLを設定します。招待メールのリンクもそのURLへ戻るようにします。

BlueprintはFreeを指定しています。無料Web Serviceはアイドル時に停止し、再アクセスの起動に時間がかかります。ローカルファイルは再起動で失われるため、長期の生成失敗記録はSupabaseを参照します。Renderの帯域・ビルド利用量も別に管理してください。課金プランへの変更はこの作業では行っていません。[Renderの無料枠](https://render.com/docs/free)・[Blueprintの仕様](https://render.com/docs/blueprint-spec)

## 4. 料金・ログ

- Freeユーザー月30カード、α版全体月150カード（日本時間の月単位）。
- 1カードのジョブ合計4リクエスト、候補2回・分類/教材段階3回まで。分類提案も同じ枠内です。
- ユーザー別1分6回の既存制限と、進行中ジョブのロックを維持します。
- 月間150カード上限は新規ジョブに適用し、確保済みジョブの再試行・キャッシュ取得は既存制限の範囲内で可能です。金額そのものを保証する上限ではありません。
- 復習・画面移動・保存済み教材の閲覧ではAIを呼びません。
- 失敗内容はSupabaseとローテーションログに記録します。詳細はbackend/AI_DIAGNOSTICS.md参照。

## 5. 削除依頼の対応

アプリのPrivacyからログイン済みユーザーが削除依頼を登録できます。依頼だけで自動削除は行いません。

管理者はSQL Editorで`select * from public.deletion_requests order by requested_at;`を確認し、Authentication → Usersで本人のUUIDに一致するアカウントを削除します。auth.usersへの外部キーによりカード、教材、履歴、利用量、依頼行も削除されます。間違ったユーザーを削除しないようUUIDを確認します。既存JWTの失効までのアクセスも避けるため、先にprofiles.alpha_access=falseにしてください。端末の古いlocalStorageや各提供者の運用ログ・バックアップは別管理です。

## 6. 公開後の確認（未実施）

```powershell
python scripts/alpha_smoke.py --frontend https://フロントURL --api https://APIのURL
```

HTTPS、readiness、匿名のカード取得拒否、APIドキュメント非公開を読み取り専用で確認します。SPEAKRECALL_TEST_TOKEN環境変数に招待ユーザーの一時的なアクセストークンを設定すると本人のカード取得も検証します。トークンはチャットやコマンド引数へ貼りません。未設定の場合は認証付き確認をSKIPと明示します。

公開前のビルドでは`python scripts/check_release.py`で秘密キーらしき値・ソースマップの混入を確認します。これは完全な秘密検出を保証するものではありません。

テスター5人それぞれについて、iPhone Safariなど実端末でメールログイン→手動登録→再読み込み→復習→履歴→個別練習→削除依頼の導線を確認します。別アカウントのデータを読めないこと、未招待アカウントを拒否すること、公開Supabaseのサインアップが停止していることも確認します。実AIを試す場合は利用料金が発生するため、手動カードのスモークテストとは分けて行います。

α版公開完了と判断するのは、上記の本番URL・認証・メール・5人の実機確認が終わってからです。
