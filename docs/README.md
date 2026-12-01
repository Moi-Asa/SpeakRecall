# 文書の案内

開発の入口はルートの [CLAUDE.md](../CLAUDE.md)。

## 現行の説明

| 文書 | 内容 |
|---|---|
| [CONVERSATION-CAPTURE.md](CONVERSATION-CAPTURE.md) | ChatGPT英会話の自動登録 |
| [APP_STORE.md](APP_STORE.md) | App Store公開までの不足と順番 |
| [OTA_UPDATE.md](OTA_UPDATE.md) | ビルドなしの更新（EAS Update）の出し方と制限 |
| [PRICING.md](PRICING.md) | Free・Proの料金と利用制限、原価の試算 |
| [AI_COST.md](AI_COST.md) | Free・ProのOpenAIキーの分離、ドルの予算と台帳、集計 |
| [APPLE_LOGIN.md](APPLE_LOGIN.md) | Appleログインの設定と提出前の残り作業 |
| [ALPHA_VOICE.md](ALPHA_VOICE.md) | 音声回答とAI評価。先頭が最新で、下は過去の経緯 |
| [GITHUB_UPLOAD.md](GITHUB_UPLOAD.md) | 秘密情報の検査。作業フォルダに `.git` がなかった頃の手順で、現在の流れはCLAUDE.md |
| [UI-LANGUAGE.md](UI-LANGUAGE.md) | 画面の日英切替 |
| [LEARNING_CHOICE.md](LEARNING_CHOICE.md) | 学習対象の分類 |
| [TWO_CALL_REGISTRATION.md](TWO_CALL_REGISTRATION.md) | 登録時のAI呼び出し |
| [REVIEW_SAVE_ERRORS.md](REVIEW_SAVE_ERRORS.md) | 復習の保存エラー |
| [SUPABASE_SETUP.md](SUPABASE_SETUP.md) | Supabaseの初期設定 |
| [ALPHA_DEPLOY.md](ALPHA_DEPLOY.md) | α版の公開手順。「未デプロイ」は作成当時の記述 |

## 記録 `records/`

`ASA番号-*.md` は作業時点の検証記録。本文の「現在」「未実施」はその日付のもの。
後の番号・後の日付を優先し、仕様はコードを正とする。

2026-11-22時点の状況は次を見る。

- [ASA85-validation.md](records/ASA85-validation.md): 最新のUI改修と残りの実機確認
- [ASA72-TestFlight.md](records/ASA72-TestFlight.md) / [ASA72-test-record.md](records/ASA72-test-record.md): TestFlight
- [ASA84-verification.md](records/ASA84-verification.md): 会話からの自動登録の検証
- [ASA82-verification.md](records/ASA82-verification.md): ChatGPT連携と審査

2026-11-24に、文書をルートから `docs/` へ移した。古い記録の中のファイル名は移動前の場所を指すことがある。
