# ASA-66 実装確認（2026-11-09）

## 現在の状態

ローカルコードの実装と自動検証は完了。Supabaseへの追加SQL適用、実際のRender Cron作成・環境変数変更・デプロイは未実施。ローカルAPIの再起動とworker有効化はSQL適用後に行う。LinearをDoneへ更新していない。

## 変更

Saveは `POST /api/v1/cards/ai` でカード・月間枠・永続ジョブを同じDBトランザクションで確定してからSaved!を表示する。応用5問・会話2問を待たず、次の登録や原文の復習へ進める。Save応答の紛失・再送には同じUUIDを使う。失敗した通信を成功と表示しない。

カードはpending/processing/ready/failedとrevisionを持つ。ブラウザは生成APIを起動せず、表示中のみ3秒間隔で状態を読み直す。サーバーのworkerはDBキューを2秒間隔で消費する。結果は既存の教材生成・妥当性検証を通したものだけ保存する。

`app.material_worker` はAPIプロセスのlifespanでも、独立CLIでも起動できる。DBは120秒のリースとフェンストークン、SKIP LOCKEDを使用。異なるworkerが同一ジョブを同時に実行しない。プロセスが消えてもDBジョブは残り、期限切れリースを回復できる。プロバイダー応答後にDB応答が消えた場合、同じ生成結果のDBコミットだけを再試行する。

タイムアウト・一時混雑等は30/60秒のバックオフで制限付き再試行。不正教材等はfailedとして手動再試行を案内。全revision合計で最大3回。上限到達後の再試行は拒否。カードを削除しても生成途中の既知の使用量はclaim時の監査レコードを使って記録する。

編集中はrevisionを上げて旧教材を無効化。古いrevisionの結果は反映しない。カード削除時はジョブをcascadeで削除し、遅れた結果でもカードを復活させない。

新しいSuggestは `/phrases/draft` でAPI使用量のみ計上。AIカード枠はSave確定時だけ1枚消費する。Suggestのみで中断した場合や教材再試行で枠を増やさない。既に課金済みの旧ジョブは再加算しない。Free月30枚・Pro既存上限・旧APIは保持。旧ブラウザキューのlocalStorage記録は削除しないが、新しい登録経路では旧キューを実行しない。

RLSによってジョブの参照は所有者のみ。claim/finishはservice_role専用で、ブラウザにはservice_roleキーやOpenAIキーを渡さない。新しいカードのinsightはサイズ制限付きのPydanticモデルで検証。未生成時はASA-65の全習熟度で原文にフォールバックする。

## 使用量・コストの見方

claimごとにai_requestsへpending監査レコードを作る。正常終了・失敗ともにモデル、プロンプト、呼び出し回数、トークン、所要時間、失敗種別・検証箇所を結果へ保存する。集計の二重加算を防ぐ。usage_known=falseのまま残るプロセス強制終了は費用ゼロと断定しない。

workerのestimated_cost_usdは、既存の材料比較スクリプトと同じ標準単価のスナップショット（Luna入力0.1/出力0.5、Terra入力1/出力5 USD/100万token）による概算。請求額・キャッシュ割引の確定値ではなく、価格変更時は要更新。実際の失敗率・完了時間は本番ジョブのcreated_at/finished_at/state/ai_requestsから評価する。

## 計測

同一のローカルPGliteで、認証済みユーザーのカード＋枠＋永続ジョブ保存を30回実行：p50 0.527ms、p95 1.018ms。これは**DBトランザクションだけ**であり、HTTP・JWT検証・ネットワークは含まない。実際のユーザー体感保存時間を1msと主張しない。

旧方式はSave後に教材生成を待っていた。2026-11-09の既存比較ではTerra教材の平均は約8.4秒だったが、今回のローカルSQL計測とは環境も対象も異なるため、厳密なbefore/after比較として扱わない。公開環境での保存応答p50/p95・ジョブ完了時間・失敗率・実際の端末での操作復帰時間は、SQL/worker適用後に確認する。今回、有料AI APIを新規実行していない。

## 検証

バックエンド276件成功。フロント・DB278件成功の後、保存時間のDBテスト1件も成功（合計555件）。lint/build/ビルド内の秘密情報検査に成功。保存とジョブの原子性、再送、一重化、リース回復、古い結果、編集・削除、課金上限、既知/不明の使用量、再試行上限、RLS、旧機能を検証。

Windows環境のin-appブラウザで登録画面と390px幅を確認し、スクリーンショットを `exports/asa66/registration-mobile.jpg` に保存。iPhone Safari実機と、リモートSQL適用後の実保存→生成完了は未確認。

## 適用手順

1. Supabase SQL Editorで `supabase/migrations/20261109_asa66.sql` を実行。既存データは削除せず再実行可能。
2. ローカルではbackendディレクトリから `python -m app.material_worker` を実行するか、API起動環境に `MATERIAL_WORKER_ENABLED=true` を設定して再起動する。
3. Render APIにも `MATERIAL_WORKER_ENABLED=true` を設定して新コードをデプロイ。render.yamlには設定を追加済み。
4. 無料Webサービスが休止中でも処理を回復するため、`render-material-cron.yaml` のCronを別途作成する。毎分 `python -m app.material_worker --once` を実行し、必要なSupabase/OpenAIサーバー環境変数を設定する。キーをリポジトリに書かない。
5. Render Cronは最低月1ドル＋実行時間による料金。課金サービスは今回作成していない。Cronまたは常駐workerを設定しない場合、Webサービス停止中の即時処理は保証しない。ジョブ自体は残り再起動後に回復する。

Render公式: https://render.com/docs/cronjobs / https://render.com/docs/free

バックアップ: `backups/before-asa66/source.zip`。


## SQL適用後の確認

ユーザーからASA-66 SQL適用完了の連絡を受領。ローカルからmaterial_jobsの参照に成功。backend/.envにMATERIAL_WORKER_ENABLED=trueを設定し、旧reload APIとその子プロセスを確認して停止、新しいAPIを8000番で起動した。health応答はhealthy、ワーカーのDB接続エラーなし。確認時点の生成ジョブは0件。新しい実データのSave→AI完了までは未実行であり、実生成の成功を断定しない。フロントは5173番で応答。


## 実生成1件の計測

2026-11-09「今日は早く帰ることにした」→「I decided to head home early today.」で実施。SuggestのAI処理5.984秒。Saveクリック→DB保存確定は約1.512秒（ローカルとDBの時刻差を含む概算、Saved!描画の正確な計測値ではない）。

初回の教材生成は9.203秒、保存から失敗記録までは10.942秒。variations.4.referenceのtarget_mismatchで不通過。カード保持・失敗表示・再試行導線を確認。手動再試行後はAI生成9.969秒、再試行クリック→readyまで約12.424秒で応用5問・会話2問が保存された。合計1枚の枠、Suggest1回＋Materials2回。保存から最終readyは100.511秒だが、これは手動確認と再試行を押すまでの待ち時間を含むため通常の自動生成時間ではない。単発の実測であり平均・p95ではない。

画面でSaved!と準備中→失敗→再試行→準備表示の消失を確認。誤って準備中と表示し続ける保存完了文言を修正し、Practice nowが最新の取得済みカードを使うよう補正。実測の詳細はexports/asa66/live-timing.json。
