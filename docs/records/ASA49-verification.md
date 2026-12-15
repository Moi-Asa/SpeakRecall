# ASA-49 用途別モデル切替

## 呼び出し分担

| 処理 | API | モデル | reasoning.effort |
|---|---|---|---|
| 英文候補 | /phrases/suggest | gpt-6-luna | none |
| 学び方の提案 | /phrases/classify | gpt-6-luna | none |
| 確定英文・分類から教材生成 | /phrases/materials | gpt-6.1-terra | none |
| 互換用の教材一括生成 | /phrases/generate | gpt-6.1-terra | none |

英文を選択・編集 → 学び方を確認 → 教材生成・保存の既存フローを維持しています。手動カードの通常登録・復習・履歴保存はAIを呼びません。モデル切替のための追加AIリクエストや自動再試行はありません。

## バックエンド環境変数

```dotenv
OPENAI_EXPRESSION_MODEL=gpt-6-luna
OPENAI_MATERIALS_MODEL=gpt-6.1-terra
OPENAI_EXPRESSION_REASONING_EFFORT=none
OPENAI_MATERIALS_REASONING_EFFORT=none
```

全項目に上記のデフォルト値があります。旧OPENAI_MODELは使用しません。Renderに残っているOPENAI_MODEL=gpt-4o-miniは新しい用途別設定を上書きしません。モデル・推論設定はバックエンドだけに置き、フロントのVITE変数は追加していません。実際の.envやAPIキーは変更していません。

render.yamlも4項目に変更しました。Blueprintの同期を利用していない場合は、Render → speakrecall-api → Environmentでこの4項目を設定し、APIを再デプロイしてください。SQL変更やSupabaseマイグレーションは不要です。

## 互換性と料金の判断

公式の[Luna仕様](https://developers.openai.com/api/docs/models/gpt-6-luna)と[Terra仕様](https://developers.openai.com/api/docs/models/gpt-6.1-terra)で、Responses API・Structured Outputs・noneの対応を確認しました。利用中APIアカウントのモデル参照も両方成功しています。

既存のResponses API/Pydanticスキーマ、store=false、出力上限3600、タイムアウト20秒（環境変数で変更可能）、SDK自動再試行なしを維持しています。temperature等のパラメータは追加していません。none以外の推論を使う場合は、出力枠に推論トークンも含まれる点と、品質・遅延・料金を再確認してください。

まずnoneで必要な構造・分類・英文保持・重複禁止などの既存検証を満たすことを確認し、低コストの初期設定として採用しました。他effortとの同条件の定量比較は未実施なので、noneが常に最良の品質・料金だとは主張しません。

## 少数の実API確認（2026-11-05）

ユーザーデータを使わず、合成例「結局行かなかった / I ended up not going.」で2回だけ実行しました。

| 処理 | モデル | effort | 入力token | 出力token | 所要時間 | 結果 |
|---|---|---|---:|---:|---:|---|
| 分類 | gpt-6-luna | none | 340 | 82 | 約3.1秒 | pattern、入れ替え部分・使用例あり |
| 教材 | gpt-6.1-terra | none | 1473 | 341 | 約5.8秒 | 確定英文・分類を保持、応用3問、全検証成功 |

公式の標準・非キャッシュ単価で計算した2回合計の概算は約US$0.003253です。実請求額・地域や処理モード等の条件は別途適用されます。今回の直接プロバイダ検証は本番ユーザーのカード・AI利用履歴・月間枠を書き換えていません。結果はローカルのbackend/logs/asa49_live_smoke.jsonへ安全なメタデータだけ保存しました。

再実行用scripts/asa49_live_smoke.pyは`--run-paid-check`を明示した場合だけ最大2回の有料リクエストを行います。通常のテストには含めていません。

## 記録・制限・キャッシュ

- 実行回数と入力/出力トークンは従来どおりai_requests/ai_usageへ集計します。
- 失敗ログのmodelは実際のルーティング先を記録し、reasoning_effortも追加しています。
- キャッシュのキーにはモデル・effort・プロンプト版を追加しました。別モデルで生成した結果を新モデルの結果として再利用しません。同じ設定・同じ入力の再送は再利用します。
- Free月30カード、α版共通月150カード、1ジョブ4回等のSQL制限は変更していません。
- 応答本文や秘密キーをモデル設定のログに出していません。

## テスト

新規test_model_routing.pyで4経路の送信モデル、none、1回の呼び出し、トークン集計、用途別上書き、旧共通モデル設定の無効化、モデル/effort別キャッシュをモック検証します。既存の生成フロー・手動保存・認証・RLS・月間制限のテストとnpm run buildも実行します。

変更ファイル：backend/app/config.py、phrases.py、cloud.py、main.py、backend/.env.example、README.md、backend/tests/test_model_routing.py、render.yaml、scripts/archive/asa49_live_smoke.py。
