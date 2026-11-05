# ASA-60 / ASA-61 検証記録

2026-11-05。ASA-60の指示に従い、同時実装が指定されたASA-61のプロンプト整理・比較を含める。

## 動作

- 新教材はexerciseVersion=2。reaction/pattern/vocabularyを補助メタデータとして残し、各問題のpracticeMethods（transformation / expansion / context）で自然な応用方法を記録。固定配分なし。旧カードの同一返答ルールは旧形式でのみ保持し、新形式に分類別の練習制約を適用しない。
- 確定英文を保持し、既存Terra生成1回で応用5問＋会話2問をまとめる。全解答にtarget_formsのいずれかを含める。新形式は応用の全文重複を禁止し、元英文単独の有用なcontextは1回許容。原文の後に発話が続く場合、Expansionタグの欠落は追加AIなしで補完。
- 日本語で短い場面と発話内容を明記し、英文の先出しを検出。模範は唯一の正解ではない旨を解答後に表示。自動採点は追加しない。
- 文法は必要な場合だけ付け、不要ならnull。primary_skillもnull可。文法オブジェクト内のnullをHTTPで落とさないよう修正し、フロントの6軸検証と整合。
- 保存済み7問を再利用。復習中の追加AIは0回。初回は元フレーズ、完了済みReviewは応用から。Again→元、Hard→応用、Good→会話、Good2連続/最大5回、復習予定更新は完了時の1回を維持。
- セッション内で解答を見た後はrecall_context=after_reference、見る前の初問はindependent。解答表示後の問題切替やRestartもafter_reference。古いcheckpoint/履歴はunknownとして扱い、過去の認知状態を推測しない。この値はセッション内の表示条件であり、過去に一度も表現を見ていないという意味ではない。
- methodsは既存materials JSONへ保存。履歴はpractice_methods/recall_contextへ保存し、集計は想起条件を分けた参考件数のみ。能力診断やランダム出題の重み変更は追加しない。

## 主なファイル

- backend/app/prompts.py：候補/分類/教材の役割別プロンプト。phrase_v8、classification_v2、exercise_v11。旧版はscripts/evals/baseline_v7.json。
- backend/app/phrases.py、cloud.py、main.py、diagnostics.py：新形式の検証、後方互換、履歴型、原文を含めない生成ログ。
- frontend/src/api.ts、variationValidation.ts、grammar.ts、cloudApi.ts：型、ターゲット検証、保存と読込。
- practiceModel.ts、practiceSessionStorage.ts、PracticeSession.tsx：問題単位のタグと想起条件、ルーティング/再開。
- grammarStats.ts、practiceMethodStats.ts：自己評価の参考集計。タグが重なるため合算を能力値にしない。最低5イベントかつ3設問の目安。
- supabase/migrations/20261105_asa60.sql：追加列と既存v2 RPCの拡張。所有者/RLS・canonicalな設問/タグ検証・再送競合検出・最終1回の予定更新を維持。

## SQL

利用者がSQL Editorで実行済み。limit=0で追加列の存在を確認（実ユーザーの行は取得せず）。ローカルPGliteで再適用、他ユーザーの参照防止、不正タグ/想起条件の拒否、再送、1回だけの予定更新を検証。旧データは削除・バックフィルしない。

## 品質比較

20表現の入力・確認観点をcases.jsonに用意。reaction/pattern/vocabulary各3つ、計9表現の手作業で作った合成教材を回帰テストに使用。20表現すべてを実APIで生成した結果ではない。Actually, never mind. / I ended up staying home. / I was reluctant to go.の3表現を、同じモデル・effort・入力で旧版と最終版で実生成比較。候補生成Lunaは同じ1表現で旧新比較。中間修正の実測も別ファイルに保持。

最終3表現の21問はエージェントが目視し、自然さ・日本語の明確さ・ターゲット関連性・多様性・難化・タグを確認。第三者の人間/実利用者による評価は未実施。quality_review.jsonに観点別の所見を保存。構造検証だけでは意味的正確性を保証できない。

