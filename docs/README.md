# 文書の案内

開発の入口はルートの [CLAUDE.md](../CLAUDE.md)。

## 現行の説明

### 機能と仕様 `product/`

アプリの動きと、AI呼び出しの設計。

| 文書 | 内容 |
|---|---|
| [CONVERSATION-CAPTURE.md](product/CONVERSATION-CAPTURE.md) | ChatGPT英会話の自動登録 |
| [ENGLISH_ONLY.md](product/ENGLISH_ONLY.md) | 英語で出題するカード（English to English） |
| [ALPHA_VOICE.md](product/ALPHA_VOICE.md) | 音声回答とAI評価。先頭が最新で、下は過去の経緯 |
| [UI-LANGUAGE.md](product/UI-LANGUAGE.md) | 画面の日英切替 |
| [LEARNING_CHOICE.md](product/LEARNING_CHOICE.md) | 学習対象の分類 |
| [TWO_CALL_REGISTRATION.md](product/TWO_CALL_REGISTRATION.md) | 登録時のAI呼び出し |
| [REVIEW_SAVE_ERRORS.md](product/REVIEW_SAVE_ERRORS.md) | 復習の保存エラー |

### 料金とAIの費用 `business/`

料金、利用上限、AIの原価と予算、アプリ内課金。

| 文書 | 内容 |
|---|---|
| [PRICING.md](business/PRICING.md) | Free・Proの料金と利用制限、原価の試算 |
| [AI_COST.md](business/AI_COST.md) | Free・ProのOpenAIキーの分離、ドルの予算と台帳、集計 |
| [IAP_PLAN.md](business/IAP_PLAN.md) | アプリ内課金（Pro）の実装、試験の結果、公開日の手順 |
| [IAP_LEGAL_DRAFT.md](business/IAP_LEGAL_DRAFT.md) | 課金に合わせた利用規約・プライバシーポリシーの文案 |

### 公開と運用 `release/`

App Store、更新の配信、認証とデータベースの設定。

| 文書 | 内容 |
|---|---|
| [APP_STORE.md](release/APP_STORE.md) | App Store公開までの不足と順番 |
| [APP_STORE_TEXT.md](release/APP_STORE_TEXT.md) | App Storeの説明文・キーワード・審査メモ |
| [OTA_UPDATE.md](release/OTA_UPDATE.md) | ビルドなしの更新（EAS Update）の出し方と制限 |
| [APPLE_LOGIN.md](release/APPLE_LOGIN.md) | Appleログインの設定と提出前の残り作業 |
| [GITHUB_UPLOAD.md](release/GITHUB_UPLOAD.md) | 秘密情報の検査。作業フォルダに `.git` がなかった頃の手順で、現在の流れはCLAUDE.md |
| [SUPABASE_SETUP.md](release/SUPABASE_SETUP.md) | Supabaseの初期設定 |
| [ALPHA_DEPLOY.md](release/ALPHA_DEPLOY.md) | α版の公開手順。「未デプロイ」は作成当時の記述 |

### その他

- [screenshots/](screenshots/): ルートのREADMEで使う画面写真
- 一度きりの検証・計測スクリプトは [scripts/archive/](../scripts/archive/) にある

## 記録 `records/`

`ASA番号-*.md` は作業時点の検証記録。本文の「現在」「未実施」はその日付のもの。
後の番号・後の日付を優先し、仕様はコードを正とする。

2026-11-22時点の状況は次を見る。

- [ASA85-validation.md](records/ASA85-validation.md): 最新のUI改修と残りの実機確認
- [ASA72-TestFlight.md](records/ASA72-TestFlight.md) / [ASA72-test-record.md](records/ASA72-test-record.md): TestFlight
- [ASA84-verification.md](records/ASA84-verification.md): 会話からの自動登録の検証
- [ASA82-verification.md](records/ASA82-verification.md): ChatGPT連携と審査

2026-11-24に文書をルートから `docs/` へ、2026-12-15に用途別のフォルダへ移した。古い記録の中のファイル名は移動前の場所を指すことがある。
