# SpeakRecall — 今日言えなかった英語を、明日は言えるように。

[App Store（iOS）](https://apps.apple.com/jp/app/speakrecall/id6837630604) ・ [Web版](https://speakrecall.onrender.com/) ・ [アプリの紹介ページ](https://speakrecall.onrender.com/about.html)

## 何のアプリか

英会話で「言いたかったのに言えなかった表現」を保存し、日本語の問題から英語を思い出して声に出す練習（瞬間英作文の形式）を繰り返すアプリです。
保存した表現から、AIが場面の違う日本語の問題を作ります。答えられたかどうかで、次に復習する日が決まります。
作ったきっかけは、Ankiのような単語帳アプリには「会話で言えなかった表現」をその場で残す導線がなかったことです。
iOS版とWeb版があり、どちらも同じアカウントで使えます。

## スクリーンショット

| 復習（問題） | 声で答えてAIが判定 | フレーズ追加 | フレーズ一覧 |
|---|---|---|---|
| <img src="docs/screenshots/review.png" width="200" alt="日本語の問題とマイクのボタン"> | <img src="docs/screenshots/voice-ai.png" width="200" alt="AIの判定と答えの英文、まだ・言えたのボタン"> | <img src="docs/screenshots/add-phrase.png" width="200" alt="日本語と英語の入力欄と保存ボタン"> | <img src="docs/screenshots/phrase-list.png" width="200" alt="保存した日本語と英語の一覧"> |

## 主な機能

- **言えなかった表現の保存**：日本語だけ入れればAIが英語の候補を出す。英語を自分で入れることもできる。
- **瞬間英作文の復習**：日本語の問題を見て英語を言い、答えを見て「まだ／言えた」で自己評価する。1つの表現につき最大4問、2回続けて言えたら終了。
- **AIによる問題作り**：覚えたい表現（例: *end up + -ing*）を使う、場面の違う日本語の問題と答えの英文を作る。
- **間隔をあけた復習**：1→3→7→14→30→60→120日の段階で間隔をのばし、言えなかった回数に応じて段階を戻す。
- **声で答える（iOS）**：端末内で音声を文字にし、文字だけをサーバーへ送る。AIは「練習中の表現を使って意味が通じるか」を判定する（発音の採点ではない）。最終的な記録は本人の「まだ／言えた」で決まる。
- **ChatGPT連携（MCPサーバー）**：ChatGPTでの英会話中に「これを登録して」と言うと、その表現がSpeakRecallに保存される。会話の終わりに最大3件をまとめて保存する設定もある。

## 技術構成

| 場所 | 内容 |
|---|---|
| [`mobile/`](mobile/) | iOSアプリ。Expo SDK 58 / React Native 0.88 / TypeScript。タブと一部の部品はApple純正（NativeTabs、`@expo/ui`）。音声認識は `expo-speech-recognition`（端末内）、課金は `expo-iap`（StoreKit 2） |
| [`frontend/`](frontend/) | Web版。React 19 + Vite + TypeScript |
| [`backend/`](backend/) | API。Python 3.12 / FastAPI。OpenAI API の呼び出し、教材を作るワーカー、音声の判定、ChatGPT連携のMCPサーバーとOAuth、App Storeの購入確認 |
| [`shared/`](shared/) | Webとモバイルの共通ロジック（復習間隔・習熟度・表現の一致判定など） |
| [`supabase/migrations/`](supabase/migrations/) | PostgreSQLのスキーマ、行単位のアクセス制御（RLS）、利用枠や費用台帳のSQL関数 |

- 認証とデータベースは Supabase。アプリはデータを直接読まず、必ずバックエンドのAPIを通す。
- APIとWeb版は Render にデプロイ（[`render.yaml`](render.yaml)）。iOSは EAS Build / EAS Update で配布。
- テスト: backend は pytest、Web・共通ロジックは `node --test`。データベースのテストは PGlite で実際のマイグレーションを流して確かめる。まとめて `node scripts/check.mjs` で実行する。

## 工夫した点

### 1. AIの費用を数えて、無料プランを成り立たせる
OpenAIを呼ぶ前に、想定される最大の費用をデータベースに**予約**し、呼んだ後に実際のトークン数から**精算**します。無料プランの月の予算に届いたら新しいAI処理だけを止め、復習や手動登録は使えるままにしています。
無料と有料でOpenAIのプロジェクトとキーを分けているので、無料の利用が増えても有料の利用者は止まりません。
上限の数はデータベースの表で決めているため、アプリを更新しなくても変えられます。
有料プランの上限は、カード1枚・判定1回あたりの原価を測ってから決めました。
→ [docs/business/AI_COST.md](docs/business/AI_COST.md)、[docs/business/PRICING.md](docs/business/PRICING.md)

### 2. 「言えたか」を中心にした復習の規則
既存の間隔反復のアルゴリズムは使わず、評価を「まだ／言えた」の2択にした独自の規則にしました。
- 1回の復習で「まだ」が続いた数だけ段階を戻します（1回で1段、2回続けて2段、3回以上で最初から）。
- 最後に2回続けて言えたら、戻った段階の日数をあけます。そうでなければ翌日にもう一度出します。
- AIの判定だけでは記録を進めず、本人の自己評価で決めます。

同じ規則を TypeScript（[`shared/domain/`](shared/domain/)）と SQL 関数の両方に持ち、テストで両方を確かめています。
保存はUUIDで冪等にし、再送や二重タップで記録が二重にならないようにしています。

### 3. MCPサーバーでChatGPTの会話から直接保存する
ChatGPTの英会話で出てきた表現を、コピーせずにそのまま保存できるように、MCPサーバーを FastAPI 上に実装しました。
認証は OAuth 2.1（PKCE）で、Supabaseのトークンは外に出しません。データベースにはハッシュだけを保存します。
ツールは保存専用で、ChatGPTからカードを読むことはできません。
ChatGPTのアプリ一覧への掲載は審査中です（2026年12月時点）。
→ [docs/product/CONVERSATION-CAPTURE.md](docs/product/CONVERSATION-CAPTURE.md)

## 開発について

個人開発です。実装にはAIコーディング支援（Claude Code など）を使っていますが、機能・仕様・料金・上限などの設計と判断は自分で行っています。
リポジトリ内の `CLAUDE.md` は、AIに作業させるときの決まりごとをまとめたものです。

## セットアップ

各ディレクトリのREADMEを見てください。

- [backend/README.md](backend/README.md)
- [frontend/README.md](frontend/README.md)
- [mobile/README.md](mobile/README.md)
- 文書の一覧: [docs/README.md](docs/README.md)