例：

- 「探し物を手伝ってと頼んだ後、頼みを取りやめて、見つけたと言う。」→ Actually, never mind. I found it.
- 「手伝いのお願いを取りやめて、自分でやると言う。」→ Actually, never mind. I'll do it myself.
- 「雨が降ったので、結局家にいたと言ってください。」→ I ended up staying home because it rained.

旧版Never mindは5問とも同じ英文だった。最終版は短答1問＋異なる続き4問。end upでは理由・否定・疑問・別場面、reluctantでは変形・理由・会話が生成された。新しい問題形式は新規生成/明示的な教材再生成に適用し、既存カードを勝手に再生成しない。

| Terra入力 | 旧 input/output | 新 input/output | 旧→新 時間 | 旧→新 USD概算 |
|---|---:|---:|---:|---:|
| Actually, never mind. | 2182 / 836 | 1973 / 1256 | 12.406→18.766秒 | 0.006362→0.008253 |
| I ended up staying home. | 2188 / 820 | 1979 / 874 | 12.328→11.859秒 | 0.006288→0.006349 |
| I was reluctant to go. | 2185 / 882 | 1976 / 861 | 11.906→11.313秒 | 0.006595→0.006281 |

平均はinput2185→1976（約9.6%減）、output846→997（約17.8%増）、12.213→13.979秒。費用概算平均0.006415→0.006961ドル（約8.5%増）。835 tokensは以前の単発値であり削減目標にはしない。品質を優先し、コスト削減が達成されたとは主張しない。Never mindは設定の20秒timeoutに近い測定で、混雑時の再試行は引き続き必要になり得る。

Lunaは493/393 tokens・6.906秒→607/373 tokens・4.547秒。旧4候補から新3候補へ、強めのforget it等のニュアンス差を明記。費用概算0.0002458→0.0002472ドル。

費用は[OpenAI公式Standard料金](https://developers.openai.com/api/docs/pricing?tab=suite)の未キャッシュ単価（Terra input $1/output $5、Luna $0.10/$0.50、各100万tokens）による概算。請求実額・キャッシュ割引・契約のservice tierは未照合。比較は各入力1回なので統計的改善やp95の証明ではない。初回旧新6回＋中間修正/最終再測定9回＋Luna2回、計17回の合成実生成。ユーザーデータやSupabaseカードの変更なし。

## プロンプト管理

コード内の役割定義とschema/validationを分離。prompt_versionはリクエストハッシュに含め、旧プロンプトのキャッシュを誤用しない。ai_generations.jsonlにmodel、effort、prompt_version、input/output tokens、duration、成功/失敗のみをローテーション保存。原文・模範・APIキー・providerの生エラーは記録しない。候補選択/編集、Free月30枚、Manual無制限、認証は維持。

公式資料：[Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)、[Evals](https://developers.openai.com/api/docs/guides/evals)。バージョンと同一入力の比較で評価し、schema適合と意味の品質は区別する。

## 検証結果と範囲

- フロントエンド/DB177件、バックエンド147件（計324件）成功。build、lint、公開アセット秘密情報検査成功。
- 9合成表現で5+2の保存/読込、追加AIなしのルート、nullable grammar、誤分類、重複/不正method/ターゲット違い/解答漏れの拒否を検証。
- 最終実生成3件をフロント検証へリプレイ。cloudのJSON保存/読込、snake_caseの履歴タグの正規化も検証。
- ブラウザのモックで解答前の原文/模範DOM数0、Show answer後のExpansion、Hard後の新しい問題と解答非表示を確認。390px幅の画像：frontend/asa60-expansion.png（Git対象外）。
- 公開デプロイ完了、iPhone Safari実機、実利用者による品質評価は未確認。既存の500kBチャンク警告は残る。
