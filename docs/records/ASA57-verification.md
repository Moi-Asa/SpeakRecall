# ASA-57 変更・検証記録

2026-11-05。

## 生成・型・問題ID

既存のTerra生成1回のまま、応用5問・会話2問に文法ラベルを追加した。時制/時間、アスペクト、肯定/否定、文の種類、構造配列、主な学習観点を別々の制限付き型として定義。重複した構造ラベル、定義外の値、実際の軸と一致しないprimary_skillを拒否する。

プロンプトは過去・否定・未来への言及・完了形・疑問を自然な範囲で多様化するよう指示する。5分類を強制せず、リアクションでは表現自体を変えず場面を変える。過去形と過去分詞、動名詞と進行形を区別し、分析困難ならprimary_skill=null/not_applicableを許可する。会話の文法タグはnullも許可する。

問題IDはAIに生成させず、検証後にサーバーがUUIDを割り当てる。保存・キャッシュ・リロード中は同じIDを使う。再生成では新しいIDとなり、過去の評価のタグを上書きしない。各問題はquestion_id/category/prompt/reference/grammarを持ち、conversation_practiceはconversations[0]と同一にする。旧カードでは新フィールド未設定を許可する。

## 評価履歴・権限・互換性

practice_attemptsにquestion_id/category/grammarを追加。追加SQL `supabase/migrations/20261105_asa57.sql` はユーザーが適用済みと回答し、実環境へのlimit=0読み取りで追加列が存在することを確認した（返却0行）。実ユーザーの履歴は取得・変更していない。

新RPCは認証UID・α利用権限・カード所有者を確認し、設問ID・カテゴリ・日本語・英語・タグがカードの保存済み問題と一致するか検証する。タグはカード内の正規データからスナップショットとして保存し、クライアントの捏造タグを受け付けない。イベントIDによる再送判定を維持し、更新は同一トランザクション。既存の履歴保存関数を利用して、最大5回答を保存しても復習予定はセッション終了時の1回だけ更新する。

タグ付き記録はv2 RPCへ送る。旧形式の記録と旧RPCは継続利用でき、元フレーズ・手動・過去問題の文法タグを勝手に作らない。v2へ送るバッチ内の元フレーズ記録は既存exercise_idから識別情報を補う。過去行の文法タグはNULLのままにする。SQLは追加的・繰り返し適用可能で、既存データを削除しない。未適用でv2 RPCがない場合は更新が必要な旨を返し、タグを黙って捨てない。

ローカル保存にも同じ識別情報を残し、同じイベントの内容・タグが変わる再送は拒否する。中断再開では保存済み問題からID・タグを復元する。Change questionは履歴を増やさない。My Phrasesの個別練習は復習予定を変えない。

Hard→応用5問からランダム、Good→会話2問からランダム、Again、同カテゴリ切替、最大5回・Good2連続終了は変更なし。文法タグによる重み付けは導入していない。Free月30枚・手動登録AIゼロ・RLSも維持する。

## 集計基盤

grammarStats.tsは保存済みタグ付き評価から軸別/構造別/primary_skill別のAgain/Hard/Good件数を集計する。イベント重複とラベル重複を除き、5評価以上かつ異なる3問題以上を集めたかを示す。値は常に参考情報で、能力・苦手を断定せず出題確率にも使わない。時制・アスペクトが該当なしで主観点も不明な断片表現は、文法別集計の対象から外す。同じ表現を再生成した別IDを独立した習得機会と断定するものでもない。複数軸の件数を独立サンプルとして合算しない。

## 変更ファイル

- backend/app/grammar.py、phrases.py、diagnostics.py：ラベル型・生成指示・サーバーID・安全な診断パス。
- backend/app/cloud.py、main.py：評価メタデータ型・v2 RPC・互換処理。
- supabase/migrations/20261105_asa57.sql：列・インデックス・所有者と設問を検証する履歴保存関数。
- frontend/src/grammar.ts、api.ts、variationValidation.ts：タグ/ID/categoryの型と検証。
- frontend/src/practiceModel.ts、PracticeSession.tsx、practiceSessionStorage.ts：表示中の問題と評価を対応付け、再開でも維持。
- frontend/src/phraseStorage.ts、cloudApi.ts：保存・取得・再送の対応。
- frontend/src/grammarStats.ts：参考件数の集計。製品UIにはタグやスコアを追加しない。
- backend/tests、frontend/src/grammar.test.mjs、frontend/tests/database.test.mjs、grammarSamples.ts、reviewEntryFixture.tsx：代表例・DB権限・再送・リロード検証。
- scripts/archive/asa57_live_smoke.py：明示実行時だけ合成1件を生成する測定スクリプト。

## 検証

- フロント124件＋DB16件、バックエンド123件＝合計263件成功。build/lint/秘密情報スキャン成功。
- Pattern/Vocabulary/Reactionの例、過去形と完了形/過去分詞の別軸、未設定/不正/重複ラベル、7問の一意ID、保存・問題切替・Good終了・中断復元をテスト。
- DBでは他ユーザーの参照・保存、非招待者、捏造した設問ID/カテゴリ/タグを拒否。5回答と再送でも履歴5件/復習更新1件。教材を変更しても過去のタグは保持。SQL再適用でもデータを保持。
- ブラウザモックで、問題切替後も履歴1件のまま、実際に評価するとタグ付き履歴1件が追加され、リロード後も問題IDと3問目の途中状態が保たれることを確認。検証カウンターは開発fixtureだけにあり、製品には表示しない。
- 実APIは合成フレーズ1件のTerra生成1回だけ。応用5問/会話2問、ID7件、応用のタグ5件を確認。past/present/future_reference、simple/perfect、affirmative/negative、statement/questionが含まれた。入力2200・出力835トークン、12828ms、reasoning none、既存出力上限3600/タイムアウト20秒/SDK再試行なしを維持。実ユーザーデータ・Supabaseへの書込みなし。測定ログはbackend/logs/asa57_live_smoke.json（Git対象外）。
- 以前のASA-51の合成例は出力653トークン・9094ms。今回の835トークンは約1.28倍だが、単発の参考比較であり平均コストや請求額の保証ではない。生成回数・月間カード消費は7回分にならない。

公開反映と実アカウントでのタグ付き履歴保存は未確認。SQL列の確認とローカルDBでの権限テストを、本番ユーザーでの保存成功とは扱わない。ラベルの意味的正確性をすべて機械的に証明できるわけではなく、文法別の推定・重み付き出題は今後の検証対象。既存カードにタグを付けるには明示的な教材再生成が必要で、自動でAIを呼ばない。
