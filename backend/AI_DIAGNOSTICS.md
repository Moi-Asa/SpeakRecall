# AI生成の失敗記録

認証済みのAI生成で、生成枠の確保後に失敗した処理を記録します。過去の失敗を復元する機能ではありません。ログインエラーや利用枠の拒否など、生成開始前の失敗はこの記録の対象外です。

## 保存先

- Supabase: 既存の`public.ai_requests`の失敗行に、`result.failure`として保存します。既存のサーバー専用権限を利用し、SQLの変更は不要です。
- ローカル: `backend/logs/ai_failures.jsonl`。1行1件のJSONです。最大2MB×4ファイルにローテーションします。ログはGit管理対象から除外しています。

Supabaseへ書き込めない場合もローカルログを残します。ローカルディスクとSupabaseの両方が書き込み不能な場合には保存できません。生成成功のキャッシュ・利用枠の集計とは分けて扱い、診断保存の失敗で元のエラーを上書きしません。

## 記録項目

`request_id`（画面の確認ID）、`at`（UTC）、`stage`（suggest/materials）、`code`、`reason`、`issues`（検証対象フィールドと型）、`model`、`prompt_version`、`duration_ms`を記録します。

例：`scene_too_long`と`conversation_practice.context / string_too_long`なら場面説明が上限を超えています。`classification_mismatch`なら分類と学習対象の対応が不正、`target_mismatch`なら応用問題で構文・表現を維持できていません。複数の型違反は最大20件記録します。意味検証の違反は最初に検出されたものになります。

入力文・生成本文・認証トークン・APIキー・生の例外メッセージは記録しません。そのため意味の誤りを本文ごと再現するログではありません。必要な場合だけ対象フレーズを別途確認します。

## 調べ方

画面に出た「確認ID」を使い、ローカルのJSONLを検索するか、SupabaseのSQL Editorで次を実行します。

```sql
select id, created_at, stage, result->'failure' as failure
from public.ai_requests
where status = 'failed'
order by created_at desc
limit 20;
```

SQL Editorやサーバー専用キーへのアクセスを持つ管理者だけが診断を取得できます。一般ユーザーへの履歴公開や権限の追加は行っていません。実装反映にはバックエンドを再起動（reload起動なら自動反映）し、ブラウザを更新してください。
