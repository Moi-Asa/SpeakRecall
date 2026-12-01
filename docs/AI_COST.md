# AIの費用とFree・Proの分離

2026-12-01。OpenAIのプロジェクトをFreeとProで分け、Freeの予算が尽きてもProが止まらないようにする仕組み。

## 流れ

すべてのOpenAI呼び出しは次の順に進む。

1. ログインを確かめる（`cloud.user`）。
2. **予算を予約する**（`speakrecall_reserve_ai_cost`）。プランはデータベースの `profiles.plan` だけで決まり、アプリが送る値は使わない。最大の想定費用を予約し、プランの月の予算（UTCの月）を超えるなら止める。
3. そのプランのAPIキーを選ぶ（`Settings.openai_key(plan)`）。キーがなければ止める。**他のプランのキーは使わない。**
4. 今までどおりの利用枠（月のカード枚数、音声の回数など）を確かめる。予算を先に見るので、予算切れでカードの枠は減らない。
5. OpenAIを呼ぶ（SDKの自動再試行は0のまま）。
6. **精算する**（`speakrecall_settle_ai_cost`）。実際のトークン数から推定費用を出し、予約と置き換える。使用量が分からないときは予約額を使ったものとして数える。

| 呼び出し | 場所 | 台帳の機能名 |
|---|---|---|
| 英訳候補・日本語の問題・分類・教材 | `backend/app/main.py` の `ai_request` | `suggest_expressions` `generate_japanese_prompt` `classify_expression` `generate_materials` `generate_suggestion` |
| 教材ジョブ（アプリ・ChatGPT連携から） | `backend/app/material_worker.py` | `material_worker`（ジョブの持ち主のプラン） |
| 音声の評価・（古い版の）文字起こし | `backend/app/voice.py` | `voice_evaluate` `voice_transcribe` |
| 匿名の音声デモ | `backend/app/demo_voice.py` | Freeとして数える |

単価は `backend/app/ai_cost.py` の `DEFAULT_PRICES` にまとめた（`AI_PRICES_JSON` で上書きできる）。単価のないモデルは高めの単価で数える。

## 予算に届いたとき

- Free: 新しいAI処理（英訳候補、教材、音声の評価）だけが止まり、「現在、無料プランのAI機能の利用上限に達しています。保存済みのカードは引き続き復習できます。」と出る。復習・手動登録・一覧は使える。教材ジョブは失敗にして、自動では再試行しない（翌月にアプリから再試行できる）。
- Pro: Freeの予算とは関係なく続く。`PRO_MONTHLY_BUDGET_USD` を設定したときだけ、その額で止まる。
- OpenAI側のエラーは分けて扱う。予算・残高（`provider_quota`）とキー（`ai_not_configured`）は再試行しない。混雑（`provider_busy`）・障害と接続（`provider_unavailable`）・時間切れは、教材ジョブだけが上限つきで再試行する。

## 設定（Render の speakrecall-api）

| 名前 | 値 |
|---|---|
| `OPENAI_API_KEY_FREE` | SpeakRecall-Free プロジェクトのキー |
| `OPENAI_API_KEY_PRO` | SpeakRecall-Pro プロジェクトのキー |
| `FREE_MONTHLY_BUDGET_USD` | 30（省略時30） |
| `FREE_MONTHLY_ALERT_USD` | 20（省略時20） |
| `PRO_MONTHLY_BUDGET_USD` | 0＝上限なし（省略時0） |

`OPENAI_API_KEY_FREE` と `OPENAI_API_KEY_PRO` のどちらかを入れると、古い `OPENAI_API_KEY` は使われなくなる。どちらも空なら、今までどおり `OPENAI_API_KEY` を両方のプランに使う（分離前の状態）。

## 適用の順番

1. SupabaseのSQL Editorで `supabase/migrations/20261201_ai_cost_ledger.sql` を実行する。**pushより先に。** 先にpushすると、予約の関数がないため、AI機能がすべて「AIの利用状況を確認できませんでした」になる。
2. OpenAIでプロジェクトを2つ作り、それぞれのキーを作る（下記）。
3. Renderに上の設定を入れる。
4. pushする（Renderが公開する）。
5. 新しいアカウント（Free）で英訳候補を1回作り、`select public.speakrecall_ai_cost_report();` に記録が出ることを確かめる。

## OpenAIの管理画面でやること

| | SpeakRecall-Free | SpeakRecall-Pro |
|---|---|---|
| 月の予算 | 30ドル | 今は空けておく（Proを売り始めたら決める） |
| 通知 | 20ドル | 任意 |
| 予算に届いたら止める | オン | 方針しだい |
| キー | Free専用を1つ | Pro専用を1つ |

組織全体の上限と残高も確かめる。組織の上限に届くと、Proも止まる。

## 集計と通知

- SQL Editorで `select public.speakrecall_ai_cost_report();`（前の月は `'2026-12-01'` のように月の初日を渡す）。プラン別・機能別・モデル別・利用者別の推定費用、1日平均、月末の見込み、エラー数、Freeの予算の使用額が出る。アプリからは呼べない。
- Freeの推定費用が20ドルを超えると、`ai_budget_alerts` に1行入り、Renderのログに `ai_budget_alert plan=free` が**月に1回だけ**出る。メールなどの通知はまだない。
- 金額は**推定**で、OpenAIの請求額ではない。請求額はOpenAIの管理画面で見る。差が大きければ単価（`DEFAULT_PRICES`）を直す。

## 残っていること

- 通知はログだけ。メール等で受け取るには別のサービスが要る。
- キャッシュ済み入力の単価は未確認なので、通常の入力と同じ単価で数えている（高めに出る）。
- Proの購入（App内課金）はまだない。Proは今も管理者がSQLで `profiles.plan` を変える。契約が切れたら `plan='free'` に戻すと、次の呼び出しからFreeのキーと予算になる。
- 組織全体の予算超過と、プロジェクトの予算超過は、OpenAIの応答からは区別できない（どちらも `provider_quota`）。
- 予算の月はUTC。カード枚数などの利用枠は今までどおり日本時間の月・日で数える。

## 本番での確認（2026-12-01）

コミットe162e42を公開し、Renderに2つのキーを設定した後、本人のアカウント（Pro）で英訳候補と教材を1件ずつ作成。集計に `pro` で2件（suggest_expressions 約0.0001ドル、material_worker 約0.0057ドル）、エラー0件、予約の残り0が記録された。Freeの経路（Freeのキー、30ドルで止まること）は本番では未確認。iOSの文言はEAS Update前。
